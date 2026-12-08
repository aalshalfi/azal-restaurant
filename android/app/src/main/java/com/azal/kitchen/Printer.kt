package com.azal.kitchen

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothSocket
import android.graphics.Bitmap
import android.graphics.Color
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.UUID

/**
 * Bluetooth Classic (SPP) printing of a ticket image. Two printer languages behind one call:
 *  - Star graphic mode (TSP100 family): raster lines "b n1 n2 data" between ESC * r A and ESC * r B.
 *  - ESC/POS (most other thermal printers): GS v 0 raster image, then feed and cut.
 * connect() failing means nothing was sent (safe to retry); a failure after send() starts is "unconfirmed".
 */
class Printer(private val address: String, private val language: String) {
    class NotSent(msg: String) : IOException(msg)
    class Unconfirmed(msg: String) : IOException(msg)

    private val SPP: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    private var socket: BluetoothSocket? = null
    private var tcp: java.net.Socket? = null

    @SuppressLint("MissingPermission")
    fun connect() {
        // Network printers (e.g. Star TSP143 LAN): raw TCP on port 9100, address stored as "tcp:<ip>".
        if (address.startsWith("tcp:")) {
            val host = address.removePrefix("tcp:").trim()
            tcp = try { java.net.Socket().also { it.connect(java.net.InetSocketAddress(host, 9100), 4000); it.soTimeout = 8000 } }
                  catch (e: Exception) { throw NotSent("offline") }
            return
        }
        val adapter = BluetoothAdapter.getDefaultAdapter() ?: throw NotSent("no_bluetooth")
        if (!adapter.isEnabled) throw NotSent("bluetooth_off")
        val dev = try { adapter.getRemoteDevice(address) } catch (e: Exception) { throw NotSent("bad_address") }
        try { adapter.cancelDiscovery() } catch (_: Exception) {}
        val s = try { dev.createRfcommSocketToServiceRecord(SPP).also { it.connect() } }
        catch (e: Exception) {
            try { dev.createInsecureRfcommSocketToServiceRecord(SPP).also { it.connect() } }
            catch (e2: Exception) { throw NotSent("offline") }
        }
        socket = s
    }

    fun send(bitmap: Bitmap) {
        val bytes = if (language == "star") star(bitmap) else escpos(bitmap)
        val out = tcp?.getOutputStream() ?: socket?.outputStream ?: throw NotSent("not_connected")
        try {
            var i = 0
            while (i < bytes.size) { val n = minOf(1024, bytes.size - i); out.write(bytes, i, n); out.flush(); i += n; Thread.sleep(8) }
            Thread.sleep(600) // let the printer drain its buffer before the link closes
        } catch (e: Exception) { throw Unconfirmed("link_lost") }
    }

    fun close() { try { socket?.close() } catch (_: Exception) {}; try { tcp?.close() } catch (_: Exception) {}; socket = null; tcp = null }

    /** 1 bit per pixel, MSB first, black = 1. */
    private fun rows(b: Bitmap): Pair<Int, Array<ByteArray>> {
        val wBytes = (b.width + 7) / 8
        val px = IntArray(b.width)
        val out = Array(b.height) { y ->
            b.getPixels(px, 0, b.width, 0, y, b.width, 1)
            val row = ByteArray(wBytes)
            for (x in 0 until b.width) {
                val c = px[x]; val lum = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000
                if (lum < 128) row[x shr 3] = (row[x shr 3].toInt() or (0x80 shr (x and 7))).toByte()
            }
            row
        }
        return wBytes to out
    }

    private fun star(b: Bitmap): ByteArray {
        val (w, rs) = rows(b); val o = ByteArrayOutputStream()
        o.write(byteArrayOf(0x1b, '*'.code.toByte(), 'r'.code.toByte(), 'A'.code.toByte()))                    // enter raster mode
        o.write(byteArrayOf(0x1b, '*'.code.toByte(), 'r'.code.toByte(), 'P'.code.toByte(), '0'.code.toByte(), 0)) // continuous page
        o.write(byteArrayOf(0x1b, '*'.code.toByte(), 'r'.code.toByte(), 'E'.code.toByte(), '1'.code.toByte(), '3'.code.toByte(), 0)) // end of job: feed + cut
        for (r in rs) { o.write('b'.code); o.write(w and 0xff); o.write(w shr 8); o.write(r) }
        repeat(24) { o.write('b'.code); o.write(w and 0xff); o.write(w shr 8); o.write(ByteArray(w)) }      // a little paper before the cut
        o.write(byteArrayOf(0x1b, '*'.code.toByte(), 'r'.code.toByte(), 'B'.code.toByte()))                    // quit raster mode (prints, feeds, cuts)
        return o.toByteArray()
    }

    private fun escpos(b: Bitmap): ByteArray {
        val (w, rs) = rows(b); val o = ByteArrayOutputStream()
        o.write(byteArrayOf(0x1b, 0x40))                                                          // initialise
        var y = 0
        while (y < rs.size) {                                                                     // bands of 256 lines
            val h = minOf(256, rs.size - y)
            o.write(byteArrayOf(0x1d, 0x76, 0x30, 0, (w and 0xff).toByte(), (w shr 8).toByte(), (h and 0xff).toByte(), (h shr 8).toByte()))
            for (i in y until y + h) o.write(rs[i])
            y += h
        }
        o.write(byteArrayOf(0x1b, 0x64, 4))                                                       // feed 4 lines
        o.write(byteArrayOf(0x1d, 0x56, 66, 0))                                                   // feed to cutter and cut
        return o.toByteArray()
    }
}
