package com.moa.ledger.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.moa.ledger.data.LedgerDatabaseHelper

class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val db = LedgerDatabaseHelper.getInstance(context)
            if (db.isStatusBarEnabled()) {
                DailyStatusBarService.refresh(context)
            }
        }
    }
}
