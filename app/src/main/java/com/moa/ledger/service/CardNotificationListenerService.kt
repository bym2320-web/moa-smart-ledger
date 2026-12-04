package com.moa.ledger.service

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.moa.ledger.parser.CardTransactionParser
import java.util.concurrent.ConcurrentHashMap

class CardNotificationListenerService : NotificationListenerService() {

    companion object {
        private val seenNotificationKeys = ConcurrentHashMap<String, Long>()
        private const val NOTIF_KEY_TTL_MS = 120_000L
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        val pkg = sbn.packageName ?: return
        val notification = sbn.notification ?: return
        // 자기 자신 알림, 상시 진행 중 알림, 그룹 요약 알림(카톡/문자 중복 원인) 무시
        if (pkg == packageName) return
        if (sbn.isOngoing) return
        if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val now = System.currentTimeMillis()
        seenNotificationKeys.entries.removeIf { now - it.value > NOTIF_KEY_TTL_MS }
        val notifFingerprint = "${sbn.key}|${sbn.postTime}"
        if (seenNotificationKeys.putIfAbsent(notifFingerprint, now) != null) return

        val extras = notification.extras ?: return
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
