package com.azal.kitchen

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * The kitchen screen you already use (the hosted staff page), opened inside the app. The screen never sleeps while
 * the app is open (owner, 2026-12-06 21:56). The page learns the app is there through window.AzalPrintBridge.
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private val ui = Handler(Looper.getMainLooper())

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.addJavascriptInterface(Bridge(), "AzalPrintBridge")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val host = req.url.host ?: return true
                if (host == Uri.parse(BuildConfig.SITE_URL).host) return false
                startActivity(Intent(Intent.ACTION_VIEW, req.url)); return true
            }
            override fun onPageFinished(view: WebView, url: String) { readToken() }
        }
        setContentView(web)
        if (savedInstanceState == null) web.loadUrl(BuildConfig.SITE_URL) else web.restoreState(savedInstanceState)
        askPermissions()
        ui.post(tokenLoop)
        ui.postDelayed(updateLoop, 20000)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == Updater.ACTION_STATUS) Updater.onStatus(this, intent)
    }

    /** Hourly: is there a newer test build? (one tap to install it). */
    private val updateLoop = object : Runnable { override fun run() { Updater.check(this@MainActivity); ui.postDelayed(this, 3600_000) } }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }

    @Deprecated("Back stays inside the kitchen page")
    override fun onBackPressed() { if (web.canGoBack()) web.goBack() }

    private fun askPermissions() {
        val need = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) need += Manifest.permission.BLUETOOTH_CONNECT
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) need += Manifest.permission.POST_NOTIFICATIONS
        if (need.isNotEmpty()) requestPermissions(need.toTypedArray(), 1) else afterPermissions()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) { afterPermissions() }

    @SuppressLint("BatteryLife")
    private fun afterPermissions() {
        startForegroundService(Intent(this, KitchenService::class.java))
        // Samsung may stop background work; ask once to exempt the app (a setup step in PRINT-APP-1).
        val pm = getSystemService(PowerManager::class.java)
        if (!pm.isIgnoringBatteryOptimizations(packageName)) {
            try { startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) } catch (_: Exception) {}
        }
    }

    /** Every 15 s: copy the kitchen session's current token from the page's own storage (the page keeps it fresh). */
    private val tokenLoop = object : Runnable { override fun run() { readToken(); ui.postDelayed(this, 15000) } }
    private fun readToken() {
        web.evaluateJavascript("(function(){try{return localStorage.getItem('azal-auth-v1')}catch(e){return null}})()") { v ->
            try {
                if (v == null || v == "null") { AppState.accessToken = null; return@evaluateJavascript }
                val raw = JSONObject("{\"v\":$v}").getString("v")
                val s = JSONObject(raw)
                AppState.accessToken = s.optString("access_token", "").ifEmpty { null }
                AppState.tokenExpiresAtSec = s.optLong("expires_at", 0)
            } catch (_: Exception) {}
        }
    }

    inner class Bridge {
        @JavascriptInterface fun openPrinterSettings() { ui.post { startActivity(Intent(this@MainActivity, SetupActivity::class.java)) } }
        @JavascriptInterface fun status(): String = JSONObject()
            .put("printer", AppState.printerStatus).put("configured", Prefs(this@MainActivity).printerAddress != null)
            .put("alarm_volume_zero", KitchenService.alarmVolumeZero(this@MainActivity)).put("version", BuildConfig.VERSION_NAME).toString()
    }
}
