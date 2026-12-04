package com.moa.ledger.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.RingtoneManager
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.moa.ledger.R
import com.moa.ledger.data.AutoBackupManager
import com.moa.ledger.data.LedgerDatabaseHelper
import com.moa.ledger.parser.CardTransactionParser
import com.moa.ledger.parser.ParsedCardEvent
import com.moa.ledger.ui.QuickEntryPopupActivity
import java.text.NumberFormat
import java.util.Locale

object CardAlertNotifier {

    const val CHANNEL_CARD_ALERT = "moa_card_usage_alert"
    const val CHANNEL_STATUS_BAR = "moa_daily_status_bar"
    const val ACTION_LEDGER_UPDATED = "com.moa.ledger.ACTION_LEDGER_UPDATED"

    private const val ALERT_NOTIFICATION_BASE_ID = 2000

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val alertSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val alertChannel = NotificationChannel(
            CHANNEL_CARD_ALERT,
            "카드 사용 실시간 푸시 알림",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "체크카드 또는 신용카드 사용 시 즉시 알람 푸시와 입력 팝업을 띄웁니다."
            enableVibration(true)
            vibrationPattern = longArrayOf(0L, 180L, 80L, 180L)
            setSound(alertSound, null)
            lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
        }

        val statusChannel = NotificationChannel(
            CHANNEL_STATUS_BAR,
            "상태창 오늘 지출/수입 상시 표시",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "휴대폰 상태창에 오늘의 총 지출과 수입을 항상 표시합니다."
            setShowBadge(false)
            enableVibration(false)
            setSound(null, null)
        }

        manager.createNotificationChannel(alertChannel)
        manager.createNotificationChannel(statusChannel)
    }

    fun handleDetectedEvent(context: Context, event: ParsedCardEvent) {
        if (CardTransactionParser.isDuplicate(event)) return

        ensureChannels(context)
        val db = LedgerDatabaseHelper.getInstance(context)
        // 앱이 재시작된 뒤 지연 도착한 문자/카톡 중복 알림도 DB 기록으로 2차 차단
        if (db.hasRecentAutoTransaction(event.type, event.amount, 120_000L)) return

        val popupIntent = QuickEntryPopupActivity.createIntent(context, event)

        // 1. 카드 사용과 동시에 휴대폰 알람 푸시 발송
        if (db.isPushAlertEnabled()) {
            showCardUsageAlert(context, event, popupIntent)
        }

        // 2. 자동 입력 전 사용자가 지출 내용을 직접 적고 확인하는 팝업 즉시 실행
        if (db.isAutoPopupEnabled()) {
            launchPopupIfAllowed(context, popupIntent)
        }
    }

    fun showCardUsageAlert(context: Context, event: ParsedCardEvent, popupIntent: Intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val stableBucket = (("${event.type}|${event.amount}".hashCode() and 0x7fffffff) % 900)
        val notificationId = ALERT_NOTIFICATION_BASE_ID + stableBucket
        val pendingPopup = PendingIntent.getActivity(
            context,
            notificationId,
            popupIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val formattedAmount = NumberFormat.getNumberInstance(Locale.KOREA).format(event.amount)
        val typeLabel = if (event.type == "income") "수입" else "결제"
        val title = "💳 ${event.cardName} ${typeLabel} ${formattedAmount}원"
        val body = "${event.merchant} · 터치하여 어떤 지출인지 입력 후 가계부에 저장하세요"

        val builder = NotificationCompat.Builder(context, CHANNEL_CARD_ALERT)
            .setSmallIcon(R.drawable.ic_stat_ledger)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$body\n결제수단: ${event.paymentMethod} | 추천분류: ${event.suggestedCategory}"))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(pendingPopup)
            .addAction(
                R.drawable.ic_stat_ledger,
                "지출 내용 입력",
                pendingPopup
            )

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        } catch (_: SecurityException) {
            // 알림 권한 미허용 시 안전하게 무시
        }
    }

    private fun launchPopupIfAllowed(context: Context, popupIntent: Intent) {
        val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
            Settings.canDrawOverlays(context)
        if (!canOverlay) {
            // 다른 앱 위 표시 권한이 없으면 상단 푸시 알림 터치로 팝업 열기
            return
        }
        try {
            popupIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(popupIntent)
        } catch (_: Exception) {
            // Android 백그라운드 실행 제한 시 푸시 알림을 통해 안전하게 폴백
        }
    }

    fun notifyLedgerChanged(context: Context) {
        val db = LedgerDatabaseHelper.getInstance(context)
        if (db.isStatusBarEnabled()) {
            DailyStatusBarService.refresh(context)
        }
        // 거래 추가·수정·삭제 시 휴대폰 내부 자동 백업 즉시 갱신
        AutoBackupManager.backupAsync(context)
        val broadcast = Intent(ACTION_LEDGER_UPDATED).apply {
            setPackage(context.packageName)
        }
        context.sendBroadcast(broadcast)
    }
}
