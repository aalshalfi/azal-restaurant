package com.azal.kitchen

import android.app.Activity
import android.content.Intent
import android.net.Uri
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

/**
 * Self-update (owner, 2026-12-07: "ما ينفع يكون في تحديث تلقائي"). Each hour the app looks at the repository's
 * public releases (kitchen-staging-<run> or kitchen-live-<run>); when one is newer than this build it downloads the APK and hands it
 * offers it with one tap ("Update"), which opens the fixed download link. Android allows no silent install outside an app store.
 */
object Updater {
    private const val RELEASES = "https://api.github.com/repos/aalshalfi/azal-restaurant/releases?per_page=20"
    // Per flavor: staging looks at kitchen-staging-<run>, the live app at kitchen-live-<run>. Never each other's.
    private val PREFIX = BuildConfig.UPDATE_PREFIX
    private val ASSET = BuildConfig.UPDATE_ASSET
    const val ACTION_STATUS = "com.azal.kitchen.UPDATE_STATUS"
    @Volatile private var busy = false
    @Volatile private var offered = 0
    private val FIXED = "https://github.com/aalshalfi/azal-restaurant/releases/download/" + PREFIX.trimEnd('-') + "/" + ASSET

    /** Off the main thread. */
    fun check(a: Activity) {
        if (busy) return
        busy = true
        Thread {
            try { run(a) } catch (_: Exception) { } finally { busy = false }
        }.start()
    }

    private fun run(a: Activity) {
        val c = URL(RELEASES).openConnection() as HttpURLConnection
        c.setRequestProperty("Accept", "application/vnd.github+json"); c.connectTimeout = 10000; c.readTimeout = 15000
        if (c.responseCode != 200) return
        val list = JSONArray(c.inputStream.bufferedReader().readText())
        var best = 0; var url: String? = null
        for (i in 0 until list.length()) {
            val r = list.getJSONObject(i)
            val tag = r.optString("tag_name")
            if (!tag.startsWith(PREFIX)) continue
            val n = tag.removePrefix(PREFIX).toIntOrNull() ?: continue
            val assets = r.optJSONArray("assets") ?: continue
            for (j in 0 until assets.length()) {
                val asset = assets.getJSONObject(j)
                if (asset.optString("name") == ASSET && n > best) { best = n; url = asset.optString("browser_download_url") }
            }
        }
        if (best <= BuildConfig.VERSION_CODE || url == null) return
        if (best == offered) return
        offered = best
        // One tap: open the fixed download link in the browser, which already may install apps on this tablet.
        // (Installing from inside the app needed REQUEST_INSTALL_PACKAGES, and the tablet refused every build that
        // asked for it: "App not installed", owner 2026-12-07 08:35. Build 9 without it installed.)
        a.runOnUiThread {
            if (a.isFinishing) return@runOnUiThread
            android.app.AlertDialog.Builder(a)
                .setTitle("New version of the kitchen app")
                .setMessage("Version $best is ready. Tap Update, then open the download and tap Install. Your printer settings stay.")
                .setPositiveButton("Update") { _, _ -> try { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(FIXED))) } catch (_: Exception) {} }
                .setNegativeButton("Later", null)
                .show()
        }
    }

    /** Kept for intents from older builds; nothing to do now. */
    fun onStatus(a: Activity, i: Intent) {}
}
