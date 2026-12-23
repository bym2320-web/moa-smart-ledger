package com.moa.ledger.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.DocumentsContract
import android.provider.Settings
import android.view.KeyEvent
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import com.moa.ledger.R
import com.moa.ledger.data.AutoBackupManager
import com.moa.ledger.data.LedgerDatabaseHelper
import com.moa.ledger.data.Transaction
import com.moa.ledger.parser.CardTransactionParser
import com.moa.ledger.parser.ParsedCardEvent
import com.moa.ledger.service.CardAlertNotifier
import com.moa.ledger.service.CardNotificationListenerService
import com.moa.ledger.service.DailyStatusBarService
import org.json.JSONObject
import java.nio.charset.StandardCharsets

class MainActivity : AppCompatActivity() {

    companion object {
        private const val REMOTE_UI_URL = "https://bym2320-web.github.io/moa-smart-ledger/"
        private const val LOCAL_FALLBACK_URL = "file:///android_asset/www/index.html"
    }

    private lateinit var webView: WebView
    private lateinit var db: LedgerDatabaseHelper
    private var usingFallback = false
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackupJson: String? = null
    private var lastBackPressedAt: Long = 0L
    private var lastBackHandledAt: Long = 0L

    private val ledgerUpdateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            notifyWebViewRefresh()
        }
    }

    private val requestPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        if (db.isStatusBarEnabled()) {
            DailyStatusBarService.refresh(this)
        }
        notifyWebViewRefresh()
    }

    // WebView <input type="file"> 파일 선택창 연결
    private val webFileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        val callback = fileChooserCallback
        fileChooserCallback = null
        if (callback != null) {
            callback.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        }
    }

    // Android 네이티브 백업 파일 불러오기 (OpenDocument -> UTF-8 JSON 직접 전달)
    private val importBackupLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uri = result.data?.data ?: return@registerForActivityResult
        try {
            val text = contentResolver.openInputStream(uri)?.use { stream ->
                stream.readBytes().toString(StandardCharsets.UTF_8)
            } ?: ""
            val quoted = JSONObject.quote(text)
            runOnUiThread {
                webView.evaluateJavascript(
                    "window.onNativeBackupJsonLoaded && window.onNativeBackupJsonLoaded($quoted);",
                    null
                )
            }
        } catch (e: Exception) {
            Toast.makeText(this, "백업 파일을 읽지 못했어요: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    // Android 네이티브 백업 파일 저장 (CreateDocument -> Downloads 등에 안전 저장)
    private val exportBackupLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri: Uri? ->
        val json = pendingBackupJson
        pendingBackupJson = null
        if (uri == null || json == null) return@registerForActivityResult
        try {
            contentResolver.openOutputStream(uri)?.use { out ->
                out.write(json.toByteArray(StandardCharsets.UTF_8))
            }
            Toast.makeText(this, "가계부 백업 파일(JSON)이 저장되었어요 ✨", Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, "백업 파일 저장에 실패했어요: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        window.statusBarColor = Color.parseColor("#080D1A")
        window.navigationBarColor = Color.parseColor("#080D1A")
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = false

        db = LedgerDatabaseHelper.getInstance(this)
        db.ensureAutoMonthlySalaryIfDue()
        CardAlertNotifier.ensureChannels(this)

        // 뒤로가기 시 바로 홈 화면으로 나가지 않도록 제어 (모달 닫기 -> 이전 탭/홈 이동 -> 2초 내 재입력 시 종료)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                dispatchBackToWebView()
            }
        })

        webView = findViewById(R.id.webview_main)
        webView.setBackgroundColor(Color.parseColor("#080D1A"))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                return try {
                    webFileChooserLauncher.launch(arrayOf("application/json", "text/plain", "*/*"))
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url?.toString() ?: return false
                // 보안: 신뢰된 GitHub Pages 및 로컬 애셋만 WebView 내부 허용
                return !(url.startsWith(REMOTE_UI_URL) || url.startsWith("file:///android_asset/"))
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true && !usingFallback) {
                    loadLocalFallback()
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?
            ) {
                if (request?.isForMainFrame == true &&
                    (errorResponse?.statusCode ?: 200) >= 400 &&
                    !usingFallback
                ) {
                    loadLocalFallback()
                }
            }
        }
        webView.addJavascriptInterface(LedgerJsBridge(), "AndroidBridge")
        loadLatestUi()

        if (db.isStatusBarEnabled()) {
            DailyStatusBarService.refresh(this)
        }
        // 앱 시작 시 기존 거래가 있으면 자동 백업 최신화
        AutoBackupManager.backupAsync(this)
    }

    override fun onResume() {
        super.onResume()
        if (db.ensureAutoMonthlySalaryIfDue()) {
            CardAlertNotifier.notifyLedgerChanged(this)
        }
        ContextCompat.registerReceiver(
            this,
            ledgerUpdateReceiver,
            IntentFilter(CardAlertNotifier.ACTION_LEDGER_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        notifyWebViewRefresh()
    }

    override fun onPause() {
        super.onPause()
        try {
            unregisterReceiver(ledgerUpdateReceiver)
        } catch (_: Exception) {
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && event?.repeatCount == 0) {
            dispatchBackToWebView()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun dispatchBackToWebView() {
        val now = System.currentTimeMillis()
        // onKeyDown과 OnBackPressedCallback 중복 호출로 한 번에 2회 인식되는 현상 방지
        if (now - lastBackHandledAt < 250L) return
        lastBackHandledAt = now

        if (!::webView.isInitialized) {
            handleDoubleBackToExit()
            return
        }
        webView.evaluateJavascript(
            "(function(){ return window.handleAndroidBackPress ? window.handleAndroidBackPress() : 'exit'; })();"
        ) { raw ->
            val result = raw?.trim()?.trim('"') ?: "exit"
            if (result != "handled") {
                handleDoubleBackToExit()
            }
        }
    }

    private fun handleDoubleBackToExit() {
        val now = System.currentTimeMillis()
        if (now - lastBackPressedAt < 2000L) {
            finish()
        } else {
            lastBackPressedAt = now
            Toast.makeText(
                this,
                "뒤로가기를 한 번 더 누르면 똑똑가계부가 종료돼요",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    private fun isNetworkConnected(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun loadLatestUi() {
        if (isNetworkConnected()) {
            usingFallback = false
            webView.settings.cacheMode = WebSettings.LOAD_NO_CACHE
            webView.loadUrl("$REMOTE_UI_URL?v=${System.currentTimeMillis() / 60000}")
        } else {
            loadLocalFallback()
        }
    }

    private fun loadLocalFallback() {
        usingFallback = true
        runOnUiThread {
            webView.settings.cacheMode = WebSettings.LOAD_DEFAULT
            webView.loadUrl(LOCAL_FALLBACK_URL)
        }
    }

    private fun notifyWebViewRefresh() {
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.onNativeLedgerUpdated && window.onNativeLedgerUpdated();",
                    null
                )
            }
        }
    }

    private fun isNotificationListenerEnabled(): Boolean {
        val cn = ComponentName(this, CardNotificationListenerService::class.java)
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
        return flat != null && flat.contains(cn.flattenToString())
    }

    private fun hasPostNotificationsPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun canDrawOverlays(): Boolean {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
    }

    inner class LedgerJsBridge {

        @JavascriptInterface
        fun isNativeAndroid(): Boolean = true

        @JavascriptInterface
        fun getApkVersionName(): String {
            return try {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(packageName, 0).versionName ?: ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun getTransactionsJson(): String = db.getAllTransactionsJson()

        @JavascriptInterface
        fun getTodaySummaryJson(): String {
            val s = db.getTodaySummary()
            return JSONObject().apply {
                put("dateStr", s.dateStr)
                put("todayExpense", s.todayExpense)
                put("todayIncome", s.todayIncome)
                put("todayCount", s.todayCount)
            }.toString()
        }

        @JavascriptInterface
        fun addTransaction(jsonStr: String): Long {
            val obj = JSONObject(jsonStr)
            val now = obj.optLong("timestamp", System.currentTimeMillis())
            val dateStr = obj.optString("dateStr", LedgerDatabaseHelper.formatDate(now))
            val tx = Transaction(
                type = obj.optString("type", "expense"),
                amount = obj.optLong("amount", 0L),
                merchant = obj.optString("merchant", ""),
                memo = obj.optString("memo", ""),
                category = obj.optString("category", "기타"),
                paymentMethod = obj.optString("paymentMethod", "체크카드"),
                cardName = obj.optString("cardName", "직접 입력"),
                source = obj.optString("source", "manual"),
                timestamp = now,
                dateStr = dateStr
            )
            val id = db.insertTransaction(tx)
            CardAlertNotifier.notifyLedgerChanged(this@MainActivity)
            return id
        }

        @JavascriptInterface
        fun updateTransaction(jsonStr: String): Boolean {
            val obj = JSONObject(jsonStr)
            val tx = Transaction(
                id = obj.getLong("id"),
                type = obj.optString("type", "expense"),
                amount = obj.optLong("amount", 0L),
                merchant = obj.optString("merchant", ""),
                memo = obj.optString("memo", ""),
                category = obj.optString("category", "기타"),
                paymentMethod = obj.optString("paymentMethod", "체크카드"),
                cardName = obj.optString("cardName", ""),
                source = obj.optString("source", "manual"),
                timestamp = obj.optLong("timestamp", System.currentTimeMillis()),
                dateStr = obj.optString("dateStr", LedgerDatabaseHelper.todayDateStr())
            )
            val updated = db.updateTransaction(tx) > 0
            if (updated) {
                CardAlertNotifier.notifyLedgerChanged(this@MainActivity)
            }
            return updated
        }

        @JavascriptInterface
        fun deleteTransaction(id: Long): Boolean {
            val deleted = db.deleteTransaction(id) > 0
            if (deleted) {
                CardAlertNotifier.notifyLedgerChanged(this@MainActivity)
            }
            return deleted
        }

        @JavascriptInterface
        fun getSettingsJson(): String {
            return JSONObject().apply {
                put("monthlyBudget", db.getMonthlyBudget())
                put("monthlySalary", db.getMonthlySalary())
                put("savingsGoal", db.getSavingsGoal())
                put("autoPopupEnabled", db.isAutoPopupEnabled())
                put("pushAlertEnabled", db.isPushAlertEnabled())
                put("statusBarEnabled", db.isStatusBarEnabled())
                put("cycleStartDay", db.getCycleStartDay())
                put("ledgerStartDate", db.getLedgerStartDate())
            }.toString()
        }

        @JavascriptInterface
        fun saveSettings(jsonStr: String) {
            val obj = JSONObject(jsonStr)
            if (obj.has("monthlyBudget")) db.setMonthlyBudget(obj.optLong("monthlyBudget", 1_500_000L))
            if (obj.has("monthlySalary")) db.setMonthlySalary(obj.optLong("monthlySalary", 0L))
            if (obj.has("savingsGoal")) db.setSavingsGoal(obj.optLong("savingsGoal", 0L))
            if (obj.has("autoPopupEnabled")) db.setAutoPopupEnabled(obj.getBoolean("autoPopupEnabled"))
            if (obj.has("pushAlertEnabled")) db.setPushAlertEnabled(obj.getBoolean("pushAlertEnabled"))
            if (obj.has("cycleStartDay")) db.setCycleStartDay(obj.optInt("cycleStartDay", 1))
            if (obj.has("ledgerStartDate")) db.setLedgerStartDate(obj.optString("ledgerStartDate", ""))
            if (obj.has("statusBarEnabled")) {
                val enabled = obj.getBoolean("statusBarEnabled")
                db.setStatusBarEnabled(enabled)
                if (enabled) {
                    DailyStatusBarService.refresh(this@MainActivity)
                } else {
                    DailyStatusBarService.stop(this@MainActivity)
                }
            }
        }

        @JavascriptInterface
        fun getPermissionStatusJson(): String {
            return JSONObject().apply {
                put("notification", hasPostNotificationsPermission())
                put("notificationListener", isNotificationListenerEnabled())
                put("overlay", canDrawOverlays())
            }.toString()
        }

        @JavascriptInterface
        fun requestRuntimePermissions() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                runOnUiThread {
                    requestPermissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                }
            }
        }

        @JavascriptInterface
        fun openNotificationListenerSettings() {
            runOnUiThread {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
        }

        @JavascriptInterface
        fun openOverlaySettings() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:$packageName")
                    )
                    startActivity(intent)
                }
            }
        }

        @JavascriptInterface
        fun triggerTestCardEvent(
            cardName: String,
            paymentMethod: String,
            merchant: String,
            amount: Long,
            type: String
        ) {
            val event = ParsedCardEvent(
                type = type,
                amount = amount,
                merchant = merchant,
                paymentMethod = paymentMethod,
                cardName = cardName,
                suggestedCategory = CardTransactionParser.guessCategory(merchant, merchant, type),
                rawText = "$cardName $paymentMethod 승인 ${amount}원 $merchant",
                source = "auto_push"
            )
            runOnUiThread {
                CardAlertNotifier.handleDetectedEvent(this@MainActivity, event)
            }
        }

        @JavascriptInterface
        fun refreshStatusBar() {
            if (db.isStatusBarEnabled()) {
                DailyStatusBarService.refresh(this@MainActivity)
            }
        }

        @JavascriptInterface
        fun reloadLatestUi() {
            runOnUiThread {
                webView.clearCache(true)
                loadLatestUi()
            }
        }

        @JavascriptInterface
        fun isRemoteAutoUpdateActive(): Boolean = !usingFallback

        @JavascriptInterface
        fun saveBackupFile(fileName: String, jsonContent: String) {
            pendingBackupJson = jsonContent
            runOnUiThread {
                try {
                    exportBackupLauncher.launch(fileName.ifBlank { "moa_ledger_backup.json" })
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "파일 저장 창을 열지 못했어요", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun openBackupFilePicker() {
            runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(
                            Intent.EXTRA_MIME_TYPES,
                            arrayOf("application/json", "text/plain", "application/octet-stream", "*/*")
                        )
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            putExtra(
                                DocumentsContract.EXTRA_INITIAL_URI,
                                Uri.parse("content://com.android.externalstorage.documents/document/primary%3ADownload%2FMOA_Ledger")
                            )
                        }
                    }
                    importBackupLauncher.launch(intent)
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "파일 선택 창을 열지 못했어요", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun getAutoBackupStatusJson(): String = AutoBackupManager.getStatusJson(this@MainActivity)

        @JavascriptInterface
        fun setAutoBackupEnabled(enabled: Boolean) {
            AutoBackupManager.setEnabled(this@MainActivity, enabled)
        }

        @JavascriptInterface
        fun runAutoBackupNow(): String {
            AutoBackupManager.performBackupNow(this@MainActivity)
            return AutoBackupManager.getStatusJson(this@MainActivity)
        }

        @JavascriptInterface
        fun readAutoBackupJson(): String {
            return AutoBackupManager.readReadableAutoBackupJson(this@MainActivity) ?: ""
        }

        @JavascriptInterface
        fun getFixedDataJson(): String = db.getFixedDataJson()

        @JavascriptInterface
        fun saveFixedDataJson(jsonStr: String) {
            db.saveFixedDataJson(jsonStr)
            AutoBackupManager.backupAsync(this@MainActivity)
        }

        @JavascriptInterface
        fun setSystemTheme(theme: String) {
            val isLight = theme == "light"
            runOnUiThread {
                val barColor = Color.parseColor(if (isLight) "#F3F6FA" else "#080D1A")
                window.statusBarColor = barColor
                window.navigationBarColor = barColor
                WindowCompat.getInsetsController(window, window.decorView).apply {
                    isAppearanceLightStatusBars = isLight
                    isAppearanceLightNavigationBars = isLight
                }
                webView.setBackgroundColor(barColor)
            }
        }
    }
}
