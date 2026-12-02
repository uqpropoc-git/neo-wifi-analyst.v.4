package id.neo.wifiscanner

import android.Manifest
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.net.wifi.ScanResult
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Base64
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject

/** WebView berisi NEO WiFi Analyst ditambah jembatan pemindai WiFi native. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var wifi: WifiManager
    private val handler = Handler(Looper.getMainLooper())
    private var pendingRequest: String? = null
    private var receiver: BroadcastReceiver? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private val appUrl by lazy { getString(R.string.app_url) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        wifi = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.addJavascriptInterface(Bridge(), "NeoScannerBridge")
        web.webViewClient = object : WebViewClient() {
            // Jembatan native hanya boleh dipakai halaman aplikasi sendiri.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.toString().startsWith(appUrl)) return false
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                startActivityForResult(params.createIntent(), FILE_REQUEST)
                return true
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                callback.invoke(origin, appUrl.startsWith(origin.trimEnd('/')) && hasLocation(), false)
            }
        }
        setContentView(web)
        web.loadUrl(appUrl + "dashboard.html")
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != FILE_REQUEST) return
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
        fileCallback = null
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        unregister()
        handler.removeCallbacksAndMessages(null)
        web.destroy()
        super.onDestroy()
    }

    private inner class Bridge {
        @JavascriptInterface
        fun startScan(requestId: String) {
            if (!requestId.matches(Regex("[A-Za-z0-9_]{1,64}"))) return
            runOnUiThread { beginScan(requestId) }
        }

        @JavascriptInterface
        fun savePdf(fileName: String, base64: String) {
            val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_")
            val message = try {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)!!
                contentResolver.openOutputStream(uri)!!.use { it.write(Base64.decode(base64, Base64.DEFAULT)) }
                "PDF tersimpan di folder Download"
            } catch (error: Exception) {
                "Gagal menyimpan PDF"
            }
            runOnUiThread { Toast.makeText(this@MainActivity, message, Toast.LENGTH_LONG).show() }
        }
    }

    private fun hasLocation() =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun beginScan(requestId: String) {
        unregister()
        handler.removeCallbacksAndMessages(null)
        pendingRequest = requestId
        if (!hasLocation()) {
            requestPermissions(
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
                PERMISSION_REQUEST
            )
            return
        }
        receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                finishScan(intent.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false))
            }
        }
        registerReceiver(receiver, IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION))
        @Suppress("DEPRECATION")
        val started = wifi.startScan()
        // Android membatasi frekuensi scan; bila ditolak, kirim hasil cache dan tandai.
        if (!started) finishScan(false) else handler.postDelayed({ finishScan(false) }, 12_000)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != PERMISSION_REQUEST) return
        val id = pendingRequest ?: return
        if (hasLocation()) beginScan(id) else send(JSONObject().put("requestId", id).put("ok", false).put("error", "PERMISSION"))
    }

    private fun finishScan(fresh: Boolean) {
        val id = pendingRequest ?: return
        pendingRequest = null
        unregister()
        handler.removeCallbacksAndMessages(null)
        val payload = JSONObject().put("requestId", id)
        try {
            val networks = JSONArray()
            wifi.scanResults.forEach { networks.put(toJson(it)) }
            val device = JSONObject()
                .put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
                .put("androidVersion", Build.VERSION.RELEASE)
                .put("supports5", wifi.is5GHzBandSupported)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) device.put("supports6", wifi.is6GHzBandSupported)
            payload.put("ok", true).put("fresh", fresh).put("device", device).put("networks", networks)
        } catch (error: SecurityException) {
            payload.put("ok", false).put("error", "PERMISSION")
        }
        send(payload)
    }

    @Suppress("DEPRECATION")
    private fun toJson(result: ScanResult): JSONObject {
        val width = when (result.channelWidth) {
            ScanResult.CHANNEL_WIDTH_20MHZ -> 20
            ScanResult.CHANNEL_WIDTH_40MHZ -> 40
            ScanResult.CHANNEL_WIDTH_80MHZ -> 80
            ScanResult.CHANNEL_WIDTH_160MHZ -> 160
            ScanResult.CHANNEL_WIDTH_80MHZ_PLUS_MHZ -> 80
            5 -> 320 // CHANNEL_WIDTH_320MHZ (Android 13+)
            else -> null
        }
        val json = JSONObject()
            .put("ssid", result.SSID)
            .put("bssid", result.BSSID)
            .put("rssi", result.level)
            .put("frequency", result.frequency)
            .put("security", security(result.capabilities))
        if (width != null) json.put("channelWidth", width)
        if (width != null && width > 20) {
            val center = if (width >= 160 && result.centerFreq1 > 0) result.centerFreq1 else result.centerFreq0
            if (center > 0) json.put("centerFrequency", center)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val standard = when (result.wifiStandard) {
                1 -> "802.11a/b/g"
                4 -> "802.11n"
                5 -> "802.11ac"
                6 -> "802.11ax"
                7 -> "802.11ad"
                8 -> "802.11be"
                else -> null
            }
            if (standard != null) json.put("standard", standard)
        }
        return json
    }

    private fun security(capabilities: String): String = when {
        "SAE" in capabilities && "PSK" in capabilities -> "WPA2/WPA3-Personal"
        "SAE" in capabilities -> "WPA3-Personal"
        "EAP" in capabilities -> "Enterprise (802.1X)"
        "RSN" in capabilities && "PSK" in capabilities -> "WPA2-Personal"
        "PSK" in capabilities -> "WPA-Personal"
        "WEP" in capabilities -> "WEP"
        "OWE" in capabilities -> "Enhanced Open (OWE)"
        else -> "Open"
    }

    private fun send(payload: JSONObject) {
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('neo-scan-result',{detail:$payload}))", null)
    }

    private fun unregister() {
        receiver?.let { unregisterReceiver(it) }
        receiver = null
    }

    private companion object {
        const val PERMISSION_REQUEST = 10
        const val FILE_REQUEST = 11
    }
}
