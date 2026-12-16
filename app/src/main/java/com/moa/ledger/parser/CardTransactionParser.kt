package com.moa.ledger.parser

import java.util.concurrent.ConcurrentHashMap

data class ParsedCardEvent(
    val type: String,           // "expense" or "income"
    val amount: Long,
    val merchant: String,
    val paymentMethod: String,  // "체크카드", "신용카드", "계좌이체"
    val cardName: String,
    val suggestedCategory: String,
    val rawText: String,
    val source: String,         // "auto_push" or "auto_sms"
    val packageName: String = "",
    val installmentMonths: Int = 0
)

object CardTransactionParser {

    // 국내 주요 카드사 / 은행 / 간편결제 앱 패키지명 매핑
    val KNOWN_FINANCE_PACKAGES: Map<String, String> = mapOf(
        "com.shcard.smartpay" to "신한 SOL페이",
        "com.shinhan.sbanking" to "신한은행",
        "com.kbcard.cxh.appcard" to "KB Pay",
        "com.kbstar.kbbank" to "KB국민은행",
        "kr.co.samsungcard.mpocket" to "삼성카드",
        "com.hyundaicard.appcard" to "현대카드",
        "com.lcacApp" to "롯데카드",
        "com.hanaskcard.paycla" to "하나페이",
        "com.kebhana.hanapush" to "하나은행",
        "com.wooricard.smartapp" to "우리카드",
        "com.wooribank.smart.npib" to "우리은행",
        "nh.smart.nhallonepay" to "NH올원페이",
        "nh.smart.banking" to "NH농협은행",
        "com.kakaobank.channel" to "카카오뱅크",
        "viva.republica.toss" to "토스",
        "com.kakaopay.app" to "카카오페이",
        "com.nhn.android.nmap" to "네이버페이",
        "com.naverfin.payapp" to "네이버페이",
        "com.ibk.android.ionebank" to "IBK기업은행",
        "com.kbankwith.smartbank" to "케이뱅크",
        "kvp.jjy.MispAndroid320" to "BC 페이북",
        "com.bccard.paybooc" to "BC 페이북",
        "com.epost.psf.sdsi" to "우체국",
        "com.smg.spbs" to "새마을금고",
        "kr.co.cu.onbank" to "신협",
        "com.citibank.cardapp" to "씨티카드",
        "com.scbank.ma30" to "SC제일은행",
        "com.samsung.android.messaging" to "문자(SMS)",
        "com.google.android.apps.messaging" to "문자(SMS)",
        "com.kakao.talk" to "카카오톡 알림톡"
    )

    private val IGNORE_KEYWORDS = listOf(
        "광고", "(광고)", "[광고]", "이벤트", "인증번호", "본인확인",
        "OTP", "보안카드", "마케팅", "쿠폰이 도착", "혜택 안내", "로그인",
        "비밀번호", "한도 안내", "명세서", "결제예정금액", "자동이체 예정"
    )

    private val TRANSACTION_KEYWORDS = listOf(
        "승인", "결제", "체크", "일시불", "할부", "출금", "입금", "사용", "결제완료", "이체"
    )

    private val INCOME_KEYWORDS = listOf(
        "입금", "급여", "월급", "이자입금", "캐시백 입금", "환불", "취소완료", "승인취소"
    )

    private val AMOUNT_REGEX = Regex("""([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,9})\s*원""")
    private val KRW_AMOUNT_REGEX = Regex("""(?:KRW|₩)\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,9})""", RegexOption.IGNORE_CASE)

    private data class DedupRecord(
        val timestamp: Long,
        val normalizedMerchant: String,
        val normalizedRaw: String,
        val packageName: String
    )

    private val recentEvents = ConcurrentHashMap<String, MutableList<DedupRecord>>()
    private val dedupLock = Any()
    // 카드사 푸시 -> 은행 출금 알림 -> 카톡 알림톡 -> 문자(SMS) 지연 도착(최대 90~180초) 중복 방지
    private const val CROSS_CHANNEL_DEDUP_WINDOW_MS = 90_000L
    private const val SAME_MERCHANT_DEDUP_WINDOW_MS = 180_000L

    fun isKnownFinancePackage(packageName: String): Boolean {
        return KNOWN_FINANCE_PACKAGES.containsKey(packageName)
    }

    fun parse(
        title: String?,
        body: String?,
        packageName: String?,
        source: String
    ): ParsedCardEvent? {
        val combined = listOfNotNull(title?.trim(), body?.trim())
            .filter { it.isNotEmpty() }
            .joinToString("\n")
        if (combined.isBlank()) return null

        // 광고/인증 메시지 필터링
        if (IGNORE_KEYWORDS.any { combined.contains(it, ignoreCase = true) }) {
            return null
        }

        // 금융 앱이 아닌 경우 거래 키워드 존재 여부 엄격 검증
        val isFinanceApp = packageName != null && isKnownFinancePackage(packageName)
        val hasTxKeyword = TRANSACTION_KEYWORDS.any { combined.contains(it) }
        if (!hasTxKeyword) return null

        // 금액 추출 (잔액 숫자 오인 방지: 잔액 뒤 금액 제외 시도)
        val cleanedForAmount = combined.replace(Regex("""잔액\s*[0-9,]+\s*원"""), "")
            .replace(Regex("""누적\s*[0-9,]+\s*원"""), "")
        val amountMatch = AMOUNT_REGEX.find(cleanedForAmount)
            ?: KRW_AMOUNT_REGEX.find(cleanedForAmount)
            ?: return null

        val amount = amountMatch.groupValues[1].replace(",", "").toLongOrNull() ?: return null
        if (amount <= 0L || amount > 999_999_999L) return null

        // 지출 / 수입 판별
        val isIncome = INCOME_KEYWORDS.any { combined.contains(it) } && !combined.contains("출금")
        val type = if (isIncome) "income" else "expense"

        // 결제 수단 판별 (체크카드 / 신용카드 / 계좌이체)
        val paymentMethod = when {
            combined.contains("체크") -> "체크카드"
            combined.contains("신용") || combined.contains("일시불") || combined.contains("할부") || combined.contains("카드") -> "신용카드"
            combined.contains("입금") || combined.contains("출금") || combined.contains("이체") -> "계좌이체"
            isFinanceApp -> "체크카드"
            else -> "신용카드"
        }

        val cardName = detectCardName(combined, packageName)
        val merchant = extractMerchant(title, body, cardName)
        val suggestedCategory = guessCategory(merchant, combined, type)
        val installmentMonths = detectInstallmentMonths(combined)

        return ParsedCardEvent(
            type = type,
            amount = amount,
            merchant = merchant,
            paymentMethod = paymentMethod,
            cardName = cardName,
            suggestedCategory = suggestedCategory,
            rawText = combined,
            source = source,
            packageName = packageName ?: "",
            installmentMonths = installmentMonths
        )
    }

    private fun detectInstallmentMonths(text: String): Int {
        if (text.contains("일시불")) return 0
        val patterns = listOf(
            Regex("""([2-9]|[1-5][0-9]|60)\s*개월\s*할부"""),
            Regex("""할부\s*([2-9]|[1-5][0-9]|60)\s*개월"""),
            Regex("""([2-9]|[1-5][0-9]|60)\s*개월""")
        )
        for (regex in patterns) {
            val m = regex.find(text)
            if (m != null) {
                val months = m.groupValues[1].toIntOrNull() ?: 0
                if (months in 2..60) return months
            }
        }
        return 0
    }

    private fun normalizeForDedup(text: String): String {
        return text
            .lowercase()
            .replace("(주)", "")
            .replace("주식회사", "")
            .replace(Regex("""[^가-힣a-z0-9]"""), "")
    }

    fun isDuplicate(event: ParsedCardEvent): Boolean {
        val now = System.currentTimeMillis()
        val amountKey = "${event.type}|${event.amount}"
        val normMerchant = normalizeForDedup(event.merchant)
        val normRaw = normalizeForDedup(event.rawText).take(60)

        synchronized(dedupLock) {
            // 만료된 캐시 정리
            val iter = recentEvents.entries.iterator()
            while (iter.hasNext()) {
                val entry = iter.next()
                entry.value.removeAll { now - it.timestamp > SAME_MERCHANT_DEDUP_WINDOW_MS }
                if (entry.value.isEmpty()) iter.remove()
            }

            val history = recentEvents.getOrPut(amountKey) { mutableListOf() }
            val duplicated = history.any { prev ->
                val elapsed = now - prev.timestamp
                // 1) 90초 이내 동일 타입 + 동일 금액 (카드앱/은행앱/문자/카톡 표기 차이 모두 차단)
                if (elapsed <= CROSS_CHANNEL_DEDUP_WINDOW_MS) return@any true
                // 2) 180초 이내 동일 원문 또는 유사 가맹점명 재전송 차단
                if (normRaw.isNotEmpty() && normRaw == prev.normalizedRaw) return@any true
                val sameMerchant = normMerchant.length >= 2 && prev.normalizedMerchant.length >= 2 &&
                    (normMerchant.take(4) == prev.normalizedMerchant.take(4) ||
                        normMerchant.contains(prev.normalizedMerchant) ||
                        prev.normalizedMerchant.contains(normMerchant))
                sameMerchant && elapsed <= SAME_MERCHANT_DEDUP_WINDOW_MS
            }

            if (duplicated) return true

            history.add(
                DedupRecord(
                    timestamp = now,
                    normalizedMerchant = normMerchant,
                    normalizedRaw = normRaw,
                    packageName = event.packageName
                )
            )
            return false
        }
    }

    private fun detectCardName(text: String, packageName: String?): String {
        val patterns = listOf(
            "신한체크" to "신한 체크카드",
            "신한카드" to "신한카드",
            "신한" to "신한카드",
            "KB국민체크" to "KB국민 체크카드",
            "국민체크" to "KB국민 체크카드",
            "KB국민" to "KB국민카드",
            "KB Pay" to "KB Pay",
            "카카오뱅크" to "카카오뱅크",
            "카카오페이" to "카카오페이",
            "토스뱅크" to "토스뱅크",
            "토스" to "토스",
            "삼성카드" to "삼성카드",
            "현대카드" to "현대카드",
            "롯데카드" to "롯데카드",
            "하나카드" to "하나카드",
            "하나체크" to "하나 체크카드",
            "우리카드" to "우리카드",
            "우리체크" to "우리 체크카드",
            "농협체크" to "NH농협 체크카드",
            "NH농협" to "NH농협카드",
            "농협" to "NH농협",
            "기업체크" to "IBK 체크카드",
            "IBK" to "IBK기업은행",
            "케이뱅크" to "케이뱅크",
            "네이버페이" to "네이버페이",
            "BC카드" to "BC카드",
            "비씨" to "BC카드"
        )
        for ((keyword, label) in patterns) {
            if (text.contains(keyword, ignoreCase = true)) {
                return if (text.contains("체크") && !label.contains("체크")) "$label 체크" else label
            }
        }
        return KNOWN_FINANCE_PACKAGES[packageName] ?: "카드"
    }

    private fun extractMerchant(title: String?, body: String?, cardName: String): String {
        val rawLines = listOfNotNull(body, title)
            .flatMap { it.split("\n") }
            .map { it.trim() }
            .filter { it.isNotEmpty() }

        // "사용처: OO" 또는 "가맹점: OO" 패턴 우선 탐색
        val explicitRegex = Regex("""(?:가맹점|사용처|결제처|상호)\s*[:：]?\s*([^\n,]+)""")
        for (line in rawLines) {
            val m = explicitRegex.find(line)
            if (m != null) {
                val cand = m.groupValues[1].trim()
                if (cand.isNotEmpty()) return cand.take(24)
            }
        }

        // 줄바꿈 기반 가맹점 추출 (금액/시간/승인 키워드가 없는 가장 깔끔한 줄)
        val noiseTokens = listOf(
            "[Web발신]", "Web발신", "승인", "결제", "일시불", "할부", "체크", "신용",
            "잔액", "누적", "원", "출금", "입금", "카드", cardName
        )

        for (line in rawLines.reversed()) {
            val cleaned = line
                .replace(Regex("""\[[^\]]*]"""), "")
                .replace(Regex("""\d{2}/\d{2}\s+\d{2}:\d{2}"""), "")
                .replace(Regex("""\d{2}:\d{2}"""), "")
                .replace(Regex("""[0-9,]+\s*원"""), "")
                .replace(Regex("""[0-9*]{4,}"""), "")
                .trim()

            if (cleaned.length in 2..26 && noiseTokens.none { cleaned == it || cleaned.startsWith("$it ") }) {
                return cleaned
            }
        }

        // 한 줄 메시지에서 금액 뒤의 텍스트 추출 (예: "신한체크 승인 5,500원 스타벅스 강남점")
        val full = rawLines.joinToString(" ")
        val afterAmount = Regex("""[0-9,]+\s*원\s+(?:일시불\s+|할부\s+)?([^\d\[\]\n]{2,24})""").find(full)
        if (afterAmount != null) {
            val cand = afterAmount.groupValues[1]
                .replace("승인", "")
                .replace("결제", "")
                .replace("완료", "")
                .trim()
            if (cand.length >= 2) return cand.take(24)
        }

        return "$cardName 사용"
    }

    fun guessCategory(merchant: String, fullText: String, type: String): String {
        if (type == "income") {
            return when {
                fullText.contains("급여") || fullText.contains("월급") -> "급여"
                fullText.contains("이자") || fullText.contains("배당") -> "금융수입"
                fullText.contains("용돈") -> "용돈"
                else -> "기타수입"
            }
        }
        val text = "$merchant $fullText".lowercase()
        return when {
            listOf("스타벅스", "투썸", "이디야", "메가커피", "컴포즈", "빽다방", "폴바셋", "할리스", "카페", "커피", "베이커리", "파리바게뜨", "뚜레쥬르")
                .any { text.contains(it) } -> "카페/간식"
            listOf("배달의민족", "배민", "쿠팡이츠", "요기요", "식당", "김밥", "국밥", "치킨", "피자", "버거", "맥도날드", "롯데리아", "서브웨이", "한식", "중식", "일식", "분식", "고기", "회")
                .any { text.contains(it) } -> "식비"
            listOf("카카오t", "택시", "버스", "지하철", "티머니", "코레일", "ktx", "srt", "주유", "gs칼텍스", "sk에너지", "에쓰오일", "하이패스", "주차")
                .any { text.contains(it) } -> "교통"
            listOf("쿠팡", "네이버페이", "네이버쇼핑", "무신사", "올리브영", "다이소", "유니클로", "백화점", "아울렛", "11번가", "지마켓", "옥션", "ssg")
                .any { text.contains(it) } -> "쇼핑"
            listOf("gs25", "cu", "세븐일레븐", "이마트", "홈플러스", "롯데마트", "코스트코", "편의점", "마트", "관리비", "전기", "가스", "수도")
                .any { text.contains(it) } -> "생활/마트"
            listOf("병원", "약국", "의원", "치과", "한의원", "내과", "피부과", "안과", "클리닉")
                .any { text.contains(it) } -> "의료/건강"
            listOf("넷플릭스", "유튜브", "멜론", "스포티파이", "쿠팡와우", "통신", "skt", "kt", "lgu", "구독", "apple", "google")
                .any { text.contains(it) } -> "구독/통신"
            listOf("데이트", "커플", "꽃집", "플라워", "포토부스", "인생네컷")
                .any { text.contains(it) } -> "데이트"
            listOf("cgv", "메가박스", "롯데시네마", "영화", "노래방", "헬스", "필라테스", "여행", "호텔", "야놀자", "여기어때")
                .any { text.contains(it) } -> "문화/여가"
            else -> "기타"
        }
    }
}
