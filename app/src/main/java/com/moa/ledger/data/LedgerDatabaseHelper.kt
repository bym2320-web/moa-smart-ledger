package com.moa.ledger.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class LedgerDatabaseHelper(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DB_NAME, null, DB_VERSION) {

    companion object {
        private const val DB_NAME = "moa_smart_ledger.db"
        private const val DB_VERSION = 1
        private const val TABLE_TX = "transactions"
        private const val PREFS_NAME = "moa_ledger_prefs"
        private const val KEY_MONTHLY_BUDGET = "monthly_budget"
        private const val KEY_AUTO_POPUP = "auto_popup_enabled"
        private const val KEY_PUSH_ALERT = "push_alert_enabled"
        private const val KEY_STATUS_BAR = "status_bar_enabled"
        private const val KEY_FIXED_DATA = "fixed_expenses_json"
        private const val KEY_CYCLE_START_DAY = "cycle_start_day"
        private const val KEY_LEDGER_START_DATE = "ledger_start_date"
        private const val KEY_MONTHLY_SALARY = "monthly_salary"
        private const val KEY_SAVINGS_GOAL = "monthly_savings_goal"

        @Volatile
        private var instance: LedgerDatabaseHelper? = null

        fun getInstance(context: Context): LedgerDatabaseHelper {
            return instance ?: synchronized(this) {
                instance ?: LedgerDatabaseHelper(context).also { instance = it }
            }
        }

        fun formatDate(timestamp: Long): String {
            val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.KOREA)
            return sdf.format(Date(timestamp))
        }

        fun todayDateStr(): String = formatDate(System.currentTimeMillis())
    }

    private val appContext = context.applicationContext

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE $TABLE_TX (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                type TEXT NOT NULL,
                amount INTEGER NOT NULL,
                merchant TEXT NOT NULL,
                memo TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT '기타',
                payment_method TEXT NOT NULL DEFAULT '체크카드',
                card_name TEXT NOT NULL DEFAULT '',
                source TEXT NOT NULL DEFAULT 'manual',
                timestamp INTEGER NOT NULL,
                date_str TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_tx_date ON $TABLE_TX(date_str)")
        db.execSQL("CREATE INDEX idx_tx_timestamp ON $TABLE_TX(timestamp DESC)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Reserved for future schema migrations
    }

    fun insertTransaction(tx: Transaction): Long {
        val db = writableDatabase
        val values = ContentValues().apply {
            put("type", tx.type)
            put("amount", tx.amount)
            put("merchant", tx.merchant)
            put("memo", tx.memo)
            put("category", tx.category)
            put("payment_method", tx.paymentMethod)
            put("card_name", tx.cardName)
            put("source", tx.source)
            put("timestamp", tx.timestamp)
            put("date_str", tx.dateStr)
        }
        return db.insert(TABLE_TX, null, values)
    }

    fun updateTransaction(tx: Transaction): Int {
        val db = writableDatabase
        val values = ContentValues().apply {
            put("type", tx.type)
            put("amount", tx.amount)
            put("merchant", tx.merchant)
            put("memo", tx.memo)
            put("category", tx.category)
            put("payment_method", tx.paymentMethod)
            put("card_name", tx.cardName)
            put("timestamp", tx.timestamp)
            put("date_str", tx.dateStr)
        }
        return db.update(TABLE_TX, values, "id = ?", arrayOf(tx.id.toString()))
    }

    fun deleteTransaction(id: Long): Int {
        val db = writableDatabase
        return db.delete(TABLE_TX, "id = ?", arrayOf(id.toString()))
    }

    fun hasRecentAutoTransaction(type: String, amount: Long, withinMs: Long = 120_000L): Boolean {
        val cutoff = System.currentTimeMillis() - withinMs
        val db = readableDatabase
        db.rawQuery(
            "SELECT 1 FROM $TABLE_TX WHERE type = ? AND amount = ? AND source != 'manual' AND timestamp >= ? LIMIT 1",
            arrayOf(type, amount.toString(), cutoff.toString())
        ).use { cursor ->
            return cursor.moveToFirst()
        }
    }

    fun getAllTransactions(): List<Transaction> {
        val list = mutableListOf<Transaction>()
        val db = readableDatabase
        db.rawQuery(
            "SELECT id, type, amount, merchant, memo, category, payment_method, card_name, source, timestamp, date_str FROM $TABLE_TX ORDER BY timestamp DESC",
            null
        ).use { cursor ->
            while (cursor.moveToNext()) {
                list.add(
                    Transaction(
                        id = cursor.getLong(0),
                        type = cursor.getString(1),
                        amount = cursor.getLong(2),
                        merchant = cursor.getString(3),
                        memo = cursor.getString(4),
                        category = cursor.getString(5),
                        paymentMethod = cursor.getString(6),
                        cardName = cursor.getString(7),
                        source = cursor.getString(8),
                        timestamp = cursor.getLong(9),
                        dateStr = cursor.getString(10)
                    )
                )
            }
        }
        return list
    }

    fun getAllTransactionsJson(): String {
        val arr = JSONArray()
        for (tx in getAllTransactions()) {
            arr.put(tx.toJson())
        }
        return arr.toString()
    }

    fun getTodaySummary(): DailySummary {
        val today = todayDateStr()
        var expense = 0L
        var income = 0L
        var count = 0
        val db = readableDatabase
        db.rawQuery(
            "SELECT type, SUM(amount), COUNT(*) FROM $TABLE_TX WHERE date_str = ? GROUP BY type",
            arrayOf(today)
        ).use { cursor ->
            while (cursor.moveToNext()) {
                val type = cursor.getString(0)
                val sum = cursor.getLong(1)
                val cnt = cursor.getInt(2)
                if (type == "income") {
                    income += sum
                } else {
                    expense += sum
                }
                count += cnt
            }
        }
        return DailySummary(
            dateStr = today,
            todayExpense = expense,
            todayIncome = income,
            todayCount = count
        )
    }

    fun getMonthlyBudget(): Long {
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getLong(KEY_MONTHLY_BUDGET, 1_500_000L)
    }

    fun setMonthlyBudget(budget: Long) {
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putLong(KEY_MONTHLY_BUDGET, budget).apply()
    }

    fun isAutoPopupEnabled(): Boolean =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_AUTO_POPUP, true)

    fun setAutoPopupEnabled(enabled: Boolean) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_AUTO_POPUP, enabled).apply()
    }

    fun isPushAlertEnabled(): Boolean =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_PUSH_ALERT, true)

    fun setPushAlertEnabled(enabled: Boolean) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_PUSH_ALERT, enabled).apply()
    }

    fun isStatusBarEnabled(): Boolean =
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_STATUS_BAR, true)

    fun setStatusBarEnabled(enabled: Boolean) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putBoolean(KEY_STATUS_BAR, enabled).apply()
    }

    fun getFixedDataJson(): String {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_FIXED_DATA, "") ?: ""
    }

    fun saveFixedDataJson(json: String) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putString(KEY_FIXED_DATA, json).apply()
    }

    fun getCycleStartDay(): Int {
        val raw = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getInt(KEY_CYCLE_START_DAY, 1)
        return raw.coerceIn(1, 31)
    }

    fun setCycleStartDay(day: Int) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putInt(KEY_CYCLE_START_DAY, day.coerceIn(1, 31)).apply()
    }

    fun getLedgerStartDate(): String {
        val raw = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_LEDGER_START_DATE, "") ?: ""
        return if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(raw.trim())) raw.trim() else ""
    }

    fun setLedgerStartDate(dateStr: String) {
        val cleaned = dateStr.trim()
        val valid = if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(cleaned)) cleaned else ""
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putString(KEY_LEDGER_START_DATE, valid).apply()
    }

    fun getMonthlySalary(): Long {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getLong(KEY_MONTHLY_SALARY, 0L).coerceAtLeast(0L)
    }

    fun setMonthlySalary(salary: Long) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putLong(KEY_MONTHLY_SALARY, salary.coerceAtLeast(0L)).apply()
    }

    fun getSavingsGoal(): Long {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getLong(KEY_SAVINGS_GOAL, 0L).coerceAtLeast(0L)
    }

    fun setSavingsGoal(goal: Long) {
        appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit().putLong(KEY_SAVINGS_GOAL, goal.coerceAtLeast(0L)).apply()
    }

    /**
     * 설정된 월급 금액과 월급날(기준일)이 도래했으면 매달 1회 자동으로 '급여' 수입을 기록한다.
     * 이미 해당 월에 급여 기록이 있으면 중복 생성하지 않는다.
     */
    fun ensureAutoMonthlySalaryIfDue(): Boolean {
        val salary = getMonthlySalary()
        if (salary <= 0L) return false

        val payDay = getCycleStartDay()
        val now = Calendar.getInstance()
        val year = now.get(Calendar.YEAR)
        val monthZeroBased = now.get(Calendar.MONTH)
        val maxDay = now.getActualMaximum(Calendar.DAY_OF_MONTH)
        val clampedDay = payDay.coerceAtMost(maxDay)
        val ym = String.format(Locale.KOREA, "%04d-%02d", year, monthZeroBased + 1)
        val dueDateStr = String.format(Locale.KOREA, "%s-%02d", ym, clampedDay)

        if (dueDateStr > todayDateStr()) return false
        val ledgerStart = getLedgerStartDate()
        if (ledgerStart.isNotEmpty() && dueDateStr < ledgerStart) return false

        val db = readableDatabase
        db.rawQuery(
            """
            SELECT 1 FROM $TABLE_TX
            WHERE type = 'income' AND date_str LIKE ?
              AND (source = 'auto_salary' OR category = '급여' OR merchant LIKE '%월급%' OR merchant LIKE '%급여%')
            LIMIT 1
            """.trimIndent(),
            arrayOf("$ym-%")
        ).use { cursor ->
            if (cursor.moveToFirst()) return false
        }

        val dueCal = Calendar.getInstance().apply {
            set(year, monthZeroBased, clampedDay, 9, 0, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val tx = Transaction(
            type = "income",
            amount = salary,
            merchant = "월급 (자동 기록)",
            memo = "매월 ${payDay}일 월급 자동 수입",
            category = "급여",
            paymentMethod = "계좌이체",
            cardName = "월급 자동",
            source = "auto_salary",
            timestamp = dueCal.timeInMillis,
            dateStr = dueDateStr
        )
        return insertTransaction(tx) > 0L
    }
}
