package com.moa.ledger.data

import org.json.JSONObject

data class Transaction(
    val id: Long = 0L,
    val type: String,          // "expense" or "income"
    val amount: Long,
    val merchant: String,
    val memo: String,
    val category: String,
    val paymentMethod: String, // "체크카드", "신용카드", "계좌이체", "현금"
    val cardName: String,
    val source: String,        // "auto_push", "auto_sms", "manual"
    val timestamp: Long,
    val dateStr: String        // "yyyy-MM-dd"
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("type", type)
        put("amount", amount)
        put("merchant", merchant)
        put("memo", memo)
        put("category", category)
        put("paymentMethod", paymentMethod)
        put("cardName", cardName)
        put("source", source)
        put("timestamp", timestamp)
        put("dateStr", dateStr)
    }
}

data class DailySummary(
    val dateStr: String,
    val todayExpense: Long,
    val todayIncome: Long,
    val todayCount: Int
)
