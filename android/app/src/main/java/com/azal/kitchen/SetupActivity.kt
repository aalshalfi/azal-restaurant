package com.azal.kitchen

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView

/** Printer setup (approved concept tabletA frames 2 and 3): pick the paired printer, settings, test ticket, done. */
class SetupActivity : Activity() {
    private lateinit var prefs: Prefs
    private val brown = Color.parseColor("#42220E"); private val clay = Color.parseColor("#914820")

    @SuppressLint("MissingPermission")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        title = "Printer"
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(48, 40, 48, 48) }
        fun h(t: String) = TextView(this).apply { text = t; setTextColor(clay); typeface = Typeface.DEFAULT_BOLD; textSize = 13f; setPadding(0, 28, 0, 10) }
        fun note(t: String) = TextView(this).apply { text = t; setTextColor(Color.DKGRAY); textSize = 13f; setPadding(0, 8, 0, 8) }

        // Owner, 2026-12-07: «مافي زر ارجع وراء». A back arrow in the bar and a plain button at the top.
        actionBar?.setDisplayHomeAsUpEnabled(true)
        col.addView(Button(this).apply { text = "← Back to the kitchen"; setOnClickListener { finish() } })
        col.addView(h("1 · CHOOSE THE PRINTER"))
        val list = RadioGroup(this)
        val devices = try { BluetoothAdapter.getDefaultAdapter()?.bondedDevices?.toList() ?: emptyList() } catch (e: SecurityException) { emptyList() }
        devices.forEachIndexed { i, d ->
            list.addView(RadioButton(this).apply {
                id = 1000 + i; text = (d.name ?: d.address) + "\nBluetooth · paired"; textSize = 16f; setPadding(12, 18, 12, 18)
                isChecked = d.address == prefs.printerAddress
                setOnClickListener { prefs.printerAddress = d.address; prefs.printerName = d.name ?: d.address; refreshLanguage() }
            })
        }
        // Network printer (concept tabletA frame 2: "Network printer… Wi-Fi / cable · enter its IP address").
        val ipBox = android.widget.EditText(this).apply {
            hint = "Printer IP address, e.g. 192.168.1.50"; inputType = android.text.InputType.TYPE_CLASS_PHONE
            setText((prefs.printerAddress ?: "").takeIf { it.startsWith("tcp:") }?.removePrefix("tcp:") ?: "")
        }
        list.addView(RadioButton(this).apply {
            id = 1999; text = "Network printer…\nWi-Fi / cable · enter its IP address"; textSize = 16f; setPadding(12, 18, 12, 18)
            isChecked = (prefs.printerAddress ?: "").startsWith("tcp:")
            setOnClickListener { ipBox.requestFocus() }
        })
        col.addView(list)
        col.addView(ipBox)
        col.addView(Button(this).apply { text = "Use this network printer"; setOnClickListener {
            val ip = ipBox.text.toString().trim()
            if (!Regex("^\\d{1,3}(\\.\\d{1,3}){3}$").matches(ip)) { status.text = "Enter the IP address from the printer's settings slip."; return@setOnClickListener }
            prefs.printerAddress = "tcp:$ip"; prefs.printerName = "Network printer $ip"; list.check(1999); refreshLanguage(); status.text = "Saved: network printer $ip"
        } })
        col.addView(note("The IP address is printed on the settings slip: printer off, hold FEED, turn it on, release."))
        if (devices.isEmpty()) col.addView(note("No paired Bluetooth devices."))
        col.addView(note("Not in the list? Pair it in Android Settings → Bluetooth (PIN is usually 1234 or 0000), then come back."))
        col.addView(Button(this).apply { text = "Open Bluetooth settings"; setOnClickListener { startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) } })

        col.addView(h("2 · SETTINGS"))
        col.addView(TextView(this).apply { text = "Printer language"; textSize = 15f })
        langGroup = RadioGroup(this).apply { orientation = RadioGroup.HORIZONTAL }
        listOf("auto" to "Auto", "star" to "Star", "escpos" to "ESC/POS").forEachIndexed { i, (k, label) ->
            langGroup.addView(RadioButton(this).apply { id = 2000 + i; tag = k; text = label; isChecked = prefs.language == k; setOnClickListener { prefs.language = k; refreshLanguage() } })
        }
        col.addView(langGroup)
        col.addView(TextView(this).apply { text = "Paper width"; textSize = 15f; setPadding(0, 16, 0, 0) })
        val width = RadioGroup(this).apply { orientation = RadioGroup.HORIZONTAL }
        listOf(80, 58).forEachIndexed { i, w -> width.addView(RadioButton(this).apply { id = 3000 + i; text = "$w mm"; isChecked = prefs.widthMm == w; setOnClickListener { prefs.widthMm = w } }) }
        col.addView(width)
        col.addView(Switch(this).apply { text = "Auto-print on acceptance"; textSize = 15f; isChecked = prefs.autoPrint; setPadding(0, 20, 0, 20); setOnCheckedChangeListener { _, v -> prefs.autoPrint = v } })
        col.addView(note("Copies: 1 sheet · kitchen + customer"))
        col.addView(h("3 · ON THE TICKET"))
        val addrBox = android.widget.EditText(this).apply { hint = "Restaurant street address"; setText(prefs.ticketAddress); textSize = 15f }
        val phoneBox = android.widget.EditText(this).apply { hint = "Restaurant phone"; setText(prefs.ticketPhone); textSize = 15f; inputType = android.text.InputType.TYPE_CLASS_PHONE }
        col.addView(addrBox); col.addView(phoneBox)
        col.addView(Button(this).apply { text = "Save ticket details"; setOnClickListener {
            prefs.ticketAddress = addrBox.text.toString().trim(); prefs.ticketPhone = phoneBox.text.toString().trim()
            android.widget.Toast.makeText(this@SetupActivity, "Saved. The next ticket uses them.", android.widget.Toast.LENGTH_SHORT).show()
        } })

        status = TextView(this).apply { textSize = 15f; setPadding(0, 20, 0, 12); typeface = Typeface.DEFAULT_BOLD }
        col.addView(status)
        col.addView(Button(this).apply {
            text = "PRINT TEST TICKET"; setBackgroundColor(brown); setTextColor(Color.WHITE)
            setOnClickListener {
                if (prefs.printerAddress == null) { status.text = "Choose a printer first."; return@setOnClickListener }
                AppState.lastError = ""; status.text = "Sending a test ticket…"
                startForegroundService(Intent(this@SetupActivity, KitchenService::class.java).setAction("test_print"))
                waitForTest(0)
            }
        })
        col.addView(note("Station: " + prefs.stationName + " · branch " + prefs.branch + " · " + BuildConfig.ENV_LABEL + " · v" + BuildConfig.VERSION_NAME))
        if (KitchenService.alarmVolumeZero(this)) col.addView(note("⚠ The tablet's ALARM volume is 0: the new-order sound will be silent. Raise it in Settings → Sounds.").apply { setTextColor(clay) })
        setContentView(ScrollView(this).apply { addView(col) })
        refreshLanguage()
    }

    private lateinit var langGroup: RadioGroup
    private lateinit var status: TextView
    private fun refreshLanguage() {
        val eff = prefs.effectiveLanguage()
        val auto = langGroup.findViewWithTag<RadioButton>("auto")
        auto?.text = "Auto (" + (if (eff == "star") "Star" else "ESC/POS") + ")"
    }

    private val ui = Handler(Looper.getMainLooper())
    private fun waitForTest(n: Int) {
        ui.postDelayed({
            when {
                AppState.lastError == "test_sent" -> ask()
                AppState.lastError.startsWith("test_failed") -> status.text = "✗ Could not reach the printer. Is it on, paired and close by?"
                n < 30 -> waitForTest(n + 1)
                else -> status.text = "✗ No answer from the printer."
            }
        }, 500)
    }
    private fun ask() {
        status.text = "✓ Test ticket sent to " + (prefs.printerName ?: "the printer")
        AlertDialog.Builder(this).setTitle("Did it come out right?")
            .setPositiveButton("Yes, all good") { _, _ -> finish() }
            .setNegativeButton("No, show help") { _, _ ->
                AlertDialog.Builder(this).setTitle("Help").setMessage(
                    "• Blank paper: the roll is upside down. Turn it over.\n" +
                    "• Wrong letters or symbols: switch the printer language (Star ↔ ESC/POS) and test again.\n" +
                    "• Cut-off text: switch the paper width (80 ↔ 58 mm).\n" +
                    "• Nothing at all: send a photo of the result to Claude.").setPositiveButton("OK", null).show()
            }.show()
    }

    override fun onOptionsItemSelected(item: android.view.MenuItem): Boolean {
        if (item.itemId == android.R.id.home) { finish(); return true }
        return super.onOptionsItemSelected(item)
    }
}
