package com.azal.kitchen

import android.content.Context
import android.content.SharedPreferences

/** Shared, in-process state between the screen (MainActivity) and the service (KitchenService). */
object AppState {
    /** The kitchen session's access token, read from the kitchen page's own storage. Never written to disk. */
    @Volatile var accessToken: String? = null
    @Volatile var tokenExpiresAtSec: Long = 0
    /** Printer status as last seen: ready | offline | unknown. */
    @Volatile var printerStatus: String = "unknown"
    @Volatile var newOrders: Int = 0
    @Volatile var lastError: String = ""

    fun hasToken(): Boolean = accessToken != null && (tokenExpiresAtSec == 0L || tokenExpiresAtSec > System.currentTimeMillis() / 1000 + 30)
}

/** Settings kept on the tablet. */
class Prefs(ctx: Context) {
    private val p: SharedPreferences = ctx.getSharedPreferences("azal-kitchen", Context.MODE_PRIVATE)
    var printerAddress: String? get() = p.getString("printer_address", null); set(v) = p.edit().putString("printer_address", v).apply()
    var printerName: String? get() = p.getString("printer_name", null); set(v) = p.edit().putString("printer_name", v).apply()
    /** auto | star | escpos */
    var language: String get() = p.getString("language", "auto")!!; set(v) = p.edit().putString("language", v).apply()
    var widthMm: Int get() = p.getInt("width_mm", 80); set(v) = p.edit().putInt("width_mm", v).apply()
    var autoPrint: Boolean get() = p.getBoolean("auto_print", true); set(v) = p.edit().putBoolean("auto_print", v).apply()
    var branch: String get() = p.getString("branch", "ottawa")!!; set(v) = p.edit().putString("branch", v).apply()
    var stationName: String get() = p.getString("station_name", "Kitchen tablet")!!; set(v) = p.edit().putString("station_name", v).apply()
    /** Printed under the logo. Kept on the tablet only, never in the public repository. */
    var ticketAddress: String get() = p.getString("ticket_address", "")!!; set(v) = p.edit().putString("ticket_address", v).apply()
    /** The restaurant's public number, as on the website. */
    var ticketPhone: String get() = p.getString("ticket_phone", "+1 (343) 999-6199")!!; set(v) = p.edit().putString("ticket_phone", v).apply()
    var stationId: String? get() = p.getString("station_id", null); set(v) = p.edit().putString("station_id", v).apply()

    /** The printer language actually used: Star for Star printers (name says Star/TSP/mC-), otherwise ESC/POS. */
    fun effectiveLanguage(): String {
        if (language != "auto") return language
        // This restaurant's network printer is a Star TSP143 LAN (owner's label photo, 2026-12-07).
        if ((printerAddress ?: "").startsWith("tcp:")) return "star"
        val n = (printerName ?: "").uppercase()
        return if (n.contains("STAR") || n.startsWith("TSP") || n.contains("TSP1") || n.contains("MC-PRINT") || n.contains("MCP")) "star" else "escpos"
    }
}
