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
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import com.moa.ledger.R
import com.moa.ledger.data.LedgerDatabaseHelper
import com.moa.ledger.data.Transaction
import com.moa.ledger.parser.CardTransactionParser
import com.moa.ledger.parser.ParsedCardEvent
import com.moa.ledger.service.CardAlertNotifier
import com.moa.ledger.service.CardNotificationListenerService
import com.moa.ledger.service.DailyStatusBarService
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var db: LedgerDatabaseHelper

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

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        window.statusBarColor = Color.parseColor("#080D1A")
        window.navigationBarColor = Color.parseColor("#080D1A")
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = false

        db = LedgerDatabaseHelper.getInstance(this)
        CardAlertNotifier.ensureChannels(this)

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
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = WebViewClient()
        webView.addJavascriptInterface(LedgerJsBridge(), "AndroidBridge")
        webView.loadUrl("file:///android_asset/www/index.html")

        if (db.isStatusBarEnabled()) {
            DailyStatusBarService.refresh(this)
        }
    }

    override fun onResume() {
        super.onResume()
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

    private fun hasSmsPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECEIVE_SMS
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun canDrawOverlays(): Boolean {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
    }

    inner class LedgerJsBridge {

        @JavascriptInterface
        fun isNativeAndroid(): Boolean = true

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
                put("autoPopupEnabled", db.isAutoPopupEnabled())
                put("pushAlertEnabled", db.isPushAlertEnabled())
                put("statusBarEnabled", db.isStatusBarEnabled())
            }.toString()
        }

        @JavascriptInterface
        fun saveSettings(jsonStr: String) {
            val obj = JSONObject(jsonStr)
            if (obj.has("monthlyBudget")) db.setMonthlyBudget(obj.getLong("monthlyBudget"))
            if (obj.has("autoPopupEnabled")) db.setAutoPopupEnabled(obj.getBoolean("autoPopupEnabled"))
            if (obj.has("pushAlertEnabled")) db.setPushAlertEnabled(obj.getBoolean("pushAlertEnabled"))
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
                put("sms", hasSmsPermission())
            }.toString()
        }

        @JavascriptInterface
        fun requestRuntimePermissions() {
            val perms = mutableListOf(Manifest.permission.RECEIVE_SMS)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                perms.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            runOnUiThread {
                requestPermissionLauncher.launch(perms.toTypedArray())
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
    }
}
