package com.azal.kitchen

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** The 0046 RPCs, called with the signed-in kitchen session (RLS-guarded). No service key in the app. */
class Api {
    class ApiError(val status: Int, val code: String) : IOException("$status $code")

    private fun rpc(name: String, body: JSONObject): String {
        val token = AppState.accessToken ?: throw ApiError(401, "signed_out")
        val c = URL(BuildConfig.SUPABASE_URL + "/rest/v1/rpc/" + name).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"
            c.connectTimeout = 8000; c.readTimeout = 10000
            c.setRequestProperty("apikey", BuildConfig.SUPABASE_ANON)
            c.setRequestProperty("Authorization", "Bearer $token")
            c.setRequestProperty("Content-Type", "application/json")
            c.doOutput = true
            c.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = c.responseCode
            val text = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            if (code !in 200..299) {
                val msg = try { JSONObject(text).optString("message", "error") } catch (e: Exception) { "error" }
                throw ApiError(code, msg)
            }
            return text
        } finally { c.disconnect() }
    }

    fun register(branch: String, name: String): String =
        JSONObject(rpc("azal_print_station_register", JSONObject().put("p_branch", branch).put("p_name", name))).getString("station_id")

    fun heartbeat(station: String, status: String, printer: String?): JSONObject =
        JSONObject(rpc("azal_print_heartbeat", JSONObject().put("p_station", station).put("p_status", status).put("p_printer", printer ?: JSONObject.NULL)))

    /** Null when nothing waits. */
    fun claim(station: String): JSONObject? {
        val t = rpc("azal_print_claim", JSONObject().put("p_station", station)).trim()
        return if (t.isEmpty() || t == "null") null else JSONObject(t)
    }

    fun report(job: Long, station: String, outcome: String, reason: String? = null): JSONObject =
        JSONObject(rpc("azal_print_report", JSONObject().put("p_job", job).put("p_station", station).put("p_outcome", outcome).put("p_reason", reason ?: JSONObject.NULL)))
}
