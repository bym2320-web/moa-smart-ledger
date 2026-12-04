package com.moa.ledger.ui

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.chip.Chip
import com.google.android.material.chip.ChipGroup
import com.moa.ledger.R
import com.moa.ledger.data.LedgerDatabaseHelper
import com.moa.ledger.data.Transaction
import com.moa.ledger.parser.ParsedCardEvent
import com.moa.ledger.service.CardAlertNotifier
import java.text.NumberFormat
import java.util.Locale

class QuickEntryPopupActivity : AppCompatActivity() {

    companion object {
        private const val EXTRA_TYPE = "extra_type"
        private const val EXTRA_AMOUNT = "extra_amount"
        private const val EXTRA_MERCHANT = "extra_merchant"
        private const val EXTRA_PAYMENT_METHOD = "extra_payment_method"
        private const val EXTRA_CARD_NAME = "extra_card_name"
        private const val EXTRA_CATEGORY = "extra_category"
        private const val EXTRA_SOURCE = "extra_source"

        fun createIntent(context: Context, event: ParsedCardEvent): Intent {
            return Intent(context, QuickEntryPopupActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_TYPE, event.type)
                putExtra(EXTRA_AMOUNT, event.amount)
                putExtra(EXTRA_MERCHANT, event.merchant)
                putExtra(EXTRA_PAYMENT_METHOD, event.paymentMethod)
                putExtra(EXTRA_CARD_NAME, event.cardName)
                putExtra(EXTRA_CATEGORY, event.suggestedCategory)
                putExtra(EXTRA_SOURCE, event.source)
            }
        }

        fun createManualIntent(context: Context): Intent {
            return Intent(context, QuickEntryPopupActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_TYPE, "expense")
                putExtra(EXTRA_AMOUNT, 0L)
                putExtra(EXTRA_MERCHANT, "")
                putExtra(EXTRA_PAYMENT_METHOD, "체크카드")
                putExtra(EXTRA_CARD_NAME, "직접 입력")
                putExtra(EXTRA_CATEGORY, "식비")
                putExtra(EXTRA_SOURCE, "manual")
            }
        }
    }

    private var selectedType: String = "expense"
    private var selectedCategory: String = "식비"
    private var paymentMethod: String = "체크카드"
    private var cardName: String = "카드"
    private var source: String = "auto_push"

    private val expenseCategories = listOf(
        "식비", "카페/간식", "데이트", "교통", "쇼핑", "생활/마트", "의료/건강", "구독/통신", "문화/여가", "기타"
    )
    private val incomeCategories = listOf(
        "급여", "용돈", "금융수입", "부수입", "기타수입"
    )
    private var isSaved: Boolean = false

    private lateinit var tvBadge: TextView
    private lateinit var tvCardInfo: TextView
    private lateinit var btnTypeExpense: Button
    private lateinit var btnTypeIncome: Button
    private lateinit var etAmount: EditText
    private lateinit var etMerchant: EditText
    private lateinit var etMemo: EditText
    private lateinit var chipGroup: ChipGroup

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_quick_entry_popup)

        window?.apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            setLayout(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.WRAP_CONTENT
            )
            setGravity(Gravity.CENTER)
            addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            setDimAmount(0.65f)
        }
        setFinishOnTouchOutside(false)

        bindViews()
        populateFromIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        populateFromIntent(intent)
    }

    private fun bindViews() {
        tvBadge = findViewById(R.id.tv_popup_badge)
        tvCardInfo = findViewById(R.id.tv_popup_card_info)
        btnTypeExpense = findViewById(R.id.btn_type_expense)
        btnTypeIncome = findViewById(R.id.btn_type_income)
        etAmount = findViewById(R.id.et_popup_amount)
        etMerchant = findViewById(R.id.et_popup_merchant)
        etMemo = findViewById(R.id.et_popup_memo)
        chipGroup = findViewById(R.id.chip_group_category)

        // 숫자 입력 시 실시간 천 단위 콤마(,) 자동 표시
        etAmount.addTextChangedListener(object : TextWatcher {
            private var isFormatting = false

            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (isFormatting) return
                isFormatting = true
                val digitsOnly = s?.toString()?.replace(Regex("[^0-9]"), "") ?: ""
                val formatted = if (digitsOnly.isNotEmpty()) {
                    val num = digitsOnly.toLongOrNull()
                    if (num != null) NumberFormat.getNumberInstance(Locale.KOREA).format(num) else digitsOnly
                } else {
                    ""
                }
                if (s.toString() != formatted) {
                    etAmount.setText(formatted)
                    etAmount.setSelection(formatted.length)
                }
                isFormatting = false
            }
        })

        btnTypeExpense.setOnClickListener {
            selectedType = "expense"
            if (!expenseCategories.contains(selectedCategory)) {
                selectedCategory = expenseCategories.first()
            }
            updateTypeButtons()
            renderCategoryChips()
        }

        btnTypeIncome.setOnClickListener {
            selectedType = "income"
            if (!incomeCategories.contains(selectedCategory)) {
                selectedCategory = incomeCategories.first()
            }
            updateTypeButtons()
            renderCategoryChips()
        }

        findViewById<Button>(R.id.btn_popup_cancel).setOnClickListener {
            finish()
        }

        findViewById<Button>(R.id.btn_popup_save).setOnClickListener {
            saveAndClose()
        }
    }

    private fun populateFromIntent(intent: Intent) {
        isSaved = false
        selectedType = intent.getStringExtra(EXTRA_TYPE) ?: "expense"
        val amount = intent.getLongExtra(EXTRA_AMOUNT, 0L)
        val merchant = intent.getStringExtra(EXTRA_MERCHANT) ?: ""
        paymentMethod = intent.getStringExtra(EXTRA_PAYMENT_METHOD) ?: "체크카드"
        cardName = intent.getStringExtra(EXTRA_CARD_NAME) ?: "카드"
        selectedCategory = intent.getStringExtra(EXTRA_CATEGORY)
            ?: if (selectedType == "income") "기타수입" else "식비"
        source = intent.getStringExtra(EXTRA_SOURCE) ?: "auto_push"

        tvBadge.text = when (source) {
            "auto_push" -> "💳 카드 푸시 자동 감지"
            "auto_sms" -> "💬 카드 문자 자동 감지"
            else -> "✍️ 빠른 내역 입력"
        }
        tvCardInfo.text = "$paymentMethod · $cardName"

        if (amount > 0L) {
            etAmount.setText(NumberFormat.getNumberInstance(Locale.KOREA).format(amount))
        } else {
            etAmount.setText("")
        }
        etMerchant.setText(merchant)
        etMemo.setText("")

        updateTypeButtons()
        renderCategoryChips()

        // 사용자가 바로 어떤 지출인지 메모를 적을 수 있도록 포커스 이동
        if (amount > 0L) {
            etMemo.requestFocus()
        } else {
            etAmount.requestFocus()
        }
    }

    private fun updateTypeButtons() {
        val isExpense = selectedType == "expense"
        btnTypeExpense.setBackgroundResource(
            if (isExpense) R.drawable.bg_btn_primary else R.drawable.bg_btn_secondary
        )
        btnTypeExpense.setTextColor(
            Color.parseColor(if (isExpense) "#071318" else "#94A3B8")
        )
        btnTypeIncome.setBackgroundResource(
            if (!isExpense) R.drawable.bg_btn_primary else R.drawable.bg_btn_secondary
        )
        btnTypeIncome.setTextColor(
            Color.parseColor(if (!isExpense) "#071318" else "#94A3B8")
        )
    }

    private fun renderCategoryChips() {
        chipGroup.removeAllViews()
        val items = if (selectedType == "income") incomeCategories else expenseCategories
        for (cat in items) {
            val chip = Chip(this).apply {
                text = cat
                isCheckable = true
                isChecked = (cat == selectedCategory)
                setChipBackgroundColorResource(
                    if (cat == selectedCategory) R.color.moa_mint else R.color.moa_surface_elevated
                )
                setTextColor(
                    Color.parseColor(if (cat == selectedCategory) "#071318" else "#CBD5E1")
                )
                chipStrokeWidth = 1f
                setChipStrokeColorResource(R.color.moa_border)
                setOnClickListener {
                    selectedCategory = cat
                    renderCategoryChips()
                }
            }
            chipGroup.addView(chip)
        }
    }

    private fun saveAndClose() {
        if (isSaved) return
        val rawAmount = etAmount.text.toString().replace(",", "").trim()
        val amount = rawAmount.toLongOrNull()
        if (amount == null || amount <= 0L) {
            Toast.makeText(this, "금액을 정확히 입력해 주세요.", Toast.LENGTH_SHORT).show()
            etAmount.requestFocus()
            return
        }

        val merchant = etMerchant.text.toString().trim().ifEmpty {
            if (selectedType == "income") "수입 내역" else "지출 내역"
        }
        val memo = etMemo.text.toString().trim()
        val now = System.currentTimeMillis()

        val tx = Transaction(
            type = selectedType,
            amount = amount,
            merchant = merchant,
            memo = memo,
            category = selectedCategory,
            paymentMethod = paymentMethod,
            cardName = cardName,
            source = source,
            timestamp = now,
            dateStr = LedgerDatabaseHelper.formatDate(now)
        )

        isSaved = true
        LedgerDatabaseHelper.getInstance(this).insertTransaction(tx)
        CardAlertNotifier.notifyLedgerChanged(this)

        Toast.makeText(this, "가계부에 저장되었어요 ✨", Toast.LENGTH_SHORT).show()
        finish()
    }
}
