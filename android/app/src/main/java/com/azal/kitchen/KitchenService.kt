package com.azal.kitchen

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager

/**
 * The app's own service (owner, 2026-12-06 21:56): it keeps the new-order alarm ringing every 4.5 s on the ALARM
 * stream while any paid order waits for acceptance, even with the screen locked or the page reloading, and it prints
 * the tickets the server hands it, one at a time, following docs/print-station-contract.md.
 */
class KitchenService : Service() {
    private lateinit var worker: Handler
    private lateinit var alarm: Handler
    private lateinit var prefs: Prefs
    private val api = Api()
    private var wake: PowerManager.WakeLock? = null
    private var lastPrinterCheck = 0L
    private var ringing = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = Prefs(this)
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("kitchen", "Kitchen", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "kitchen").setContentTitle("AZAL Kitchen").setContentText("Listening for orders and printing")
            .setSmallIcon(R.drawable.ic_azal).setContentIntent(open).setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(1, n)
        wake = (getSystemService(Context.POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "azal:kitchen").apply { setReferenceCounted(false); acquire() }
        worker = Handler(HandlerThread("azal-worker").apply { start() }.looper)
        alarm = Handler(HandlerThread("azal-alarm").apply { start() }.looper)
        worker.post(tick)
        alarm.post(ring)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == "test_print") worker.post { testPrint() }
        if (intent?.action == "check_printer") { lastPrinterCheck = 0; worker.post { checkPrinter() } }
        return START_STICKY
    }

    override fun onDestroy() { wake?.release(); super.onDestroy() }

    // ---- the 5-second loop: heartbeat, then print what waits
    private val tick = object : Runnable {
        override fun run() {
            try { once() } catch (e: Exception) { AppState.lastError = e.message ?: "error" }
            worker.postDelayed(this, 5000)
        }
    }

    private fun once() {
        if (!AppState.hasToken()) return
        var station = prefs.stationId
        if (station == null) { station = api.register(prefs.branch, prefs.stationName); prefs.stationId = station }
        // The TSP100LAN takes one connection at a time (9100 Multi Session: DISABLE) and Uber prints to it too, so a
        // network printer is only probed every 5 minutes; printing itself also reports its status.
        val every = if ((prefs.printerAddress ?: "").startsWith("tcp:")) 300_000 else 60_000
        if (System.currentTimeMillis() - lastPrinterCheck > every) checkPrinter()
        val hb = try { api.heartbeat(station, AppState.printerStatus, prefs.printerName) }
        catch (e: Api.ApiError) { if (e.code == "not_allowed") prefs.stationId = null; throw e }
        AppState.newOrders = hb.optInt("new_orders", 0)
        if (prefs.autoPrint && prefs.printerAddress != null && hb.optInt("jobs_waiting", 0) > 0) printWaiting(station)
    }

    /** A short connect proves the printer is on and in range; nothing is printed. */
    private fun checkPrinter() {
        lastPrinterCheck = System.currentTimeMillis()
        val addr = prefs.printerAddress ?: run { AppState.printerStatus = "unknown"; return }
        if (busyPrinting) return
        val p = Printer(addr, prefs.effectiveLanguage())
        AppState.printerStatus = try { p.connect(); "ready" } catch (e: Exception) { "offline" } finally { p.close() }
    }

    private val logo: android.graphics.Bitmap? by lazy {
        try { android.graphics.BitmapFactory.decodeResource(resources, R.drawable.ticket_logo) } catch (_: Exception) { null }
    }
    @Volatile private var busyPrinting = false
    private fun printWaiting(station: String) {
        repeat(5) { // at most 5 tickets per tick; the next tick carries on
            val job = api.claim(station) ?: return
            val id = job.getLong("job_id")
            val p = Printer(prefs.printerAddress!!, prefs.effectiveLanguage())
            busyPrinting = true
            try {
                val bmp = Ticket.render(job, if (prefs.widthMm == 58) 384 else 576, logo, prefs.ticketAddress, prefs.ticketPhone)
                try { p.connect() } catch (e: Printer.NotSent) {
                    AppState.printerStatus = "offline"
                    api.report(id, station, "failed_before_send", e.message); return
                }
                // The server must agree before any byte goes out; if our lease ran out, someone else owns it now.
                try { api.report(id, station, "sending") } catch (e: Api.ApiError) { return }
                try { p.send(bmp); AppState.printerStatus = "ready"; api.report(id, station, "printed") }
                catch (e: Printer.Unconfirmed) { AppState.printerStatus = "offline"; api.report(id, station, "unconfirmed", e.message) }
                catch (e: Printer.NotSent) { api.report(id, station, "unconfirmed", e.message) }
            } finally { p.close(); busyPrinting = false }
        }
    }

    private fun testPrint() {
        val addr = prefs.printerAddress ?: return
        val lang = prefs.effectiveLanguage()
        val p = Printer(addr, lang)
        busyPrinting = true
        try {
            p.connect()
            p.send(Ticket.test(prefs.printerName ?: addr, if (addr.startsWith("tcp:")) "Network (port 9100)" else "Bluetooth", lang, prefs.widthMm, prefs.stationName, if (prefs.widthMm == 58) 384 else 576))
            AppState.printerStatus = "ready"; AppState.lastError = "test_sent"
        } catch (e: Exception) { AppState.printerStatus = "offline"; AppState.lastError = "test_failed:" + (e.message ?: "") }
        finally { p.close(); busyPrinting = false }
    }

    // ---- the alarm: same two-tone as the web page, every 4.5 s while orders wait
    private val tone: ByteArray by lazy {
        val rate = 22050; val out = java.io.ByteArrayOutputStream()
        fun sq(hz: Int, ms: Int) { val n = rate * ms / 1000; for (i in 0 until n) { val v: Short = if ((i * hz * 2 / rate) % 2 == 0) 9000 else -9000; val fade = 1f - i.toFloat() / n; val s = (v * fade).toInt(); out.write(s and 0xff); out.write((s shr 8) and 0xff) } }
        sq(880, 200); sq(0, 20); sq(1175, 200); out.toByteArray()
    }
    private val ring = object : Runnable {
        override fun run() {
            if (AppState.newOrders > 0 && AppState.hasToken()) play()
            alarm.postDelayed(this, 4500)
        }
    }
    private fun play() {
        try {
            val t = AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(22050).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(tone.size).build()
            t.write(tone, 0, tone.size); t.play()
            alarm.postDelayed({ try { t.release() } catch (_: Exception) {} }, 1000)
        } catch (_: Exception) {}
    }

    companion object {
        fun alarmVolumeZero(ctx: Context): Boolean = (ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager).getStreamVolume(AudioManager.STREAM_ALARM) == 0
    }
}
