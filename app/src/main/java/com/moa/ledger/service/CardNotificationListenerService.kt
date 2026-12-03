package com.moa.ledger.service

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.moa.ledger.parser.CardTransactionParser

class CardNotificationListenerService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        val pkg = sbn.packageName ?: return
        // 자기 자신 알림 및 상시 진행 중 알림은 무시
        if (pkg == packageName) return
        if (sbn.isOngoing) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val body = if (!bigText.isNullOrBlank()) bigText else text

        val source = when (pkg) {
            "com.samsung.android.messaging", "com.google.android.apps.messaging" -> "auto_sms"
            else -> "auto_push"
        }

        val event = CardTransactionParser.parse(
            title = title,
            body = body,
            packageName = pkg,
            source = source
        ) ?: return

        CardAlertNotifier.handleDetectedEvent(applicationContext, event)
    }
}
