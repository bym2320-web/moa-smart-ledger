package com.moa.ledger.service

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.moa.ledger.R
import com.moa.ledger.data.LedgerDatabaseHelper
import com.moa.ledger.ui.MainActivity
import com.moa.ledger.ui.QuickEntryPopupActivity
import java.text.NumberFormat
import java.util.Locale

class DailyStatusBarService : Service() {

    companion object {
        const val NOTIFICATION_ID = 1001
        private const val ACTION_REFRESH = "com.moa.ledger.ACTION_REFRESH_STATUS_BAR"

        fun refresh(context: Context) {
            val intent = Intent(context, DailyStatusBarService::class.java).apply {
                action = ACTION_REFRESH
            }
            try {
                ContextCompat.startForegroundService(context, intent)
            } catch (_: Exception) {
                // 포그라운드 시작 제한 상황 안전 처리
            }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, DailyStatusBarService::class.java))
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        CardAlertNotifier.ensureChannels(this)
        val notification = buildStatusNotification()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        return START_STICKY
    }

    private fun buildStatusNotification(): Notification {
        val db = LedgerDatabaseHelper.getInstance(this)
        db.ensureAutoMonthlySalaryIfDue()
        val summary = db.getTodaySummary()
        val nf = NumberFormat.getNumberInstance(Locale.KOREA)

        val expenseText = "${nf.format(summary.todayExpense)}원"
        val incomeText = "${nf.format(summary.todayIncome)}원"
        val net = summary.todayIncome - summary.todayExpense
        val netSign = if (net >= 0) "+" else "-"
        val netText = "${netSign}${nf.format(kotlin.math.abs(net))}원"

        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openAppPending = PendingIntent.getActivity(
            this,
            100,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val quickAddIntent = QuickEntryPopupActivity.createManualIntent(this)
        val quickAddPending = PendingIntent.getActivity(
            this,
            101,
            quickAddIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = "오늘 지출 $expenseText  ·  수입 $incomeText"
        val subText = "오늘 ${summary.todayCount}건 기록 · 순수지 $netText"

        return NotificationCompat.Builder(this, CardAlertNotifier.CHANNEL_STATUS_BAR)
            .setSmallIcon(R.drawable.ic_stat_ledger)
            .setContentTitle(title)
            .setContentText(subText)
            .setSubText("똑똑가계부 · ${summary.dateStr}")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openAppPending)
            .addAction(R.drawable.ic_stat_ledger, "+ 직접 입력", quickAddPending)
            .addAction(R.drawable.ic_stat_ledger, "가계부 열기", openAppPending)
            .build()
    }
}
