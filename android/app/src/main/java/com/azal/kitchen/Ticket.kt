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
        fun boxed(text: String, size: Float = 26f) = lines.add { c, y ->
            val p = paint(size, true); val w = p.measureText(text); val x = (width - w) / 2f
            val h = (p.descent() - p.ascent()).toInt()
            val b = Paint().apply { color = Color.BLACK; style = Paint.Style.STROKE; strokeWidth = 4f }
            c.drawRect(x - 12, y.toFloat(), x + w + 12, (y + h + 12).toFloat(), b); c.drawText(text, x, y + 6 - p.ascent(), p); h + 22
        }
        fun image(b: Bitmap, w: Int) = lines.add { c, y ->
            val h = (b.height * w.toFloat() / b.width).toInt(); val x = (width - w) / 2
            c.drawBitmap(b, null, android.graphics.Rect(x, y, x + w, y + h), Paint(Paint.FILTER_BITMAP_FLAG)); h + 4
        }
        fun centerWrap(text: String, size: Float, bold: Boolean = false) = lines.add { c, y ->
            val p = paint(size, bold); var yy = y
            for (s in wrap(text, p, width - 8f)) { c.drawText(s, (width - p.measureText(s)) / 2f, yy - p.ascent(), p); yy += (p.descent() - p.ascent() + 4).toInt() }
            yy - y + 2
        }
        /** Black band: small label left, big value right, white on black. */
        fun band(label: String, value: String, ls: Float, vs: Float) = lines.add { c, y ->
            val pv = paint(vs, true); val pl = paint(ls, true)
            val h = (pv.descent() - pv.ascent() + 16).toInt()
            c.drawRect(0f, y.toFloat(), width.toFloat(), (y + h).toFloat(), Paint().apply { color = Color.BLACK })
            pl.color = Color.WHITE; pv.color = Color.WHITE
            val base = y + 8 - pv.ascent()
            c.drawText(label, 18f, base - (pv.descent() - pv.ascent()) / 2 + (pl.descent() - pl.ascent()) / 2, pl)
            c.drawText(value, width - 14 - pv.measureText(value), base, pv); h
        }
        /** Outlined box under the band: label left, value right. */
        fun boxedPair(label: String, value: String, ls: Float, vs: Float) = lines.add { c, y ->
            val pv = paint(vs, true); val pl = paint(ls)
            val h = (pv.descent() - pv.ascent() + 14).toInt()
            val b = Paint().apply { color = Color.BLACK; style = Paint.Style.STROKE; strokeWidth = 5f }
            c.drawRect(2.5f, y.toFloat(), width - 2.5f, (y + h).toFloat(), b)
            val base = y + 7 - pv.ascent()
            c.drawText(label, 20f, base, pl); c.drawText(value, width - 20 - pv.measureText(value), base, pv); h + 8
        }
        /** One item: quantity in a box, bold name (wrapped), price right. */
        fun item(qty: String, name: String, price: String, size: Float) = lines.add { c, y ->
            val p = paint(size, true); val pp = paint(size * 0.8f)
            val lh = (p.descent() - p.ascent()).toInt()
            val qw = maxOf(p.measureText(qty) + 24, size * 1.9f)
            val b = Paint().apply { color = Color.BLACK; style = Paint.Style.STROKE; strokeWidth = 4f }
            c.drawRect(2f, y + 6f, qw, (y + 6 + lh + 4).toFloat(), b)
            c.drawText(qty, (qw - p.measureText(qty)) / 2f + 1, y + 8 - p.ascent(), p)
            val left = qw + 14; val pw = pp.measureText(price) + 12
            var yy = y + 8
            wrap(name, p, width - left - pw).forEachIndexed { i, s ->
                c.drawText(s, left, yy - p.ascent(), p)
                if (i == 0) c.drawText(price, width - pp.measureText(price), yy - p.ascent(), pp)
                yy += lh + 2
            }
            maxOf(yy - y, lh + 14) + 2
        }
        /** White text on a black block: a small label, then the text wrapped. */
        fun inverted(label: String, text: String, ls: Float, ts: Float) = lines.add { c, y ->
            val pl = paint(ls).apply { color = Color.WHITE }; val pt = paint(ts, true).apply { color = Color.WHITE }
            val rows = wrap(text, pt, width - 32f)
            val lh = (pt.descent() - pt.ascent() + 4).toInt(); val lbh = (pl.descent() - pl.ascent()).toInt()
            val h = 12 + lbh + 4 + rows.size * lh + 10
            c.drawRect(0f, y.toFloat(), width.toFloat(), (y + h).toFloat(), Paint().apply { color = Color.BLACK })
            c.drawText(label, 16f, y + 12 - pl.ascent(), pl)
            var yy = y + 12 + lbh + 4
            for (s in rows) { c.drawText(s, 16f, yy - pt.ascent(), pt); yy += lh }
            h + 4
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

    /** One kitchen ticket from the server's claim: approved layout docs/design-concepts/2026-12-07-ticket-v3.png. */
    fun render(job: JSONObject, widthDots: Int, logo: Bitmap? = null, address: String = "", phone: String = ""): Bitmap {
        val t = job.getJSONObject("ticket")
        val pen = Pen(widthDots)
        val k = if (widthDots < 500) 0.75f else 1f
        val clock = SimpleDateFormat("h:mm a", Locale.CANADA).apply { timeZone = TZ }
        val now = SimpleDateFormat("EEE MMM d, yyyy · h:mm a", Locale.CANADA).apply { timeZone = TZ }.format(Date())
        fun s(key: String) = t.optString(key, "").let { if (it == "null") "" else it }
        if (job.optString("kind") == "reprint") { pen.boxed("*** REPRINT " + job.optInt("reprint_no") + " · " + clock.format(Date()) + " ***"); pen.space(8) }
        // 1 · the restaurant
        if (logo != null) pen.image(logo, (150 * k).toInt()) else pen.center("AZAL", 64f * k, true)
        pen.space(6)
        val city = s("city")
        val where = listOf(address.trim(), city).filter { it.isNotEmpty() }.joinToString(" · ")
        if (where.isNotEmpty()) pen.centerWrap(where, 22f * k)
        if (phone.isNotBlank()) pen.center("Tel. " + phone.trim(), 22f * k, true)
        pen.space(10)
        // 2 · the order number, once (it is the pickup code too), and when it is due
        val code = s("order_code")
        pen.band("PICKUP", "#$code", 26f * k, 64f * k)
        val ready = time(s("ready_by"))
        val due = when {
            ready.isNotEmpty() -> "READY BY" to ready
            t.optBoolean("asap", true) -> "PICKUP" to "ASAP"
            else -> "PICKUP AT" to time(s("pickup_slot"))
        }
        pen.boxedPair(due.first, due.second, 24f * k, 46f * k)
        pen.center("Placed " + time(s("placed_at")).replace(" a.m.", "").replace(" p.m.", "") + " · Accepted " + time(s("accepted_at")).replace(" a.m.", "").replace(" p.m.", ""), 20f * k)
        pen.dashes()
        // 3 · the items
        val items = t.optJSONArray("items")
        var count = 0
        if (items != null) for (i in 0 until items.length()) count += items.getJSONObject(i).optInt("quantity")
        pen.center(count.toString() + (if (count == 1) " ITEM" else " ITEMS"), 24f * k)
        if (items != null) for (i in 0 until items.length()) {
            val it = items.getJSONObject(i)
            pen.item(it.optInt("quantity").toString(), it.optString("name_en"), money(it.optInt("line_total_cents")), 30f * k)
            val ops = it.optJSONArray("options")
            if (ops != null) for (j in 0 until ops.length()) {
                val o = ops.getJSONObject(j)
                val g = o.optString("group_en", "").let { if (it == "null") "" else it }
                pen.row("· " + (if (g.isNotEmpty()) "$g: " else "") + o.optString("name_en") + (if (o.optInt("quantity", 1) > 1) " ×" + o.optInt("quantity") else ""), "", 25f * k, false, (72 * k).toInt())
            }
        }
        // 4 · the guest's note, impossible to miss
        val note = s("customer_note")
        if (note.isNotEmpty()) { pen.space(8); pen.inverted("GUEST NOTE", note, 20f * k, 27f * k) }
        pen.dashes()
        // 5 · the money
        pen.row("Subtotal", money(t.optInt("subtotal_cents")), 24f * k)
        if (t.optInt("discount_cents") > 0) pen.row("Points discount", "-" + money(t.optInt("discount_cents")), 24f * k)
        pen.row("HST " + (t.optInt("tax_rate_bps") / 100) + "%", money(t.optInt("tax_cents")), 24f * k)
        if (t.optInt("tip_cents") > 0) pen.row("Tip", money(t.optInt("tip_cents")), 24f * k)
        pen.row("TOTAL", money(t.optInt("total_cents")), 32f * k, true)
        pen.space(6)
        if (s("payment_status") == "paid") pen.boxed("PAID ONLINE", 28f * k) else pen.center(s("payment_status").uppercase(), 28f * k, true)
        // The paper leaves with the order: the guest's number shows its last 4 digits only (full number on the kitchen screen).
        val digits = s("contact_phone").filter { it.isDigit() }
        val guest = mutableListOf<String>()
        if (digits.length >= 4) guest.add("Guest ···-" + digits.takeLast(4))
        if (t.optBoolean("member") && t.optInt("points_on_pickup") > 0) guest.add("Majlis +" + t.optInt("points_on_pickup") + " pts")
        if (guest.isNotEmpty()) pen.center(guest.joinToString(" · "), 22f * k)
        pen.dashes()
        // 6 · thanks
        pen.center("Thank you · شكراً · Merci", 24f * k)
        pen.center("azalrestaurant.com", 20f * k)
        pen.center((if (job.optString("kind") == "reprint") "Reprinted " else "Printed ") + now, 20f * k)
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
