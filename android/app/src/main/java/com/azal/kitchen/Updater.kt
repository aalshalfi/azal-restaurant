package com.azal.kitchen

import android.app.Activity
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.provider.Settings
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

/**
 * Self-update (owner, 2026-12-07: "ما ينفع يكون في تحديث تلقائي"). Each hour the app looks at the repository's
 * public test releases (kitchen-staging-<run>); when one is newer than this build it downloads the APK and hands it
 * to Android's installer, which asks for one tap ("Update"). Android allows no silent install outside an app store.
 */
object Updater {
    private const val RELEASES = "https://api.github.com/repos/aalshalfi/azal-restaurant/releases?per_page=20"
    private const val PREFIX = "kitchen-staging-"
    private const val ASSET = "azal-kitchen-staging.apk"
    const val ACTION_STATUS = "com.azal.kitchen.UPDATE_STATUS"
    @Volatile private var busy = false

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
        // First time only: Android asks the owner to let this app install its own updates.
        if (!a.packageManager.canRequestPackageInstalls()) {
            a.runOnUiThread { try { a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName))) } catch (_: Exception) {} }
            return
        }
        val installer = a.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        val id = installer.createSession(params)
        installer.openSession(id).use { s ->
            val d = URL(url).openConnection() as HttpURLConnection
            d.instanceFollowRedirects = true; d.connectTimeout = 15000; d.readTimeout = 60000
            if (d.responseCode != 200) { s.abandon(); return }
            s.openWrite("azal.apk", 0, -1).use { out -> d.inputStream.use { it.copyTo(out) }; s.fsync(out) }
            val pi = PendingIntent.getActivity(a, 7, Intent(a, MainActivity::class.java).setAction(ACTION_STATUS),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
            s.commit(pi.intentSender)
        }
    }

    /** The installer reports back here; when it needs the owner's tap, show its screen. */
    fun onStatus(a: Activity, i: Intent) {
        if (i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99) == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @Suppress("DEPRECATION") val confirm = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
            a.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
