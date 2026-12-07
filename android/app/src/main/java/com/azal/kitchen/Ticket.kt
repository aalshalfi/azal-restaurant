package com.azal.kitchen

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import org.json.JSONObject
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * The approved single-sheet kitchen ticket (docs/design-concepts/2026-12-05-print-single-ticket.png), drawn once as
 * an image at the printer's width, so every printer prints the same thing and Arabic needs no printer fonts.
 */
object Ticket {
    private val TZ = TimeZone.getTimeZone("America/Toronto")
    private fun time(iso: String?): String {
        if (iso.isNullOrEmpty() || iso == "null") return ""
        val d = parse(iso) ?: return ""
        return SimpleDateFormat("h:mm a", Locale.CANADA).apply { timeZone = TZ }.format(d)
    }
    private fun parse(iso: String): Date? {
        val s = iso.replace(Regex("(\\.\\d{3})\\d*"), "$1")
        for (f in listOf("yyyy-MM-dd'T'HH:mm:ss.SSSXXX", "yyyy-MM-dd'T'HH:mm:ssXXX")) {
            try { return SimpleDateFormat(f, Locale.US).parse(s) } catch (_: Exception) {}
        }
        return null
    }
    private fun money(c: Int): String = NumberFormat.getCurrencyInstance(Locale.CANADA).format(c / 100.0)

    private class Pen(val width: Int) {
        val lines = mutableListOf<(Canvas, Int) -> Int>()
        val mono: Typeface = Typeface.MONOSPACE
        fun paint(size: Float, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK; textSize = size; typeface = Typeface.create(mono, if (bold) Typeface.BOLD else Typeface.NORMAL)
        }
        fun center(text: String, size: Float, bold: Boolean = false) = lines.add { c, y ->
            val p = paint(size, bold); val w = p.measureText(text); c.drawText(text, (width - w) / 2f, y - p.ascent(), p); (p.descent() - p.ascent() + 6).toInt()
        }
        /** Left text (wrapped) with an optional right-aligned amount on the first line. */
        fun row(left: String, right: String = "", size: Float = 26f, bold: Boolean = false, indent: Int = 0) = lines.add { c, y ->
            val p = paint(size, bold); val rw = if (right.isEmpty()) 0f else p.measureText(right) + 16
            val wrapped = wrap(left, p, width - indent - rw)
            var yy = y
            wrapped.forEachIndexed { i, s ->
                c.drawText(s, indent.toFloat(), yy - p.ascent(), p)
                if (i == 0 && right.isNotEmpty()) c.drawText(right, width - p.measureText(right), yy - p.ascent(), p)
                yy += (p.descent() - p.ascent() + 4).toInt()
            }
            yy - y + 2
        }
        fun dashes() = lines.add { c, y -> val p = Paint().apply { color = Color.BLACK; strokeWidth = 3f }; var x = 0f; while (x < width) { c.drawLine(x, y + 10f, x + 12f, y + 10f, p); x += 20f }; 22 }
        fun rule() = lines.add { c, y -> val p = Paint().apply { color = Color.BLACK; strokeWidth = 5f }; c.drawLine(0f, y + 8f, width.toFloat(), y + 8f, p); 20 }
        fun boxed(text: String) = lines.add { c, y ->
            val p = paint(26f, true); val w = p.measureText(text); val x = (width - w) / 2f
            val h = (p.descent() - p.ascent()).toInt()
            val b = Paint().apply { color = Color.BLACK; style = Paint.Style.STROKE; strokeWidth = 4f }
            c.drawRect(x - 12, y.toFloat(), x + w + 12, (y + h + 12).toFloat(), b); c.drawText(text, x, y + 6 - p.ascent(), p); h + 22
        }
        fun space(h: Int) = lines.add { _, _ -> h }
        private fun wrap(text: String, p: Paint, max: Float): List<String> {
            val out = mutableListOf<String>(); var cur = ""
            for (w in text.split(" ")) {
                val t = if (cur.isEmpty()) w else "$cur $w"
                if (p.measureText(t) <= max || cur.isEmpty()) cur = t else { out.add(cur); cur = w }
            }
            if (cur.isNotEmpty()) out.add(cur)
            return out
        }
        fun draw(): Bitmap {
            val probe = Bitmap.createBitmap(width, 6000, Bitmap.Config.ARGB_8888)
            val c = Canvas(probe); c.drawColor(Color.WHITE)
            var y = 4
            for (l in lines) y += l(c, y)
            return Bitmap.createBitmap(probe, 0, 0, width, minOf(y + 8, 6000))
        }
    }

    /** One kitchen ticket from the server's claim. */
    fun render(job: JSONObject, widthDots: Int): Bitmap {
        val t = job.getJSONObject("ticket")
        val pen = Pen(widthDots)
        val small = widthDots < 500
        val k = if (small) 0.75f else 1f
        val now = SimpleDateFormat("EEE MMM d, yyyy · h:mm a", Locale.CANADA).apply { timeZone = TZ }.format(Date())
        if (job.optString("kind") == "reprint") {
            pen.boxed("*** REPRINT " + job.optInt("reprint_no") + " · " + SimpleDateFormat("h:mm a", Locale.CANADA).apply { timeZone = TZ }.format(Date()) + " ***")
            pen.space(8)
        }
        pen.center("AZAL", 64f * k, true)
        pen.center(("RESTAURANT · " + t.optString("city", "")).uppercase(), 24f * k)
        pen.rule()
        pen.center("ORDER", 26f * k)
        val code = t.optString("order_code", "").let { if (it == "null") "" else it }
        pen.center(code, 96f * k, true)
        val ready = time(t.optString("ready_by", null))
        if (ready.isNotEmpty()) { pen.center("READY AT ABOUT", 28f * k); pen.center(ready, 52f * k, true) }
        else if (t.optBoolean("asap", true)) pen.center("PICKUP ASAP", 34f * k, true)
        else pen.center("PICKUP " + time(t.optString("pickup_slot", null)), 34f * k, true)
        pen.dashes()
        pen.row("Placed " + time(t.optString("placed_at", null)), "Accepted " + time(t.optString("accepted_at", null)), 24f * k)
        pen.dashes()
        val items = t.optJSONArray("items")
        if (items != null) for (i in 0 until items.length()) {
            val it = items.getJSONObject(i)
            pen.row(it.optInt("quantity").toString() + " × " + it.optString("name_en"), money(it.optInt("line_total_cents")), 30f * k, true)
            val ops = it.optJSONArray("options")
            if (ops != null) for (j in 0 until ops.length()) {
                val o = ops.getJSONObject(j)
                val g = o.optString("group_en", "")
                pen.row("– " + (if (g.isNotEmpty()) "$g: " else "") + o.optString("name_en") + (if (o.optInt("quantity", 1) > 1) " ×" + o.optInt("quantity") else ""), "", 26f * k, false, (60 * k).toInt())
            }
        }
        val note = t.optString("customer_note", "")
        if (note.isNotEmpty() && note != "null") { pen.dashes(); pen.row("ORDER NOTE: $note", "", 28f * k, true) }
        pen.dashes()
        pen.row("Subtotal", money(t.optInt("subtotal_cents")), 26f * k)
        if (t.optInt("discount_cents") > 0) pen.row("Points discount", "-" + money(t.optInt("discount_cents")), 26f * k)
        pen.row("HST (" + (t.optInt("tax_rate_bps") / 100) + "%)", money(t.optInt("tax_cents")), 26f * k)
        if (t.optInt("tip_cents") > 0) pen.row("Tip", money(t.optInt("tip_cents")), 26f * k)
        pen.row("TOTAL", money(t.optInt("total_cents")), 32f * k, true)
        pen.row(if (t.optString("payment_status") == "paid") "Paid online" else t.optString("payment_status"), "PAID".takeIf { t.optString("payment_status") == "paid" } ?: "", 26f * k)
        pen.dashes()
        pen.center("PICKUP CODE", 30f * k)
        pen.center(code, 52f * k, true)
        val phone = t.optString("contact_phone", "")
        if (phone.isNotEmpty() && phone != "null") pen.center("Phone: $phone", 26f * k)
        if (t.optBoolean("member") && t.optInt("points_on_pickup") > 0) pen.center("Majlis points on pickup: " + t.optInt("points_on_pickup"), 26f * k)
        pen.dashes()
        pen.center("Thank you", 24f * k)
        // Two short lines: one line ran off the 80 mm edge on the first real ticket (owner's photo, 2026-12-07 06:36).
        pen.center(if (job.optString("kind") == "reprint") "Reprinted" else "Printed on acceptance", 20f * k)
        pen.center(now, 20f * k)
        pen.space(40)
        return pen.draw()
    }

    /** The test ticket: English, French and Arabic, so one sheet shows whether the printer handles all three. */
    fun test(printer: String, link: String, language: String, widthMm: Int, station: String, widthDots: Int): Bitmap {
        val pen = Pen(widthDots); val k = if (widthDots < 500) 0.75f else 1f
        pen.center("AZAL", 64f * k, true); pen.center("TEST TICKET", 28f * k)
        pen.dashes()
        pen.row("Printer: $printer", "", 24f * k); pen.row("Link: $link", "", 24f * k)
        pen.row("Language: " + (if (language == "star") "Star" else "ESC/POS") + " · $widthMm mm", "", 24f * k)
        pen.row("Station: $station", "", 24f * k)
        pen.dashes()
        pen.row("English: Lamb Mandi", "", 28f * k); pen.row("Français: Thé adéni", "", 28f * k)
        pen.center("عربي: مندي لحم", 32f * k, true)
        pen.dashes()
        pen.center(SimpleDateFormat("h:mm a", Locale.CANADA).apply { timeZone = TZ }.format(Date()) + " · nothing ordered", 24f * k)
        pen.space(40)
        return pen.draw()
    }
}
