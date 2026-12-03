package com.moa.ledger.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import com.moa.ledger.parser.CardTransactionParser

class CardSmsReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val sender = messages.firstOrNull()?.displayOriginatingAddress ?: ""
        val fullBody = messages.joinToString("") { it.messageBody ?: "" }
        if (fullBody.isBlank()) return

        val event = CardTransactionParser.parse(
            title = sender,
            body = fullBody,
            packageName = null,
            source = "auto_sms"
        ) ?: return

        CardAlertNotifier.handleDetectedEvent(context.applicationContext, event)
    }
}
