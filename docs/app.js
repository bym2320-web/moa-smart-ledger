/* 똑똑가계부 - Native Android Bridge + Browser Preview Engine */

const CATEGORY_META = {
  "식비": { icon: "🍽️", color: "#FB7185" },
  "카페/간식": { icon: "☕", color: "#F5D08A" },
  "데이트": { icon: "💕", color: "#F43F5E" },
  "교통": { icon: "🚇", color: "#60A5FA" },
  "쇼핑": { icon: "🛍️", color: "#C084FC" },
  "생활/마트": { icon: "🛒", color: "#34D399" },
  "의료/건강": { icon: "💊", color: "#F472B6" },
  "구독/통신": { icon: "📱", color: "#38BDF8" },
  "문화/여가": { icon: "🎬", color: "#A78BFA" },
  "기타": { icon: "✨", color: "#94A3B8" },
  "급여": { icon: "💼", color: "#34D399" },
  "용돈": { icon: "🎁", color: "#F5D08A" },
  "금융수입": { icon: "📈", color: "#60A5FA" },
  "부수입": { icon: "🪙", color: "#2DD4BF" },
  "기타수입": { icon: "💎", color: "#818CF8" }
};

const FIXED_CATEGORY_META = {
  "적금/저축": { icon: "🏦", color: "#34D399", ledgerCat: "기타" },
  "신용카드 할부": { icon: "💳", color: "#60A5FA", ledgerCat: "쇼핑" },
  "보험비": { icon: "🛡️", color: "#A78BFA", ledgerCat: "의료/건강" },
  "통신비": { icon: "📱", color: "#38BDF8", ledgerCat: "구독/통신" },
  "주거/관리비": { icon: "🏠", color: "#F5D08A", ledgerCat: "생활/마트" },
  "구독/OTT": { icon: "📺", color: "#F472B6", ledgerCat: "구독/통신" },
  "대출/이자": { icon: "📄", color: "#FB7185", ledgerCat: "기타" },
  "기타고정": { icon: "📌", color: "#94A3B8", ledgerCat: "기타" }
};

const FIXED_CATEGORIES = Object.keys(FIXED_CATEGORY_META);
const EXPENSE_CATEGORIES = ["식비", "카페/간식", "데이트", "교통", "쇼핑", "생활/마트", "의료/건강", "구독/통신", "문화/여가", "기타"];
const INCOME_CATEGORIES = ["급여", "용돈", "금융수입", "부수입", "기타수입"];

const APP_UI_VERSION = "v1.0.12";
const REMOTE_VERSION_URL = "https://bym2320-web.github.io/moa-smart-ledger/version.json";
const STORAGE_SEEN_UPDATE_KEY = "moa_ledger_seen_update_version";
const UPDATE_NOTICE = {
  version: APP_UI_VERSION,
  date: "2026-12-23",
  title: "똑똑가계부 v1.0.12 업데이트 안내",
  items: [
    { tag: "목표 저축 통합", text: "별도 목표 지출 입력을 없애고 '월급 − 고정지출 − 목표 저축'으로 이번 달 남은 생활비가 자동 계산되도록 단순화했어요." },
    { tag: "설정 다이어트", text: "복잡했던 설정 화면을 월급·목표 저축·시작일 중심으로 깔끔하게 정리하고, 설정 탭에서 + 버튼이 새로고침을 가리지 않게 고쳤어요." },
    { tag: "자동 업데이트 알림", text: "새 버전이 올라오면 새로고침을 누르지 않아도 상단에 업데이트 푸시 버튼이 자동으로 떠서 원터치로 바로 적용할 수 있어요." }
  ]
};
const isNative = () => typeof window.AndroidBridge !== "undefined" && window.AndroidBridge.isNativeAndroid();

const STORAGE_TX_KEY = "moa_ledger_tx_v1";
const STORAGE_SETTINGS_KEY = "moa_ledger_settings_v1";
const STORAGE_FIXED_KEY = "moa_ledger_fixed_v1";
const STORAGE_FIXED_CHECKS_KEY = "moa_ledger_fixed_checks_v1";
const STORAGE_THEME_KEY = "ddokddok_ledger_theme_v1";
const STORAGE_START_DATE_KEY = "ddokddok_ledger_start_date_v1";

const state = {
  transactions: [],
  settings: {
    monthlyBudget: 1500000,
    monthlySalary: 0,
    savingsGoal: 0,
    autoPopupEnabled: true,
    pushAlertEnabled: true,
    statusBarEnabled: true,
    cycleStartDay: 1,
    ledgerStartDate: ""
  },
  permissions: {
    notification: true,
    notificationListener: true,
    overlay: true,
    sms: true
  },
  autoBackup: {
    enabled: true,
    lastBackupTime: "",
    lastBackupCount: 0,
    location: "내 파일 > 다운로드 > MOA_Ledger > moa_auto_backup.json",
    hasReadableBackup: false,
    readableBackupCount: 0
  },
  currentTab: "home",
  tabHistory: [],
  viewYear: new Date().getFullYear(),
  viewMonth: new Date().getMonth() + 1,
  filterType: "all", // all | expense | income
  selectedDate: formatDate(new Date()),
  analyticsSelectedCat: undefined, // undefined = auto-open top category, null = all collapsed
  analyticsSelectedFixedCat: undefined,
  analyticsSelectedMethod: null,
  search: {
    query: "",
    type: "all", // all | expense | income
    category: "all"
  },
  modal: {
    mode: "manual", // manual | edit | auto_popup
    editId: null,
    type: "expense",
    category: "식비",
    source: "manual",
    cardName: "직접 입력",
    paymentMethod: "체크카드"
  },
  fixedExpenses: [],
  fixedChecks: {},
  fixedFilterCat: "all",
  fixedModal: {
    mode: "add",
    editId: null,
    category: "적금/저축"
  },
  theme: "dark"
};

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayStr() {
  return formatDate(new Date());
}

function won(num) {
  return `${Number(num || 0).toLocaleString("ko-KR")}원`;
}

function formatNumberWithCommas(val) {
  const digits = String(val ?? "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("ko-KR");
}

function formatAmountInput(inputEl) {
  const digits = String(inputEl.value || "").replace(/[^0-9]/g, "");
  if (!digits) {
    inputEl.value = "";
    return;
  }
  inputEl.value = Number(digits).toLocaleString("ko-KR");
}

function shortWon(num) {
  if (num >= 10000) {
    const man = (num / 10000).toFixed(num % 10000 === 0 ? 0 : 1);
    return `${man}만`;
  }
  return num.toLocaleString("ko-KR");
}

function buildDemoTransactions() {
  const now = new Date();
  const dayOffset = (daysAgo, hour, min) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, min);
    return { ts: d.getTime(), dateStr: formatDate(d) };
  };
  const d0a = dayOffset(0, 12, 24);
  const d0b = dayOffset(0, 9, 15);
  const d1a = dayOffset(1, 19, 40);
  const d1b = dayOffset(1, 14, 10);
  const d2a = dayOffset(2, 18, 5);
  const d2b = dayOffset(2, 20, 15);
  const d3a = dayOffset(3, 10, 0);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 22, 19, 30);

  return [
    {
      id: 101,
      type: "expense",
      amount: 11500,
      merchant: "명동칼국수 본점",
      memo: "팀원들과 점심 식사",
      category: "식비",
      paymentMethod: "체크카드",
      cardName: "신한 체크카드",
      source: "auto_push",
      timestamp: d0a.ts,
      dateStr: d0a.dateStr
    },
    {
      id: 102,
      type: "expense",
      amount: 5500,
      merchant: "스타벅스 강남역점",
      memo: "출근길 아이스 아메리카노",
      category: "카페/간식",
      paymentMethod: "체크카드",
      cardName: "카카오뱅크 체크",
      source: "auto_push",
      timestamp: d0b.ts,
      dateStr: d0b.dateStr
    },
    {
      id: 107,
      type: "expense",
      amount: 64000,
      merchant: "성수 파스타 다이닝",
      memo: "주말 저녁 데이트 코스",
      category: "데이트",
      paymentMethod: "신용카드",
      cardName: "현대카드",
      source: "auto_push",
      timestamp: d2b.ts,
      dateStr: d2b.dateStr
    },
    {
      id: 103,
      type: "expense",
      amount: 34800,
      merchant: "쿠팡",
      memo: "생수 및 생활용품 주문",
      category: "생활/마트",
      paymentMethod: "신용카드",
      cardName: "현대카드",
      source: "auto_sms",
      timestamp: d1a.ts,
      dateStr: d1a.dateStr
    },
    {
      id: 104,
      type: "income",
      amount: 150000,
      merchant: "토스뱅크 입금",
      memo: "주말 부업 정산금",
      category: "부수입",
      paymentMethod: "계좌이체",
      cardName: "토스뱅크",
      source: "auto_push",
      timestamp: d1b.ts,
      dateStr: d1b.dateStr
    },
    {
      id: 105,
      type: "expense",
      amount: 48500,
      merchant: "올리브영",
      memo: "스킨케어 및 샴푸 구매",
      category: "쇼핑",
      paymentMethod: "신용카드",
      cardName: "KB국민카드",
      source: "auto_push",
      timestamp: d2a.ts,
      dateStr: d2a.dateStr
    },
    {
      id: 106,
      type: "income",
      amount: 3200000,
      merchant: "급여 입금",
      memo: "이번 달 월급",
      category: "급여",
      paymentMethod: "계좌이체",
      cardName: "신한은행",
      source: "auto_sms",
      timestamp: d3a.ts,
      dateStr: d3a.dateStr
    },
    {
      id: 108,
      type: "expense",
      amount: 28000,
      merchant: "CGV 용산아이파크몰",
      memo: "지난달 영화 데이트 + 팝콘",
      category: "데이트",
      paymentMethod: "체크카드",
      cardName: "신한 체크카드",
      source: "auto_push",
      timestamp: prevMonthDate.getTime(),
      dateStr: formatDate(prevMonthDate)
    }
  ];
}

function buildDemoFixedExpenses() {
  const now = new Date();
  const ym = getMonthKey(now.getFullYear(), now.getMonth() + 1);
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const startYm = getMonthKey(prevMonth.getFullYear(), prevMonth.getMonth() + 1);

  return {
    items: [
      {
        id: 9001,
        name: "청년 적금",
        category: "적금/저축",
        amount: 300000,
        payDay: 10,
        paymentMethod: "자동이체",
        installmentTotal: 24,
        installmentStartYm: startYm,
        memo: "월급날 자동이체"
      },
      {
        id: 9002,
        name: "스마트폰 할부",
        category: "신용카드 할부",
        amount: 95000,
        payDay: 14,
        paymentMethod: "신용카드",
        cardName: "현대카드",
        totalPrice: 1140000,
        installmentTotal: 12,
        installmentStartYm: startYm,
        memo: "12개월 무이자"
      },
      {
        id: 9003,
        name: "실비·종합보험",
        category: "보험비",
        amount: 82000,
        payDay: 20,
        paymentMethod: "자동이체",
        installmentTotal: 0,
        installmentStartYm: "",
        memo: "매월 20일 출금"
      },
      {
        id: 9004,
        name: "휴대폰 통신비",
        category: "통신비",
        amount: 55000,
        payDay: 25,
        paymentMethod: "신용카드",
        installmentTotal: 0,
        installmentStartYm: "",
        memo: "SKT 자동결제"
      }
    ],
    checks: {
      [ym]: {
        "9001": { checked: true, checkedAt: Date.now(), recordedTxId: null },
        "9002": { checked: true, checkedAt: Date.now(), recordedTxId: null }
      }
    }
  };
}

function getMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function getCycleStartDay() {
  const d = Number(state.settings && state.settings.cycleStartDay);
  if (!d || Number.isNaN(d)) return 1;
  return Math.min(31, Math.max(1, Math.floor(d)));
}

function normalizeDateStr(val) {
  const s = String(val || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function getLedgerStartDate() {
  return normalizeDateStr(state.settings && state.settings.ledgerStartDate);
}

function getEffectiveCycleRange(year, month, startDay = getCycleStartDay()) {
  const base = getCycleRange(year, month, startDay);
  const ledgerStart = getLedgerStartDate();
  if (!ledgerStart) {
    return {
      ...base,
      ledgerStart: "",
      effectiveStartStr: base.startStr,
      isBeforeStart: false,
      clippedByStart: false
    };
  }
  if (base.endStr < ledgerStart) {
    return {
      ...base,
      ledgerStart,
      effectiveStartStr: base.startStr,
      isBeforeStart: true,
      clippedByStart: false
    };
  }
  if (base.startStr < ledgerStart && ledgerStart <= base.endStr) {
    const [, sm, sd] = ledgerStart.split("-");
    const [, em, ed] = base.endStr.split("-");
    return {
      ...base,
      ledgerStart,
      effectiveStartStr: ledgerStart,
      isBeforeStart: false,
      clippedByStart: true,
      shortLabel: `${sm}.${sd} ~ ${em}.${ed}`,
      fullLabel: `${ledgerStart.replace(/-/g, ".")} ~ ${base.endStr.replace(/-/g, ".")}`
    };
  }
  return {
    ...base,
    ledgerStart,
    effectiveStartStr: base.startStr,
    isBeforeStart: false,
    clippedByStart: false
  };
}

function getCycleRange(year, month, startDay = getCycleStartDay()) {
  const sDay = Math.min(31, Math.max(1, Number(startDay || 1)));
  const lastOfCur = new Date(year, month, 0).getDate();
  if (sDay === 1) {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month - 1, lastOfCur);
    const startStr = formatDate(startDate);
    const endStr = formatDate(endDate);
    return {
      startDate,
      endDate,
      startStr,
      endStr,
      shortLabel: `${month}.01 ~ ${month}.${String(lastOfCur).padStart(2, "0")}`,
      fullLabel: `${startStr.replace(/-/g, ".")} ~ ${endStr.replace(/-/g, ".")}`
    };
  }

  const startDate = new Date(year, month - 1, Math.min(sDay, lastOfCur));
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const lastOfNext = new Date(nextYear, nextMonth, 0).getDate();
  const nextStart = new Date(nextYear, nextMonth - 1, Math.min(sDay, lastOfNext));
  const endDate = new Date(nextStart.getFullYear(), nextStart.getMonth(), nextStart.getDate() - 1);

  const startStr = formatDate(startDate);
  const endStr = formatDate(endDate);
  const fmtMD = (d) => `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  return {
    startDate,
    endDate,
    startStr,
    endStr,
    shortLabel: `${fmtMD(startDate)} ~ ${fmtMD(endDate)}`,
    fullLabel: `${startStr.replace(/-/g, ".")} ~ ${endStr.replace(/-/g, ".")}`
  };
}

function getActiveCycleForDate(dateObj = new Date(), startDay = getCycleStartDay()) {
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth() + 1;
  const sDay = Math.min(31, Math.max(1, Number(startDay || 1)));
  if (sDay === 1) return { year: y, month: m };
  const lastOfCur = new Date(y, m, 0).getDate();
  const curStart = new Date(y, m - 1, Math.min(sDay, lastOfCur));
  const todayOnly = new Date(y, m - 1, dateObj.getDate());
  if (todayOnly < curStart) {
    return m === 1 ? { year: y - 1, month: 12 } : { year: y, month: m - 1 };
  }
  return { year: y, month: m };
}

function syncViewToActiveCycle() {
  const active = getActiveCycleForDate(new Date(), getCycleStartDay());
  state.viewYear = active.year;
  state.viewMonth = active.month;
}

function normalizeFixedItems(list) {
  return (list || []).map(item => ({
    ...item,
    category: item.category === "할부" ? "신용카드 할부" : (item.category || "기타고정")
  }));
}

function loadFixedData() {
  let loadedFromNative = false;
  if (isNative() && typeof window.AndroidBridge.getFixedDataJson === "function") {
    try {
      const raw = window.AndroidBridge.getFixedDataJson();
      if (raw && raw.trim().length > 2) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.items)) {
          state.fixedExpenses = normalizeFixedItems(parsed.items);
          state.fixedChecks = parsed.checks && typeof parsed.checks === "object" ? parsed.checks : {};
          loadedFromNative = true;
        }
      }
    } catch (e) {
      console.error("Native fixed load error:", e);
    }
  }

  if (!loadedFromNative) {
    try {
      const savedFixed = localStorage.getItem(STORAGE_FIXED_KEY);
      const savedChecks = localStorage.getItem(STORAGE_FIXED_CHECKS_KEY);
      if (savedFixed) {
        state.fixedExpenses = normalizeFixedItems(JSON.parse(savedFixed) || []);
        state.fixedChecks = savedChecks ? (JSON.parse(savedChecks) || {}) : {};
        // 기존 WebView localStorage에 있던 고정지출이 있으면 신규 네이티브 저장소로 자동 이관
        if (isNative() && typeof window.AndroidBridge.saveFixedDataJson === "function" && state.fixedExpenses.length > 0) {
          saveFixedData();
        }
      } else if (!isNative()) {
        const demo = buildDemoFixedExpenses();
        state.fixedExpenses = demo.items;
        state.fixedChecks = demo.checks;
        localStorage.setItem(STORAGE_FIXED_KEY, JSON.stringify(state.fixedExpenses));
        localStorage.setItem(STORAGE_FIXED_CHECKS_KEY, JSON.stringify(state.fixedChecks));
      } else {
        state.fixedExpenses = [];
        state.fixedChecks = {};
      }
    } catch (_) {
      state.fixedExpenses = [];
      state.fixedChecks = {};
    }
  }
}

function saveFixedData() {
  const payload = {
    items: state.fixedExpenses,
    checks: state.fixedChecks
  };
  try {
    localStorage.setItem(STORAGE_FIXED_KEY, JSON.stringify(payload.items));
    localStorage.setItem(STORAGE_FIXED_CHECKS_KEY, JSON.stringify(payload.checks));
  } catch (_) {}

  if (isNative() && typeof window.AndroidBridge.saveFixedDataJson === "function") {
    try {
      window.AndroidBridge.saveFixedDataJson(JSON.stringify(payload));
    } catch (e) {
      console.error("Native fixed save error:", e);
    }
  }
}

function loadData() {
  let savedLocalStartDate = "";
  try {
    savedLocalStartDate = normalizeDateStr(localStorage.getItem(STORAGE_START_DATE_KEY));
  } catch (_) {}

  if (isNative()) {
    try {
      state.transactions = JSON.parse(window.AndroidBridge.getTransactionsJson() || "[]");
      const nativeSettings = JSON.parse(window.AndroidBridge.getSettingsJson() || "{}");
      const nativeStart = normalizeDateStr(nativeSettings.ledgerStartDate);
      const mergedStart = nativeStart || savedLocalStartDate;
      state.settings = { ...state.settings, ...nativeSettings, ledgerStartDate: mergedStart };
      if (nativeStart) {
        try { localStorage.setItem(STORAGE_START_DATE_KEY, nativeStart); } catch (_) {}
      }
      state.permissions = JSON.parse(window.AndroidBridge.getPermissionStatusJson() || "{}");
      if (typeof window.AndroidBridge.getAutoBackupStatusJson === "function") {
        state.autoBackup = { ...state.autoBackup, ...JSON.parse(window.AndroidBridge.getAutoBackupStatusJson() || "{}") };
      }
    } catch (e) {
      console.error("Native bridge load error:", e);
    }
  } else {
    const savedTx = localStorage.getItem(STORAGE_TX_KEY);
    if (savedTx) {
      state.transactions = JSON.parse(savedTx);
    } else {
      state.transactions = buildDemoTransactions();
      localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(state.transactions));
    }
    const savedSettings = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      state.settings = {
        ...state.settings,
        ...parsed,
        ledgerStartDate: normalizeDateStr(parsed.ledgerStartDate) || savedLocalStartDate
      };
    } else if (savedLocalStartDate) {
      state.settings.ledgerStartDate = savedLocalStartDate;
    }
  }
  loadFixedData();
}

function persistLocal() {
  if (!isNative()) {
    localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(state.transactions));
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(state.settings));
  }
}

function addTransactionRecord(tx) {
  if (isNative()) {
    window.AndroidBridge.addTransaction(JSON.stringify(tx));
    loadData();
  } else {
    tx.id = Date.now();
    state.transactions.unshift(tx);
    persistLocal();
  }
  renderAll();
}

function updateTransactionRecord(tx) {
  if (isNative()) {
    window.AndroidBridge.updateTransaction(JSON.stringify(tx));
    loadData();
  } else {
    const idx = state.transactions.findIndex(item => item.id === tx.id);
    if (idx >= 0) state.transactions[idx] = tx;
    persistLocal();
  }
  renderAll();
}

function deleteTransactionRecord(id) {
  if (isNative()) {
    window.AndroidBridge.deleteTransaction(Number(id));
    loadData();
  } else {
    state.transactions = state.transactions.filter(item => item.id !== id);
    persistLocal();
  }
  renderAll();
}

function saveSettingsPatch(patch) {
  const normalizedPatch = { ...patch };
  if (Object.prototype.hasOwnProperty.call(normalizedPatch, "ledgerStartDate")) {
    normalizedPatch.ledgerStartDate = normalizeDateStr(normalizedPatch.ledgerStartDate);
    try {
      localStorage.setItem(STORAGE_START_DATE_KEY, normalizedPatch.ledgerStartDate);
    } catch (_) {}
  }
  state.settings = { ...state.settings, ...normalizedPatch };
  if (isNative()) {
    window.AndroidBridge.saveSettings(JSON.stringify(state.settings));
  } else {
    persistLocal();
  }
  renderStatusBar();
  renderSettingsView();
}

function getMonthTransactions(year, month) {
  const range = getEffectiveCycleRange(year, month);
  if (range.isBeforeStart) return [];
  return state.transactions.filter(tx => {
    const d = tx.dateStr || "";
    return d >= range.effectiveStartStr && d <= range.endStr;
  });
}

function getCalendarMonthTransactions(year, month) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return state.transactions.filter(tx => (tx.dateStr || "").startsWith(prefix));
}

function getTodaySummary() {
  const t = todayStr();
  let expense = 0;
  let income = 0;
  let count = 0;
  state.transactions.forEach(tx => {
    if (tx.dateStr === t) {
      if (tx.type === "income") income += Number(tx.amount || 0);
      else expense += Number(tx.amount || 0);
      count++;
    }
  });
  return { expense, income, count };
}

function ensureAutoMonthlySalaryRecord(forceUpdateCurrent = false) {
  const salary = Math.max(0, Number(state.settings.monthlySalary || 0));
  if (salary <= 0) return false;

  const payDay = getCycleStartDay();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const ym = getMonthKey(y, m);
  const lastDay = new Date(y, m, 0).getDate();
  const clampedDay = Math.min(payDay, lastDay);
  const dueDateStr = `${ym}-${String(clampedDay).padStart(2, "0")}`;

  // 아직 이번 달 월급날이 도래하지 않았거나 가계부 시작일 이전이면 기록하지 않음
  const ledgerStart = getLedgerStartDate();
  if (dueDateStr > todayStr()) return false;
  if (ledgerStart && dueDateStr < ledgerStart) return false;

  const dueTs = new Date(y, m - 1, clampedDay, 9, 0, 0).getTime();
  const monthIncomes = state.transactions.filter(
    tx => tx.type === "income" && String(tx.dateStr || "").startsWith(ym)
  );
  const existingAuto = monthIncomes.find(tx => tx.source === "auto_salary");

  if (existingAuto) {
    if (forceUpdateCurrent && (Number(existingAuto.amount) !== salary || existingAuto.dateStr !== dueDateStr)) {
      const updated = {
        ...existingAuto,
        amount: salary,
        dateStr: dueDateStr,
        timestamp: dueTs,
        memo: `매월 ${payDay}일 월급 자동 수입`
      };
      if (isNative()) {
        window.AndroidBridge.updateTransaction(JSON.stringify(updated));
        loadData();
      } else {
        const idx = state.transactions.findIndex(t => t.id === existingAuto.id);
        if (idx >= 0) state.transactions[idx] = updated;
        persistLocal();
      }
      return true;
    }
    return false;
  }

  // 이미 사용자가 해당 월에 급여 수입을 기록한 경우 중복 생성하지 않음
  const hasManualSalary = monthIncomes.some(
    tx => tx.category === "급여" || /월급|급여/.test(`${tx.merchant || ""} ${tx.memo || ""}`)
  );
  if (hasManualSalary) return false;

  const newTx = {
    type: "income",
    amount: salary,
    merchant: "월급 (자동 기록)",
    memo: `매월 ${payDay}일 월급 자동 수입`,
    category: "급여",
    paymentMethod: "계좌이체",
    cardName: "월급 자동",
    source: "auto_salary",
    timestamp: dueTs,
    dateStr: dueDateStr
  };

  if (isNative()) {
    window.AndroidBridge.addTransaction(JSON.stringify(newTx));
    loadData();
  } else {
    newTx.id = Date.now() + 77;
    state.transactions.unshift(newTx);
    persistLocal();
  }
  return true;
}

function renderStatusBar() {
  const today = getTodaySummary();
  const dot = document.getElementById("status-live-dot");
  const text = document.getElementById("status-bar-summary");
  const pill = document.getElementById("status-bar-pill");

  if (state.settings.statusBarEnabled) {
    dot.classList.remove("off");
    text.innerHTML = `오늘 지출 <strong class="exp">${won(today.expense)}</strong> · 수입 <strong class="inc">${won(today.income)}</strong>`;
    if (pill) pill.textContent = "LIVE";
  } else {
    dot.classList.add("off");
    text.textContent = "상태창 표시 꺼짐";
    if (pill) pill.textContent = "OFF";
  }
}

function renderHeader() {
  document.getElementById("month-label").textContent = `${state.viewYear}년 ${state.viewMonth}월`;
}

function getMonthlyIncomeSummary(monthTx, year = state.viewYear, month = state.viewMonth) {
  const effRange = getEffectiveCycleRange(year, month);
  if (effRange.isBeforeStart) {
    return {
      recordedInc: 0,
      configuredSalary: Math.max(0, Number(state.settings.monthlySalary || 0)),
      autoSalaryApplied: false,
      effectiveIncome: 0
    };
  }
  let recordedInc = 0;
  let hasRecordedSalary = false;
  monthTx.forEach(tx => {
    if (tx.type === "income") {
      recordedInc += Number(tx.amount || 0);
      const label = `${tx.category || ""} ${tx.merchant || ""} ${tx.memo || ""}`;
      if (tx.category === "급여" || /월급|급여/.test(label)) {
        hasRecordedSalary = true;
      }
    }
  });
  const configuredSalary = Math.max(0, Number(state.settings.monthlySalary || 0));
  const autoSalaryApplied = configuredSalary > 0 && !hasRecordedSalary;
  const effectiveIncome = recordedInc + (autoSalaryApplied ? configuredSalary : 0);
  return { recordedInc, configuredSalary, autoSalaryApplied, effectiveIncome };
}

function renderHomeView() {
  const monthTx = getMonthTransactions(state.viewYear, state.viewMonth);
  let totalExp = 0;
  monthTx.forEach(tx => {
    if (tx.type !== "income") totalExp += Number(tx.amount);
  });
  const incInfo = getMonthlyIncomeSummary(monthTx, state.viewYear, state.viewMonth);
  const totalInc = incInfo.effectiveIncome;

  // 고정지출 및 전체 지출(일반+고정) 요약 반영
  const fixedSummary = getFixedSummaryForMonth(state.viewYear, state.viewMonth);
  const allExp = totalExp + fixedSummary.totalAmount;

  // 이번 달 남은 돈 (총 수입 - 전체 지출) -> 하단 요약 영역에 표시
  const net = totalInc - allExp;
  const netSign = net >= 0 ? "+" : "-";
  const netEl = document.getElementById("hero-net-balance");
  if (netEl) {
    netEl.textContent = `${netSign}${won(Math.abs(net))}`;
    netEl.classList.toggle("neg", net < 0);
  }
  document.getElementById("hero-month-exp").textContent = won(totalExp);
  document.getElementById("hero-month-inc").textContent = won(totalInc);

  const balLabelEl = document.getElementById("hero-balance-label");
  if (balLabelEl) {
    balLabelEl.textContent = "이번 달 총 남은 돈 (수입 − 전체 지출)";
  }

  const salBadgeEl = document.getElementById("hero-salary-badge");
  if (salBadgeEl) {
    salBadgeEl.style.display = incInfo.autoSalaryApplied ? "inline-block" : "none";
  }

  const savingsGoal = Math.max(0, Number(state.settings.savingsGoal || 0));
  const livingLimit = totalInc - fixedSummary.totalAmount - savingsGoal;
  const remain = livingLimit - totalExp;

  const salSubEl = document.getElementById("hero-salary-sub");
  if (salSubEl) {
    if (totalInc > 0) {
      salSubEl.style.display = "block";
      salSubEl.innerHTML = savingsGoal > 0
        ? `수입 ${won(totalInc)} − 고정 ${won(fixedSummary.totalAmount)} − 저축 ${won(savingsGoal)} = 한도 <strong>${won(livingLimit)}</strong>`
        : `수입 ${won(totalInc)} − 고정지출 ${won(fixedSummary.totalAmount)} = 생활 가능액 <strong>${won(livingLimit)}</strong>`;
    } else {
      salSubEl.style.display = "none";
      salSubEl.textContent = "";
    }
  }

  // 기준일(월급날) & 시작일 배지 업데이트
  const startDay = getCycleStartDay();
  const cycleRange = getEffectiveCycleRange(state.viewYear, state.viewMonth, startDay);
  const cyclePill = document.getElementById("hero-cycle-pill");
  if (cyclePill) {
    if (cycleRange.isBeforeStart) {
      cyclePill.textContent = `📌 시작일(${cycleRange.ledgerStart.slice(5).replace("-", ".")}) 이전`;
    } else if (startDay === 1 && !cycleRange.clippedByStart) {
      cyclePill.textContent = incInfo.configuredSalary > 0 ? "💰 월급 설정됨 · 변경" : "📅 1일 기준 · 월급 설정";
    } else {
      cyclePill.textContent = `💰 ${cycleRange.shortLabel} · 변경`;
    }
  }

  const fixedTotalEl = document.getElementById("hero-fixed-total");
  const fixedProgEl = document.getElementById("hero-fixed-progress");
  const allExpEl = document.getElementById("hero-all-expense");
  if (fixedTotalEl) fixedTotalEl.textContent = won(fixedSummary.totalAmount);
  if (fixedProgEl) {
    fixedProgEl.textContent = fixedSummary.totalCount > 0
      ? `${fixedSummary.paidCount}/${fixedSummary.totalCount} 완료`
      : "항목 추가";
  }
  if (allExpEl) allExpEl.textContent = won(allExp);

  // 상단 메인: 목표 저축 기준 이번 달 남은 생활비 & 사용률 바
  const mainLabelEl = document.getElementById("hero-main-label");
  if (mainLabelEl) {
    mainLabelEl.textContent = savingsGoal > 0
      ? "이번 달 남은 생활비 (목표 저축 제외)"
      : "이번 달 남은 생활비";
  }

  const budgetRemainLg = document.getElementById("hero-budget-remain-lg");
  if (budgetRemainLg) {
    if (totalInc <= 0 && allExp === 0 && savingsGoal === 0) {
      budgetRemainLg.textContent = "0원";
      budgetRemainLg.classList.remove("over");
    } else {
      budgetRemainLg.textContent = remain >= 0 ? won(remain) : `-${won(Math.abs(remain))} 초과`;
      budgetRemainLg.classList.toggle("over", remain < 0);
    }
  }

  let pct = 0;
  const summaryLeftEl = document.getElementById("budget-summary-left");
  if (livingLimit > 0) {
    pct = Math.min(100, Math.max(0, Math.round((totalExp / livingLimit) * 100)));
    if (summaryLeftEl) {
      summaryLeftEl.innerHTML = `생활비 한도 ${won(livingLimit)} 중 <strong>${pct}%</strong> 사용`;
    }
  } else if (totalInc <= 0) {
    pct = 0;
    if (summaryLeftEl) {
      summaryLeftEl.innerHTML = `설정에서 <strong>월급·목표 저축</strong>을 입력하면 자동 계산돼요`;
    }
  } else {
    pct = totalExp > 0 ? 100 : 0;
    if (summaryLeftEl) {
      summaryLeftEl.innerHTML = `생활비 한도 부족 · 일반 지출 <strong>${won(totalExp)}</strong> 사용`;
    }
  }

  const rightBtn = document.getElementById("budget-summary-right");
  if (rightBtn) rightBtn.textContent = "목표 설정 ›";

  const fill = document.getElementById("budget-progress-fill");
  if (fill) {
    fill.style.width = `${pct}%`;
    fill.classList.remove("warn", "over");
    if (remain < 0 || pct >= 100) fill.classList.add("over");
    else if (pct >= 75) fill.classList.add("warn");
  }

  const savingsRow = document.getElementById("hero-savings-row");
  if (savingsRow) {
    if (savingsGoal > 0) {
      savingsRow.style.display = "flex";
      savingsRow.classList.toggle("warn", remain < 0);
      savingsRow.innerHTML = remain >= 0
        ? `<span>🎯 목표 저축 ${won(savingsGoal)}</span><strong>유지 중 (여유 +${won(remain)})</strong>`
        : `<span>🎯 목표 저축 ${won(savingsGoal)}</span><strong>${won(Math.abs(remain))} 부족</strong>`;
    } else {
      savingsRow.style.display = "none";
      savingsRow.innerHTML = "";
    }
  }

  // Filter & group by date
  const filtered = monthTx.filter(tx => state.filterType === "all" || tx.type === state.filterType);
  const listEl = document.getElementById("tx-list-container");

  // 가계부 시작일 이전이라 숨겨진 내역 안내 배너
  let startNoticeHtml = "";
  const ledgerStart = getLedgerStartDate();
  if (ledgerStart) {
    const startDot = ledgerStart.replace(/-/g, ".");
    if (cycleRange.isBeforeStart) {
      startNoticeHtml = `
        <div class="start-date-banner">
          <span>📌 가계부 시작일(<strong>${startDot}</strong>) 이전 기간이라 집계에서 제외되었어요.</span>
          <button type="button" class="start-banner-btn" onclick="openPaydayModal()">변경</button>
        </div>`;
    } else if (cycleRange.clippedByStart) {
      const hiddenCount = state.transactions.filter(tx => {
        const d = tx.dateStr || "";
        return d >= cycleRange.startStr && d < ledgerStart;
      }).length;
      startNoticeHtml = `
        <div class="start-date-banner">
          <span>📌 <strong>${startDot}</strong>부터 집계 중${hiddenCount > 0 ? ` (이전 ${hiddenCount}건 자동 제외)` : ""}</span>
          <button type="button" class="start-banner-btn" onclick="openPaydayModal()">변경</button>
        </div>`;
    }
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `${startNoticeHtml}
      <div class="empty-state">
        <div style="font-size:28px;margin-bottom:8px;">💳</div>
        ${cycleRange.isBeforeStart
          ? `이 기간은 설정한 가계부 시작일(<strong>${escapeHtml(ledgerStart)}</strong>) 이전이에요.<br>달력이나 통합검색에서 과거 기록은 언제든 볼 수 있어요.`
          : `아직 기록된 내역이 없어요.<br>카드를 사용하면 자동으로 팝업이 뜨며, 우측 하단 <strong>+</strong> 버튼으로 직접 추가할 수도 있어요!`}
      </div>`;
    return;
  }

  const grouped = {};
  filtered.forEach(tx => {
    const key = tx.dateStr || todayStr();
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(tx);
  });

  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));
  const today = todayStr();

  listEl.innerHTML = startNoticeHtml + sortedDates.map(dateKey => {
    const items = grouped[dateKey].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    let dayExp = 0;
    let dayInc = 0;
    items.forEach(t => {
      if (t.type === "income") dayInc += Number(t.amount);
      else dayExp += Number(t.amount);
    });

    const dayLabel = dateKey === today ? `${dateKey} (오늘)` : dateKey;
    const sumParts = [];
    if (dayExp > 0) sumParts.push(`-${won(dayExp)}`);
    if (dayInc > 0) sumParts.push(`+${won(dayInc)}`);

    return `
      <div class="day-group">
        <div class="day-header">
          <span>${dayLabel}</span>
          <span>${sumParts.join(" · ")}</span>
        </div>
        <div class="day-card">
          ${items.map(renderTxRow).join("")}
        </div>
      </div>`;
  }).join("");
}

function renderTxRow(tx, options = {}) {
  const meta = CATEGORY_META[tx.category] || { icon: "✨", color: "#94A3B8" };
  const isInc = tx.type === "income";
  const sign = isInc ? "+" : "-";
  const isAuto = tx.source === "auto_push" || tx.source === "auto_sms";
  const isAutoSalary = tx.source === "auto_salary";
  const timeStr = tx.timestamp
    ? new Date(tx.timestamp).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
    : "";
  const dateBadge = options.showDate && tx.dateStr
    ? `<span class="tx-date-tag">${escapeHtml(tx.dateStr)}</span>`
    : "";

  return `
    <div class="tx-item" onclick="openEditModal(${tx.id})">
      <div class="tx-cat-icon">${meta.icon}</div>
      <div class="tx-body">
        <div class="tx-top">
          <span class="tx-merchant">${escapeHtml(tx.merchant || tx.category)}</span>
          ${dateBadge}
          ${isAuto ? `<span class="tx-auto-tag">자동감지</span>` : ""}
          ${isAutoSalary ? `<span class="tx-auto-tag">월급자동</span>` : ""}
        </div>
        ${tx.memo ? `<div class="tx-memo">📝 ${escapeHtml(tx.memo)}</div>` : ""}
        <div class="tx-meta">${escapeHtml(tx.category)} · ${escapeHtml(tx.paymentMethod || "카드")}${tx.cardName ? ` (${escapeHtml(tx.cardName)})` : ""} · ${timeStr}</div>
      </div>
      <div class="tx-amount ${isInc ? "inc" : "exp"}">${sign}${won(tx.amount)}</div>
    </div>`;
}

function renderCalendarView() {
  const year = state.viewYear;
  const month = state.viewMonth;
  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthTx = getCalendarMonthTransactions(year, month);
  const startDay = getCycleStartDay();
  const ledgerStart = getLedgerStartDate();
  const effRange = getEffectiveCycleRange(year, month, startDay);
  const paydayInThisMonth = startDay > 1 ? Math.min(startDay, daysInMonth) : 0;
  const hasScopeHighlight = startDay > 1 || !!ledgerStart;

  // 달력 상단 월급 기간 / 시작일 안내 배너
  const bannerEl = document.getElementById("calendar-cycle-banner");
  if (bannerEl) {
    if (hasScopeHighlight) {
      const nextMonthNum = month === 12 ? 1 : month + 1;
      const prevEndDay = Math.max(1, startDay - 1);
      const nextLinkHtml = startDay > 1 && !effRange.isBeforeStart
        ? `<button type="button" class="cal-banner-link" onclick="changeMonth(1)">${nextMonthNum}월 1~${prevEndDay}일 ›</button>`
        : "";
      const titleText = effRange.isBeforeStart
        ? `📌 시작일(${ledgerStart.replace(/-/g, ".")}) 이전 달`
        : (startDay > 1
          ? `💰 ${month}월 월급 기간: ${effRange.shortLabel}`
          : `📌 ${ledgerStart.replace(/-/g, ".")}부터 집계 중`);
      bannerEl.style.display = "flex";
      bannerEl.innerHTML = `
        <div class="cal-banner-left">
          <div class="cal-banner-title">${titleText}</div>
          <div class="cal-banner-legend">
            <span class="cal-legend-chip active">이번 집계 기간</span>
            <span class="cal-legend-chip muted">${ledgerStart ? "다른 기간 · 시작일 이전" : "이전 월급 기간"}</span>
          </div>
        </div>
        ${nextLinkHtml}`;
    } else {
      bannerEl.style.display = "none";
      bannerEl.innerHTML = "";
    }
  }

  const byDay = {};
  monthTx.forEach(tx => {
    const d = tx.dateStr;
    if (!byDay[d]) byDay[d] = { exp: 0, inc: 0, items: [] };
    if (tx.type === "income") byDay[d].inc += Number(tx.amount);
    else byDay[d].exp += Number(tx.amount);
    byDay[d].items.push(tx);
  });

  const today = todayStr();
  let cells = "";
  for (let i = 0; i < firstDay; i++) {
    cells += `<div></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const info = byDay[dateKey];
    const classes = ["cal-cell"];
    if (hasScopeHighlight) {
      const isBeforeStart = !!(ledgerStart && dateKey < ledgerStart);
      const isInCycle = !effRange.isBeforeStart && dateKey >= effRange.effectiveStartStr && dateKey <= effRange.endStr;
      if (isInCycle) {
        classes.push("in-cycle");
      } else {
        classes.push("out-cycle");
        if (isBeforeStart) classes.push("before-start");
      }
    }
    if (dateKey === today) classes.push("today");
    if (dateKey === state.selectedDate) classes.push("selected");
    const isStartMark = ledgerStart && dateKey === ledgerStart;

    cells += `
      <div class="${classes.join(" ")}" onclick="selectCalendarDate('${dateKey}')">
        <div class="cal-day-num">${d}</div>
        ${isStartMark ? `<div class="cal-start-dot">시작일</div>` : (d === paydayInThisMonth ? `<div class="cal-payday-dot">월급일</div>` : "")}
        ${info && info.exp > 0 ? `<div class="cal-sum exp">-${shortWon(info.exp)}</div>` : ""}
        ${info && info.inc > 0 ? `<div class="cal-sum inc">+${shortWon(info.inc)}</div>` : ""}
      </div>`;
  }

  document.getElementById("calendar-grid").innerHTML = cells;

  const selectedItems = (byDay[state.selectedDate] && byDay[state.selectedDate].items) || [];
  let selectedScopeNote = "";
  if (ledgerStart && state.selectedDate < ledgerStart) {
    selectedScopeNote = " · 시작일 이전(집계 제외)";
  } else if (startDay > 1 && state.selectedDate) {
    const selInCur = !effRange.isBeforeStart && state.selectedDate >= effRange.effectiveStartStr && state.selectedDate <= effRange.endStr;
    if (!selInCur && state.selectedDate.startsWith(`${year}-${String(month).padStart(2, "0")}`)) {
      selectedScopeNote = " · 이전 월급 기간";
    }
  }
  document.getElementById("calendar-selected-title").textContent = `${state.selectedDate} 내역 (${selectedItems.length}건)${selectedScopeNote}`;
  document.getElementById("calendar-selected-list").innerHTML = selectedItems.length
    ? `<div class="day-card">${selectedItems.map(renderTxRow).join("")}</div>`
    : `<div class="empty-state">선택한 날짜에 기록된 내역이 없습니다.</div>`;
}

function renderSearchView() {
  const query = (state.search.query || "").trim();
  const qLower = query.toLowerCase();
  const clearBtn = document.getElementById("global-search-clear");
  if (clearBtn) clearBtn.style.display = query ? "grid" : "none";

  // Type filter pills
  document.querySelectorAll(".search-type-pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.searchType === state.search.type);
  });

  // Category filter chips
  const catPool = state.search.type === "income"
    ? INCOME_CATEGORIES
    : (state.search.type === "expense" ? EXPENSE_CATEGORIES : [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]);
  const usedCats = new Set(state.transactions.map(tx => tx.category));
  const orderedCats = [...new Set([...catPool, ...Array.from(usedCats)])];
  const catChipsEl = document.getElementById("search-cat-chips");
  if (catChipsEl) {
    catChipsEl.innerHTML = [
      `<button type="button" class="cat-chip ${state.search.category === "all" ? "selected" : ""}" onclick="setSearchCategoryFilter('all')">전체 카테고리</button>`,
      ...orderedCats.map(cat => {
        const icon = (CATEGORY_META[cat] && CATEGORY_META[cat].icon) || "✨";
        const sel = state.search.category === cat ? "selected" : "";
        return `<button type="button" class="cat-chip ${sel}" onclick="setSearchCategoryFilter('${escapeJs(cat)}')">${icon} ${escapeHtml(cat)}</button>`;
      })
    ].join("");
  }

  // Filter across ALL transactions (all months)
  const matched = state.transactions
    .filter(tx => {
      if (state.search.type !== "all" && tx.type !== state.search.type) return false;
      if (state.search.category !== "all" && tx.category !== state.search.category) return false;
      if (!qLower) return true;
      const haystack = [
        tx.merchant,
        tx.memo,
        tx.category,
        tx.paymentMethod,
        tx.cardName,
        tx.dateStr,
        String(tx.amount || ""),
        won(tx.amount)
      ].join(" ").toLowerCase();
      return haystack.includes(qLower);
    })
    .sort((a, b) => {
      const dateCmp = String(b.dateStr || "").localeCompare(String(a.dateStr || ""));
      if (dateCmp !== 0) return dateCmp;
      return (b.timestamp || 0) - (a.timestamp || 0);
    });

  let sumExp = 0;
  let sumInc = 0;
  matched.forEach(tx => {
    if (tx.type === "income") sumInc += Number(tx.amount || 0);
    else sumExp += Number(tx.amount || 0);
  });

  const countEl = document.getElementById("search-result-count");
  const filterLabelEl = document.getElementById("search-active-filter-label");
  const expEl = document.getElementById("search-total-exp");
  const incEl = document.getElementById("search-total-inc");
  const listEl = document.getElementById("search-result-list");

  if (countEl) countEl.textContent = `검색 결과 ${matched.length}건`;
  if (expEl) expEl.textContent = won(sumExp);
  if (incEl) incEl.textContent = won(sumInc);

  if (filterLabelEl) {
    const parts = [];
    if (query) parts.push(`"${query}"`);
    if (state.search.category !== "all") parts.push(state.search.category);
    if (state.search.type === "expense") parts.push("지출만");
    else if (state.search.type === "income") parts.push("수입만");
    filterLabelEl.textContent = parts.length ? parts.join(" · ") : "전체 기간 내역";
  }

  if (!listEl) return;
  if (matched.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div style="font-size:26px;margin-bottom:8px;">🔎</div>
        조건에 맞는 거래 내역이 없어요.<br>
        다른 키워드나 카테고리로 다시 검색해 보세요.
      </div>`;
    return;
  }

  listEl.innerHTML = `<div class="day-card">${matched.map(tx => renderTxRow(tx, { showDate: true })).join("")}</div>`;
}

/* =========================================================
   고정지출 전용 관리 (적금·할부·보험비·통신비 등)
   ========================================================= */
function getInstallmentInfo(item, year, month) {
  const total = Number(item.installmentTotal || 0);
  if (!total || !item.installmentStartYm) {
    return { active: true, state: "recurring", label: "" };
  }
  const parts = String(item.installmentStartYm).split("-").map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) {
    return { active: true, state: "recurring", label: "" };
  }
  const diff = (year - parts[0]) * 12 + (month - parts[1]) + 1;
  if (diff < 1) {
    return { active: false, state: "upcoming", label: `${item.installmentStartYm} 시작` };
  }
  if (diff > total) {
    return { active: false, state: "ended", label: `${total}회 만기 완료` };
  }
  return { active: true, state: "ongoing", current: diff, total, label: `${diff}/${total}회차` };
}

function getFixedCheckRecord(ym, itemId) {
  const monthMap = state.fixedChecks && state.fixedChecks[ym];
  if (!monthMap) return { checked: false, recordedTxId: null };
  return monthMap[String(itemId)] || { checked: false, recordedTxId: null };
}

function getFixedOccurrenceDateInCycle(payDay, year, month, startDay = getCycleStartDay()) {
  const pDay = Math.min(31, Math.max(1, Number(payDay || 1)));
  const sDay = Math.min(31, Math.max(1, Number(startDay || 1)));
  let targetYear = year;
  let targetMonth = month;
  if (sDay > 1 && pDay < sDay) {
    targetYear = month === 12 ? year + 1 : year;
    targetMonth = month === 12 ? 1 : month + 1;
  }
  const daysInTarget = new Date(targetYear, targetMonth, 0).getDate();
  return new Date(targetYear, targetMonth - 1, Math.min(pDay, daysInTarget));
}

function getFixedSummaryForMonth(year, month) {
  const ym = getMonthKey(year, month);
  const startDay = getCycleStartDay();
  const effRange = getEffectiveCycleRange(year, month, startDay);
  const ledgerStart = effRange.ledgerStart;
  const sorted = [...(state.fixedExpenses || [])].sort((a, b) => {
    const da = getFixedOccurrenceDateInCycle(a.payDay, year, month, startDay).getTime();
    const db = getFixedOccurrenceDateInCycle(b.payDay, year, month, startDay).getTime();
    return da - db;
  });
  let totalAmount = 0;
  let paidAmount = 0;
  let totalCount = 0;
  let paidCount = 0;

  const enriched = sorted.map(item => {
    const inst = getInstallmentInfo(item, year, month);
    const checkRec = getFixedCheckRecord(ym, item.id);
    const occDate = getFixedOccurrenceDateInCycle(item.payDay, year, month, startDay);
    const occDateStr = formatDate(occDate);
    const beforeStart = !!(ledgerStart && (effRange.isBeforeStart || occDateStr < ledgerStart));
    const effectiveInst = beforeStart
      ? { ...inst, active: false, state: "before_start", label: "시작일 이전 제외" }
      : inst;
    const amount = Number(item.amount || 0);
    if (effectiveInst.active) {
      totalCount++;
      totalAmount += amount;
      if (checkRec.checked) {
        paidCount++;
        paidAmount += amount;
      }
    }
    return { item, inst: effectiveInst, checkRec, occDate, beforeStart };
  });

  return {
    ym,
    items: enriched,
    totalAmount,
    paidAmount,
    remainAmount: Math.max(0, totalAmount - paidAmount),
    totalCount,
    paidCount,
    remainCount: Math.max(0, totalCount - paidCount)
  };
}

function getFixedDdayMeta(occDate, payDay, year, month, isChecked) {
  if (isChecked) return { text: "납부 완료", cls: "done" };
  const now = new Date();
  const todayOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const range = getCycleRange(year, month);
  const isCurrentCycle = todayOnly >= range.startDate && todayOnly <= range.endDate;
  if (!isCurrentCycle) {
    return { text: `${occDate.getMonth() + 1}/${occDate.getDate()} 예정`, cls: "" };
  }

  const diffDays = Math.round((occDate.getTime() - todayOnly.getTime()) / 86400000);
  if (diffDays === 0) return { text: "오늘 출금일", cls: "overdue" };
  if (diffDays > 0) return { text: `D-${diffDays}`, cls: "" };
  return { text: `${Math.abs(diffDays)}일 지남`, cls: "overdue" };
}

function renderFixedView() {
  const summary = getFixedSummaryForMonth(state.viewYear, state.viewMonth);
  const pct = summary.totalCount > 0 ? Math.round((summary.paidCount / summary.totalCount) * 100) : 0;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText("fixed-month-total", won(summary.totalAmount));
  setText("fixed-paid-count", `${summary.paidCount}건`);
  setText("fixed-paid-amount", won(summary.paidAmount));
  setText("fixed-remain-count", `${summary.remainCount}건`);
  setText("fixed-remain-amount", won(summary.remainAmount));

  const cycleTagEl = document.getElementById("fixed-cycle-tag");
  if (cycleTagEl) {
    const startDay = getCycleStartDay();
    const effRange = getEffectiveCycleRange(state.viewYear, state.viewMonth, startDay);
    if (effRange.isBeforeStart) {
      cycleTagEl.textContent = `시작일(${effRange.ledgerStart.slice(5).replace("-", ".")}) 이전`;
      cycleTagEl.style.display = "inline-block";
    } else if (startDay > 1 || effRange.clippedByStart) {
      cycleTagEl.textContent = effRange.shortLabel;
      cycleTagEl.style.display = "inline-block";
    } else {
      cycleTagEl.textContent = "";
      cycleTagEl.style.display = "none";
    }
  }

  const progLeft = document.getElementById("fixed-progress-left");
  if (progLeft) progLeft.innerHTML = `납부 진행률 <strong>${pct}%</strong>`;
  setText("fixed-progress-right", `${summary.paidCount} / ${summary.totalCount}건 완료`);

  const fill = document.getElementById("fixed-progress-fill");
  if (fill) fill.style.width = `${pct}%`;

  // 카테고리 필터 칩
  const chipsEl = document.getElementById("fixed-cat-chips");
  if (chipsEl) {
    chipsEl.innerHTML = [
      `<button type="button" class="cat-chip ${state.fixedFilterCat === "all" ? "selected" : ""}" onclick="setFixedFilterCat('all')">전체</button>`,
      ...FIXED_CATEGORIES.map(cat => {
        const icon = FIXED_CATEGORY_META[cat].icon;
        const sel = state.fixedFilterCat === cat ? "selected" : "";
        return `<button type="button" class="cat-chip ${sel}" onclick="setFixedFilterCat('${escapeJs(cat)}')">${icon} ${escapeHtml(cat)}</button>`;
      })
    ].join("");
  }

  const filtered = summary.items.filter(({ item }) => {
    return state.fixedFilterCat === "all" || item.category === state.fixedFilterCat;
  });

  setText("fixed-list-count-badge", `총 ${filtered.length}건 · 결제일 순`);

  const listEl = document.getElementById("fixed-list-container");
  if (!listEl) return;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div style="font-size:28px;margin-bottom:8px;">📌</div>
        ${state.fixedExpenses.length === 0
          ? "아직 등록된 고정지출이 없어요.<br>상단의 <strong>+ 고정지출 추가</strong> 버튼으로 적금·할부·보험비·통신비를 등록해 보세요!"
          : "선택한 유형에 해당하는 고정지출이 없어요."}
      </div>`;
    return;
  }

  listEl.innerHTML = filtered.map(({ item, inst, checkRec, occDate }) => {
    const meta = FIXED_CATEGORY_META[item.category] || FIXED_CATEGORY_META["기타고정"];
    const isChecked = !!checkRec.checked;
    const isRecorded = !!checkRec.recordedTxId;
    const dday = inst.active
      ? getFixedDdayMeta(occDate, item.payDay, state.viewYear, state.viewMonth, isChecked)
      : { text: inst.label, cls: "" };
    const remainCount = inst.active && inst.total > 0
      ? Math.max(0, inst.total - inst.current + (isChecked ? 0 : 1))
      : 0;
    const remainTotalAmt = remainCount * Number(item.amount || 0);
    const cardLabel = item.cardName ? ` (${escapeHtml(item.cardName)})` : "";

    return `
      <div class="fixed-item-card ${isChecked ? "checked" : ""} ${!inst.active ? "ended" : ""}">
        <div class="fixed-item-main">
          <button type="button"
            class="fixed-check-btn ${isChecked ? "checked" : ""}"
            onclick="toggleFixedCheck(${item.id})"
            aria-label="${escapeHtml(item.name)} 납부 완료 체크"
            ${!inst.active ? "disabled style='opacity:0.4;cursor:not-allowed;'" : ""}>
            ✓
          </button>
          <div class="fixed-item-info" onclick="openFixedModal(${item.id})">
            <div class="fixed-item-title-row">
              <span class="fixed-item-name">${meta.icon} ${escapeHtml(item.name)}</span>
              <span class="fixed-type-badge">${escapeHtml(item.category)}</span>
              ${inst.label && inst.active ? `<span class="fixed-inst-badge">${escapeHtml(inst.label)}</span>` : ""}
            </div>
            <div class="fixed-item-meta">
              <span>매월 ${Number(item.payDay || 1)}일</span>
              <span>· ${escapeHtml(item.paymentMethod || "자동이체")}${cardLabel}</span>
              <span class="fixed-dday-tag ${dday.cls}">${escapeHtml(dday.text)}</span>
            </div>
            ${inst.active && inst.total > 0 ? `<div class="fixed-inst-remain">${remainCount > 0 ? `남은 ${remainCount}회 · 약 ${won(remainTotalAmt)}` : "이번 회차로 만기 완료 🎉"}</div>` : ""}
            ${item.memo ? `<div class="fixed-item-memo">📝 ${escapeHtml(item.memo)}</div>` : ""}
          </div>
          <div class="fixed-item-right">
            <div class="fixed-item-amount">${won(item.amount)}</div>
            ${inst.active ? `
              <button type="button" class="fixed-inline-action ${isRecorded ? "recorded" : ""}" onclick="event.stopPropagation(); recordFixedToLedger(${item.id})">
                ${isRecorded ? "기록됨 ✓" : "+ 가계부 기록"}
              </button>` : ""}
          </div>
        </div>
      </div>`;
  }).join("");
}

function setFixedFilterCat(cat) {
  state.fixedFilterCat = cat;
  renderFixedView();
}

function toggleFixedCheck(itemId) {
  const item = state.fixedExpenses.find(f => f.id === itemId);
  if (!item) return;
  const ym = getMonthKey(state.viewYear, state.viewMonth);
  if (!state.fixedChecks[ym]) state.fixedChecks[ym] = {};
  const prev = state.fixedChecks[ym][String(itemId)] || { checked: false, recordedTxId: null };
  const nextChecked = !prev.checked;
  state.fixedChecks[ym][String(itemId)] = {
    ...prev,
    checked: nextChecked,
    checkedAt: nextChecked ? Date.now() : null
  };
  saveFixedData();
  renderAll();
  showToast(nextChecked ? `'${item.name}' 납부 완료 체크했어요 ✅` : `'${item.name}' 체크를 해제했어요`);
}

function recordFixedToLedger(itemId) {
  const item = state.fixedExpenses.find(f => f.id === itemId);
  if (!item) return;
  const ym = getMonthKey(state.viewYear, state.viewMonth);
  const rec = getFixedCheckRecord(ym, itemId);
  if (rec.recordedTxId) {
    showToast("이번 달 일반 가계부에 이미 기록된 고정지출이에요");
    return;
  }

  const occDate = getFixedOccurrenceDateInCycle(item.payDay, state.viewYear, state.viewMonth);
  const dateStr = formatDate(occDate);
  const ts = new Date(occDate.getFullYear(), occDate.getMonth(), occDate.getDate(), 9, 0, 0).getTime();
  const meta = FIXED_CATEGORY_META[item.category] || FIXED_CATEGORY_META["기타고정"];
  const method = item.paymentMethod === "자동이체" ? "계좌이체" : (item.paymentMethod || "계좌이체");

  addTransactionRecord({
    type: "expense",
    amount: Number(item.amount),
    merchant: item.name,
    memo: `[고정지출 · ${item.category}]${item.memo ? ` ${item.memo}` : ""}`,
    category: meta.ledgerCat || "기타",
    paymentMethod: method,
    cardName: item.cardName || item.paymentMethod || "고정지출",
    source: "manual",
    timestamp: ts,
    dateStr
  });

  if (!state.fixedChecks[ym]) state.fixedChecks[ym] = {};
  state.fixedChecks[ym][String(itemId)] = {
    checked: true,
    checkedAt: Date.now(),
    recordedTxId: Date.now()
  };
  saveFixedData();
  renderAll();
  showToast(`'${item.name}'을 일반 가계부에도 기록하고 완료 처리했어요 ✨`);
}

function populateDaySelect(selectId, suffix = "") {
  const sel = document.getElementById(selectId);
  if (!sel || sel.options.length > 0) return;
  let html = "";
  for (let d = 1; d <= 31; d++) {
    const extra = d === 1 && suffix ? ` ${suffix}` : "";
    html += `<option value="${d}">매월 ${d}일${extra}</option>`;
  }
  sel.innerHTML = html;
}

function populateFixedPayDayOptions() {
  populateDaySelect("fixed-payday");
  populateDaySelect("modal-inst-payday");
  populateDaySelect("settings-cycle-day", "(달력 기준)");
  populateDaySelect("payday-modal-select", "(달력 기준)");
}

function renderFixedModalCats() {
  const el = document.getElementById("fixed-cat-grid");
  if (!el) return;
  el.innerHTML = FIXED_CATEGORIES.map(cat => {
    const icon = FIXED_CATEGORY_META[cat].icon;
    const sel = state.fixedModal.category === cat ? "selected" : "";
    return `<button type="button" class="cat-chip ${sel}" onclick="selectFixedModalCat('${escapeJs(cat)}')">${icon} ${escapeHtml(cat)}</button>`;
  }).join("");

  const helper = document.getElementById("fixed-card-inst-helper");
  if (helper) {
    helper.style.display = state.fixedModal.category === "신용카드 할부" ? "block" : "none";
  }
}

function selectFixedModalCat(cat) {
  state.fixedModal.category = cat;
  if (cat === "신용카드 할부") {
    const paySel = document.getElementById("fixed-payment");
    if (paySel) paySel.value = "신용카드";
  }
  renderFixedModalCats();
}

function setFixedInstMonths(months) {
  const el = document.getElementById("fixed-inst-total");
  if (el) el.value = String(months);
  recalcFixedMonthlyFromTotal();
}

function recalcFixedMonthlyFromTotal() {
  const totalEl = document.getElementById("fixed-total-price");
  const monthsEl = document.getElementById("fixed-inst-total");
  const amtEl = document.getElementById("fixed-amount");
  if (!totalEl || !monthsEl || !amtEl) return;
  const total = parseInt(String(totalEl.value || "").replace(/[^0-9]/g, ""), 10) || 0;
  const months = parseInt(String(monthsEl.value || ""), 10) || 0;
  if (total > 0 && months >= 2) {
    const monthly = Math.round(total / months);
    amtEl.value = formatNumberWithCommas(monthly);
  }
}

function openFixedModal(editId = null) {
  populateFixedPayDayOptions();
  const isEdit = editId != null;
  const item = isEdit ? state.fixedExpenses.find(f => f.id === editId) : null;

  state.fixedModal = {
    mode: item ? "edit" : "add",
    editId: item ? item.id : null,
    category: item ? (item.category === "할부" ? "신용카드 할부" : (item.category || "기타고정")) : "적금/저축"
  };

  document.getElementById("fixed-modal-badge").textContent = item ? "✏️ 고정지출 수정" : "📌 고정지출 등록";
  document.getElementById("fixed-modal-title").textContent = item ? "고정지출 정보 수정" : "고정적으로 나가는 지출 추가";
  document.getElementById("fixed-name").value = item ? item.name : "";
  document.getElementById("fixed-amount").value = item ? formatNumberWithCommas(item.amount) : "";
  document.getElementById("fixed-payday").value = String(item ? (item.payDay || 10) : getCycleStartDay());
  document.getElementById("fixed-payment").value = item ? (item.paymentMethod || "자동이체") : "자동이체";
  document.getElementById("fixed-card-name").value = item ? (item.cardName || "") : "";
  document.getElementById("fixed-total-price").value = item && item.totalPrice ? formatNumberWithCommas(item.totalPrice) : "";
  document.getElementById("fixed-inst-total").value = item && item.installmentTotal ? String(item.installmentTotal) : "";
  document.getElementById("fixed-inst-start").value = item && item.installmentStartYm ? item.installmentStartYm : getMonthKey(state.viewYear, state.viewMonth);
  document.getElementById("fixed-memo").value = item ? (item.memo || "") : "";
  document.getElementById("fixed-delete-btn").style.display = item ? "block" : "none";

  renderFixedModalCats();
  document.getElementById("fixed-modal").classList.add("open");
  setTimeout(() => document.getElementById("fixed-name").focus(), 100);
}

function closeFixedModal() {
  const modal = document.getElementById("fixed-modal");
  if (modal) modal.classList.remove("open");
}

function submitFixedModal() {
  const name = (document.getElementById("fixed-name").value || "").trim();
  const rawAmt = String(document.getElementById("fixed-amount").value || "").replace(/[^0-9]/g, "");
  const amount = parseInt(rawAmt, 10);
  const payDay = Math.min(31, Math.max(1, parseInt(document.getElementById("fixed-payday").value, 10) || 1));
  const paymentMethod = document.getElementById("fixed-payment").value || "자동이체";
  const cardName = (document.getElementById("fixed-card-name").value || "").trim();
  const totalPrice = parseInt(String(document.getElementById("fixed-total-price").value || "").replace(/[^0-9]/g, ""), 10) || 0;
  const instTotal = Math.max(0, parseInt(document.getElementById("fixed-inst-total").value, 10) || 0);
  const instStartYm = instTotal > 0 ? ((document.getElementById("fixed-inst-start").value || "").trim() || getMonthKey(state.viewYear, state.viewMonth)) : "";
  const memo = (document.getElementById("fixed-memo").value || "").trim();

  if (!name) {
    showToast("고정지출 항목 이름을 입력해 주세요");
    return;
  }
  if (!amount || amount <= 0) {
    showToast("매월 납부 금액을 정확히 입력해 주세요");
    return;
  }

  if (state.fixedModal.mode === "edit" && state.fixedModal.editId != null) {
    const idx = state.fixedExpenses.findIndex(f => f.id === state.fixedModal.editId);
    if (idx >= 0) {
      state.fixedExpenses[idx] = {
        ...state.fixedExpenses[idx],
        name,
        category: state.fixedModal.category,
        amount,
        payDay,
        paymentMethod,
        cardName,
        totalPrice,
        installmentTotal: instTotal,
        installmentStartYm: instStartYm,
        memo
      };
    }
    showToast("고정지출을 수정했어요 ✨");
  } else {
    state.fixedExpenses.push({
      id: Date.now(),
      name,
      category: state.fixedModal.category,
      amount,
      payDay,
      paymentMethod,
      cardName,
      totalPrice,
      installmentTotal: instTotal,
      installmentStartYm: instStartYm,
      memo
    });
    showToast(`'${name}' 고정지출을 등록했어요 📌`);
  }

  saveFixedData();
  closeFixedModal();
  renderAll();
}

function deleteCurrentFixed() {
  if (state.fixedModal.editId == null) return;
  const targetId = state.fixedModal.editId;
  state.fixedExpenses = state.fixedExpenses.filter(f => f.id !== targetId);
  Object.keys(state.fixedChecks || {}).forEach(ym => {
    if (state.fixedChecks[ym] && state.fixedChecks[ym][String(targetId)]) {
      delete state.fixedChecks[ym][String(targetId)];
    }
  });
  saveFixedData();
  closeFixedModal();
  renderAll();
  showToast("고정지출 항목을 삭제했어요");
}

function renderAnalyticsView() {
  const monthTx = getMonthTransactions(state.viewYear, state.viewMonth);
  const expTx = monthTx
    .filter(tx => tx.type !== "income")
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const totalExp = expTx.reduce((acc, tx) => acc + Number(tx.amount), 0);

  // 전체 지출 (일반 지출 + 고정지출) 비교 카드 업데이트
  const fixedSummary = getFixedSummaryForMonth(state.viewYear, state.viewMonth);
  const fixedExp = fixedSummary.totalAmount;
  const combinedExp = totalExp + fixedExp;
  const varPct = combinedExp > 0 ? Math.round((totalExp / combinedExp) * 100) : 0;
  const fixedPct = combinedExp > 0 ? 100 - varPct : 0;

  const combEl = document.getElementById("analytics-combined-total");
  const varEl = document.getElementById("analytics-var-exp");
  const fixEl = document.getElementById("analytics-fixed-exp");
  const barVar = document.getElementById("analytics-split-var");
  const barFix = document.getElementById("analytics-split-fixed");
  const barLeg = document.getElementById("analytics-split-legend");
  if (combEl) combEl.textContent = won(combinedExp);
  if (varEl) varEl.textContent = won(totalExp);
  if (fixEl) fixEl.textContent = won(fixedExp);
  if (barVar) barVar.style.width = `${combinedExp > 0 ? varPct : 0}%`;
  if (barFix) barFix.style.width = `${combinedExp > 0 ? fixedPct : 0}%`;
  if (barLeg) {
    barLeg.innerHTML = `<span>일반 지출 ${varPct}%</span><span>고정지출 ${fixedPct}%</span>`;
  }

  // 고정지출 카테고리별 총금액 & 펼쳐보기
  const fixedByCat = {};
  const fixedByCatItems = {};
  fixedSummary.items.forEach(entry => {
    if (!entry.inst.active) return;
    const cat = entry.item.category || "기타고정";
    fixedByCat[cat] = (fixedByCat[cat] || 0) + Number(entry.item.amount || 0);
    if (!fixedByCatItems[cat]) fixedByCatItems[cat] = [];
    fixedByCatItems[cat].push(entry);
  });
  const sortedFixedCats = Object.entries(fixedByCat).sort((a, b) => b[1] - a[1]);
  if (state.analyticsSelectedFixedCat === undefined && sortedFixedCats.length > 0) {
    state.analyticsSelectedFixedCat = sortedFixedCats[0][0];
  } else if (state.analyticsSelectedFixedCat && !fixedByCat[state.analyticsSelectedFixedCat]) {
    state.analyticsSelectedFixedCat = sortedFixedCats.length > 0 ? sortedFixedCats[0][0] : null;
  }

  const fixedCatTotalEl = document.getElementById("analytics-fixed-cat-total");
  if (fixedCatTotalEl) {
    fixedCatTotalEl.textContent = sortedFixedCats.length ? `총 ${won(fixedExp)}` : "등록 없음";
  }

  const fixedBreakdownEl = document.getElementById("analytics-fixed-cat-breakdown");
  if (fixedBreakdownEl) {
    fixedBreakdownEl.innerHTML = sortedFixedCats.length
      ? sortedFixedCats.map(([cat, val]) => {
          const entries = fixedByCatItems[cat] || [];
          const pct = fixedExp > 0 ? Math.round((val / fixedExp) * 100) : 0;
          const meta = FIXED_CATEGORY_META[cat] || FIXED_CATEGORY_META["기타고정"];
          const expanded = state.analyticsSelectedFixedCat === cat;
          return `
            <div class="breakdown-group ${expanded ? "expanded" : ""}">
              <button type="button" class="breakdown-trigger" onclick="toggleAnalyticsFixedCategory('${escapeJs(cat)}')">
                <div class="breakdown-head">
                  <div class="breakdown-name">
                    <span>${meta.icon}</span>
                    <span>${escapeHtml(cat)}</span>
                    <span class="breakdown-count">${entries.length}건</span>
                  </div>
                  <div class="breakdown-amount-wrap">
                    <span>${won(val)} (${pct}%)</span>
                    <span class="breakdown-chevron">▾</span>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;background:${meta.color};"></div>
                </div>
              </button>
              ${expanded ? `
                <div class="breakdown-items">
                  ${entries.map(({ item, inst, checkRec }) => `
                    <div class="fixed-breakdown-row" onclick="openFixedModal(${item.id})">
                      <div class="fixed-breakdown-left">
                        <div class="fixed-breakdown-title">${escapeHtml(item.name)} ${checkRec.checked ? "✅" : ""}</div>
                        <div class="fixed-breakdown-sub">매월 ${Number(item.payDay || 1)}일 · ${escapeHtml(item.cardName || item.paymentMethod || "자동이체")}${inst.label ? ` · ${escapeHtml(inst.label)}` : ""}</div>
                      </div>
                      <div class="fixed-breakdown-amt">${won(item.amount)}</div>
                    </div>`).join("")}
                </div>` : ""}
            </div>`;
        }).join("")
      : `<div class="empty-state" style="padding:20px 14px;">등록된 고정지출이 없어요. 하단 <strong>고정지출</strong> 탭에서 추가해 보세요.</div>`;
  }

  const byCat = {};
  const byCatItems = {};
  expTx.forEach(tx => {
    const cat = tx.category || "기타";
    byCat[cat] = (byCat[cat] || 0) + Number(tx.amount);
    if (!byCatItems[cat]) byCatItems[cat] = [];
    byCatItems[cat].push(tx);
  });
  const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  if (state.analyticsSelectedCat === undefined && sortedCats.length > 0) {
    state.analyticsSelectedCat = sortedCats[0][0];
  } else if (state.analyticsSelectedCat && !byCat[state.analyticsSelectedCat]) {
    state.analyticsSelectedCat = sortedCats.length > 0 ? sortedCats[0][0] : null;
  }

  document.getElementById("donut-total-val").textContent = won(totalExp);

  // Build SVG Donut
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = sortedCats.map(([cat, val]) => {
    const ratio = totalExp > 0 ? val / totalExp : 0;
    const dash = ratio * circumference;
    const color = (CATEGORY_META[cat] && CATEGORY_META[cat].color) || "#34D399";
    const seg = `<circle cx="73" cy="73" r="${radius}" fill="transparent" stroke="${color}" stroke-width="15"
      stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" stroke-linecap="butt" />`;
    offset += dash;
    return seg;
  }).join("");

  document.getElementById("donut-svg").innerHTML = `
    <circle cx="73" cy="73" r="${radius}" fill="transparent" stroke="rgba(148,163,184,0.22)" stroke-width="15" />
    <g transform="rotate(-90 73 73)">${segments}</g>`;

  document.getElementById("analytics-cat-legend").innerHTML = sortedCats.length
    ? sortedCats.slice(0, 5).map(([cat, val]) => {
        const pct = totalExp > 0 ? Math.round((val / totalExp) * 100) : 0;
        const color = (CATEGORY_META[cat] && CATEGORY_META[cat].color) || "#34D399";
        const isActive = state.analyticsSelectedCat === cat;
        return `
          <div class="legend-item clickable ${isActive ? "active" : ""}" onclick="toggleAnalyticsCategory('${escapeJs(cat)}', true)">
            <div class="legend-left">
              <span class="legend-dot" style="background:${color}"></span>
              <span>${escapeHtml(cat)}</span>
            </div>
            <strong>${pct}% · ${shortWon(val)}</strong>
          </div>`;
      }).join("")
    : `<div style="color:var(--text-muted);font-size:12.5px;">이번 달 지출 데이터가 아직 없어요.</div>`;

  // Category detailed breakdown (expandable list)
  const catBadge = document.getElementById("analytics-cat-count-badge");
  if (catBadge) {
    catBadge.textContent = sortedCats.length ? `총 ${sortedCats.length}개 카테고리` : "내역 없음";
  }

  const catBreakdownEl = document.getElementById("analytics-cat-breakdown");
  if (catBreakdownEl) {
    catBreakdownEl.innerHTML = sortedCats.length
      ? sortedCats.map(([cat, val]) => {
          const items = byCatItems[cat] || [];
          const pct = totalExp > 0 ? Math.round((val / totalExp) * 100) : 0;
          const meta = CATEGORY_META[cat] || { icon: "✨", color: "#34D399" };
          const expanded = state.analyticsSelectedCat === cat;
          return `
            <div class="breakdown-group ${expanded ? "expanded" : ""}">
              <button type="button" class="breakdown-trigger" onclick="toggleAnalyticsCategory('${escapeJs(cat)}')">
                <div class="breakdown-head">
                  <div class="breakdown-name">
                    <span>${meta.icon}</span>
                    <span>${escapeHtml(cat)}</span>
                    <span class="breakdown-count">${items.length}건</span>
                  </div>
                  <div class="breakdown-amount-wrap">
                    <span>${won(val)} (${pct}%)</span>
                    <span class="breakdown-chevron">▾</span>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;background:${meta.color};"></div>
                </div>
              </button>
              ${expanded ? `<div class="breakdown-items">${items.map(tx => renderTxRow(tx, { showDate: true })).join("")}</div>` : ""}
            </div>`;
        }).join("")
      : `<div class="empty-state" style="padding:24px 16px;">이번 달 카테고리별 지출 내역이 아직 없어요.</div>`;
  }

  // Payment method breakdown (also clickable to view items!)
  const byMethod = { "체크카드": 0, "신용카드": 0, "계좌이체": 0, "현금": 0 };
  const byMethodItems = { "체크카드": [], "신용카드": [], "계좌이체": [], "현금": [] };
  expTx.forEach(tx => {
    const m = tx.paymentMethod || "체크카드";
    byMethod[m] = (byMethod[m] || 0) + Number(tx.amount);
    if (!byMethodItems[m]) byMethodItems[m] = [];
    byMethodItems[m].push(tx);
  });

  document.getElementById("payment-method-bars").innerHTML = Object.entries(byMethod)
    .map(([method, val]) => {
      const items = byMethodItems[method] || [];
      const pct = totalExp > 0 ? Math.round((val / totalExp) * 100) : 0;
      const expanded = state.analyticsSelectedMethod === method && items.length > 0;
      return `
        <div class="breakdown-group ${expanded ? "expanded" : ""}">
          <button type="button" class="breakdown-trigger" onclick="toggleAnalyticsMethod('${escapeJs(method)}')">
            <div class="breakdown-head">
              <div class="breakdown-name">
                <span>${escapeHtml(method)}</span>
                <span class="breakdown-count">${items.length}건</span>
              </div>
              <div class="breakdown-amount-wrap">
                <span>${won(val)} (${pct}%)</span>
                ${items.length > 0 ? `<span class="breakdown-chevron">▾</span>` : ""}
              </div>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
          </button>
          ${expanded ? `<div class="breakdown-items">${items.map(tx => renderTxRow(tx, { showDate: true })).join("")}</div>` : ""}
        </div>`;
    }).join("");

  // Last 7 days spending chart
  const days = [];
  const now = new Date();
  let maxDay = 1;
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = formatDate(d);
    const sum = state.transactions
      .filter(tx => tx.dateStr === key && tx.type !== "income")
      .reduce((acc, tx) => acc + Number(tx.amount), 0);
    if (sum > maxDay) maxDay = sum;
    days.push({ label: `${d.getDate()}일`, sum });
  }

  document.getElementById("weekly-bar-chart").innerHTML = days.map(d => {
    const h = Math.max(6, Math.round((d.sum / maxDay) * 84));
    return `
      <div class="bar-col">
        <div class="bar-val">${d.sum > 0 ? shortWon(d.sum) : ""}</div>
        <div class="bar-pill" style="height:${h}px"></div>
        <div class="bar-label">${d.label}</div>
      </div>`;
  }).join("");
}

function renderSettingsView() {
  const autoPopupEl = document.getElementById("toggle-auto-popup");
  const pushAlertEl = document.getElementById("toggle-push-alert");
  const statusBarEl = document.getElementById("toggle-status-bar");
  if (autoPopupEl) autoPopupEl.checked = !!state.settings.autoPopupEnabled;
  if (pushAlertEl) pushAlertEl.checked = !!state.settings.pushAlertEnabled;
  if (statusBarEl) statusBarEl.checked = !!state.settings.statusBarEnabled;

  const salaryVal = Math.max(0, Number(state.settings.monthlySalary || 0));
  const savingsVal = Math.max(0, Number(state.settings.savingsGoal || 0));
  const salInput = document.getElementById("input-monthly-salary");
  if (salInput) salInput.value = salaryVal > 0 ? formatNumberWithCommas(salaryVal) : "";
  const savInput = document.getElementById("input-savings-goal");
  if (savInput) savInput.value = savingsVal > 0 ? formatNumberWithCommas(savingsVal) : "";

  // 월급날(기준 시작일) & 가계부 시작일 & 목표 저축 자동 계산 UI 동기화
  populateFixedPayDayOptions();
  const startDay = getCycleStartDay();
  const ledgerStart = getLedgerStartDate();
  const fixedSummary = getFixedSummaryForMonth(state.viewYear, state.viewMonth);
  const cycleSel = document.getElementById("settings-cycle-day");
  if (cycleSel) cycleSel.value = String(startDay);
  const startDateInput = document.getElementById("settings-start-date");
  if (startDateInput) startDateInput.value = ledgerStart;
  const cycleBadge = document.getElementById("settings-cycle-badge");
  if (cycleBadge) cycleBadge.textContent = startDay === 1 ? "매월 1일" : `매월 ${startDay}일`;
  const cyclePrev = document.getElementById("settings-cycle-preview");
  if (cyclePrev) {
    const range = getEffectiveCycleRange(state.viewYear, state.viewMonth, startDay);
    cyclePrev.textContent = ledgerStart
      ? (range.isBeforeStart
        ? `시작일(${ledgerStart.replace(/-/g, ".")}) 이전 기간 (집계 제외)`
        : `적용 기간: ${range.fullLabel} · ${ledgerStart.replace(/-/g, ".")}부터`)
      : `적용 기간: ${range.fullLabel}`;
  }

  const goalSummary = document.getElementById("settings-goal-summary");
  if (goalSummary) {
    if (salaryVal > 0) {
      const livingLimit = salaryVal - fixedSummary.totalAmount - savingsVal;
      goalSummary.innerHTML = `
        <div class="salary-calc-row"><span>이번 달 고정지출</span><span style="color:var(--gold);">- ${won(fixedSummary.totalAmount)}</span></div>
        ${savingsVal > 0 ? `<div class="salary-calc-row"><span>목표 저축</span><span style="color:var(--blue);">- ${won(savingsVal)}</span></div>` : ""}
        <div class="salary-calc-row highlight"><span>쓸 수 있는 생활비 한도</span><strong style="color:${livingLimit >= 0 ? "var(--mint)" : "var(--coral)"};">${won(livingLimit)}</strong></div>`;
    } else {
      goalSummary.innerHTML = `월급과 목표 저축을 입력하고 <strong>저장</strong>하면 이번 달 쓸 수 있는 생활비 한도가 자동으로 계산돼요.`;
    }
  }

  const setBadge = (id, granted, labelOk, labelNeed) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = `perm-badge ${granted ? "ok" : "need"}`;
    el.textContent = granted ? labelOk : labelNeed;
  };

  const verDesc = document.getElementById("ui-version-desc");
  const autoBackupToggle = document.getElementById("toggle-auto-backup");
  const autoBackupDesc = document.getElementById("auto-backup-status-desc");
  if (autoBackupToggle) autoBackupToggle.checked = state.autoBackup.enabled !== false;
  if (autoBackupDesc) {
    if (!isNative()) {
      autoBackupDesc.textContent = "Android 앱에서 거래 시 다운로드/MOA_Ledger에 자동 저장";
    } else if (state.autoBackup.enabled === false) {
      autoBackupDesc.textContent = "자동 백업이 꺼져 있습니다";
    } else if (state.autoBackup.lastBackupTime) {
      autoBackupDesc.textContent = `최근 백업: ${state.autoBackup.lastBackupTime} (${state.autoBackup.lastBackupCount}건) · 다운로드/MOA_Ledger`;
    } else {
      autoBackupDesc.textContent = "거래 저장 시 다운로드/MOA_Ledger/moa_auto_backup.json에 자동 보관";
    }
  }
  const permSummaryEl = document.getElementById("settings-perm-summary");
  const backupBadgeEl = document.getElementById("settings-backup-badge");
  if (backupBadgeEl) {
    backupBadgeEl.textContent = state.autoBackup.enabled === false ? "자동 백업 OFF" : "자동 백업 ON";
    backupBadgeEl.classList.toggle("need", state.autoBackup.enabled === false);
  }

  if (isNative()) {
    setBadge("perm-listener", state.permissions.notificationListener, "허용됨 ✅", "권한 켜기");
    setBadge("perm-overlay", state.permissions.overlay, "허용됨 ✅", "권한 켜기");
    setBadge("perm-notif", state.permissions.notification, "허용됨 ✅", "권한 켜기");
    const grantedCount = [
      state.permissions.notificationListener,
      state.permissions.overlay,
      state.permissions.notification
    ].filter(Boolean).length;
    if (permSummaryEl) {
      permSummaryEl.textContent = grantedCount === 3 ? "권한 3/3 완료" : `권한 ${3 - grantedCount}개 필요`;
      permSummaryEl.className = `accordion-badge ${grantedCount === 3 ? "ok" : "need"}`;
    }
    const autoAcc = document.getElementById("accordion-automation");
    if (autoAcc && grantedCount < 3 && !autoAcc.dataset.userTouched) {
      autoAcc.open = true;
    }
    const remoteOn = window.AndroidBridge.isRemoteAutoUpdateActive && window.AndroidBridge.isRemoteAutoUpdateActive();
    const apkVer = typeof window.AndroidBridge.getApkVersionName === "function"
      ? window.AndroidBridge.getApkVersionName()
      : "";
    document.getElementById("env-mode-badge").textContent = remoteOn ? "자동 업데이트 중" : "오프라인 모드";
    if (verDesc) {
      if (apkVer) {
        verDesc.textContent = `화면 ${APP_UI_VERSION} · 앱 v${apkVer}`;
      } else {
        verDesc.textContent = `화면 ${APP_UI_VERSION} · 구버전 APK (새 APK 설치 시 뒤로가기 적용)`;
      }
    }
  } else {
    setBadge("perm-listener", true, "미리보기", "설정");
    setBadge("perm-overlay", true, "미리보기", "설정");
    setBadge("perm-notif", true, "미리보기", "설정");
    if (permSummaryEl) {
      permSummaryEl.textContent = "웹 미리보기";
      permSummaryEl.className = "accordion-badge ok";
    }
    document.getElementById("env-mode-badge").textContent = "웹 미리보기";
    if (verDesc) verDesc.textContent = `똑똑가계부 ${APP_UI_VERSION}`;
  }
}

function renderAll() {
  renderStatusBar();
  renderHeader();
  renderHomeView();
  renderCalendarView();
  renderFixedView();
  renderSearchView();
  renderAnalyticsView();
  renderSettingsView();
}

/* =========================================================
   다크 모드 / 일반(라이트) 모드 전환
   ========================================================= */
function loadTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    state.theme = saved === "light" ? "light" : "dark";
  } catch (_) {
    state.theme = "dark";
  }
  applyTheme(state.theme);
}

function applyTheme(theme) {
  const isLight = theme === "light";
  state.theme = isLight ? "light" : "dark";
  document.documentElement.classList.toggle("theme-light", isLight);
  document.body.classList.toggle("theme-light", isLight);

  const iconEl = document.getElementById("theme-toggle-icon");
  if (iconEl) iconEl.textContent = isLight ? "🌙" : "☀️";
  const btnEl = document.getElementById("theme-toggle-btn");
  if (btnEl) {
    btnEl.title = isLight ? "다크 모드로 전환" : "일반 모드로 전환";
    btnEl.setAttribute("aria-label", btnEl.title);
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", isLight ? "#F3F6FA" : "#080D1A");

  const darkOpt = document.getElementById("theme-opt-dark");
  const lightOpt = document.getElementById("theme-opt-light");
  if (darkOpt) darkOpt.classList.toggle("active", !isLight);
  if (lightOpt) lightOpt.classList.toggle("active", isLight);

  if (isNative() && typeof window.AndroidBridge.setSystemTheme === "function") {
    try {
      window.AndroidBridge.setSystemTheme(state.theme);
    } catch (_) {}
  }
}

function setTheme(theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(STORAGE_THEME_KEY, state.theme);
  } catch (_) {}
  showToast(state.theme === "light" ? "☀️ 일반(화이트) 모드로 바꿨어요" : "🌙 다크 모드로 바꿨어요");
}

function toggleTheme() {
  setTheme(state.theme === "light" ? "dark" : "light");
}

/* Navigation & Filtering */
function switchTab(tab, skipHistory = false) {
  if (!skipHistory && state.currentTab && state.currentTab !== tab) {
    state.tabHistory.push(state.currentTab);
    if (state.tabHistory.length > 15) state.tabHistory.shift();
  }
  if (tab === "home") {
    state.tabHistory = [];
  }
  state.currentTab = tab;
  document.querySelectorAll(".view-section").forEach(el => el.classList.remove("active"));
  document.getElementById(`view-${tab}`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  updateFabVisibility();
  renderAll();
}

function updateFabVisibility() {
  const fab = document.getElementById("main-fab");
  if (!fab) return;
  fab.style.display = state.currentTab === "settings" ? "none" : "grid";
}

function openSearchTab() {
  switchTab("search");
  setTimeout(() => {
    const input = document.getElementById("global-search-input");
    if (input) input.focus();
  }, 80);
}

function onSearchInputChange(value) {
  state.search.query = value;
  renderSearchView();
}

function clearGlobalSearch() {
  state.search.query = "";
  const input = document.getElementById("global-search-input");
  if (input) {
    input.value = "";
    input.focus();
  }
  renderSearchView();
}

function setSearchTypeFilter(type) {
  state.search.type = type;
  if (type === "income" && state.search.category !== "all" && !INCOME_CATEGORIES.includes(state.search.category)) {
    state.search.category = "all";
  } else if (type === "expense" && state.search.category !== "all" && !EXPENSE_CATEGORIES.includes(state.search.category)) {
    state.search.category = "all";
  }
  renderSearchView();
}

function setSearchCategoryFilter(cat) {
  state.search.category = cat;
  renderSearchView();
}

function toggleAnalyticsCategory(cat, scrollIntoView = false) {
  if (scrollIntoView) {
    state.analyticsSelectedCat = cat;
  } else {
    state.analyticsSelectedCat = state.analyticsSelectedCat === cat ? null : cat;
  }
  renderAnalyticsView();
  if (scrollIntoView) {
    const el = document.getElementById("analytics-cat-breakdown");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function toggleAnalyticsMethod(method) {
  state.analyticsSelectedMethod = state.analyticsSelectedMethod === method ? null : method;
  renderAnalyticsView();
}

function toggleAnalyticsFixedCategory(cat) {
  state.analyticsSelectedFixedCat = state.analyticsSelectedFixedCat === cat ? null : cat;
  renderAnalyticsView();
}

function changeMonth(delta) {
  state.viewMonth += delta;
  if (state.viewMonth > 12) {
    state.viewMonth = 1;
    state.viewYear += 1;
  } else if (state.viewMonth < 1) {
    state.viewMonth = 12;
    state.viewYear -= 1;
  }
  renderAll();
}

function setFilter(type) {
  state.filterType = type;
  document.querySelectorAll(".filter-pill").forEach(el => {
    el.classList.toggle("active", el.dataset.filter === type);
  });
  renderHomeView();
}

function selectCalendarDate(dateKey) {
  state.selectedDate = dateKey;
  renderCalendarView();
}

/* Card Auto-Detect Simulator (Works on BOTH Android APK and Browser!) */
function simulateCardUsage(cardName, paymentMethod, merchant, amount, type = "expense", suggestedCat = "카페/간식") {
  if (isNative()) {
    // 실제 Android 네이티브 푸시 알람 + 실제 오버레이 입력 팝업 실행!
    window.AndroidBridge.triggerTestCardEvent(cardName, paymentMethod, merchant, Number(amount), type);
    return;
  }

  // 웹 브라우저 미리보기: 사운드 + 상단 푸시 알람 배너 + 자동 입력 확인 팝업 동시 실행!
  playChime();

  const eventObj = { cardName, paymentMethod, merchant, amount, type, suggestedCat };
  if (state.settings.pushAlertEnabled) {
    showSimulatedPushBanner(eventObj);
  }
  if (state.settings.autoPopupEnabled) {
    setTimeout(() => openAutoConfirmPopup(eventObj), 320);
  } else {
    showToast("팝업이 꺼져 있어 푸시 알림만 표시했어요");
  }
}

let pendingPushEvent = null;
let pushTimer = null;

function showSimulatedPushBanner(ev) {
  pendingPushEvent = ev;
  const banner = document.getElementById("push-banner");
  const label = ev.type === "income" ? "입금" : "결제";
  document.getElementById("push-banner-title").textContent = `💳 ${ev.cardName} ${label} ${won(ev.amount)}`;
  document.getElementById("push-banner-body").textContent = `${ev.merchant} · 터치하여 어떤 지출인지 입력 후 저장하세요`;
  banner.classList.add("show");

  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => banner.classList.remove("show"), 5500);
}

function onClickPushBanner() {
  document.getElementById("push-banner").classList.remove("show");
  if (pendingPushEvent) {
    openAutoConfirmPopup(pendingPushEvent);
  }
}

function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch (_) {}
}

/* Entry & Auto-Confirm Popup Modal */
function onFabClick() {
  if (state.currentTab === "fixed") {
    openFixedModal();
  } else {
    openManualModal();
  }
}

function openManualModal() {
  populateFixedPayDayOptions();
  state.modal = {
    mode: "manual",
    editId: null,
    type: "expense",
    category: "식비",
    source: "manual",
    cardName: "직접 입력",
    paymentMethod: "체크카드"
  };
  document.getElementById("modal-badge").textContent = "✍️ 직접 가계부 기록";
  document.getElementById("modal-card-sub").textContent = "직접 입력";
  document.getElementById("modal-title").textContent = "새 지출 / 수입 기록하기";
  document.getElementById("modal-date").value = todayStr();
  document.getElementById("modal-amount").value = "";
  document.getElementById("modal-merchant").value = "";
  document.getElementById("modal-memo").value = "";
  document.getElementById("modal-payment").value = "체크카드";
  document.getElementById("modal-delete-btn").style.display = "none";
  resetModalInstallmentUI("", 0);
  syncModalTypeAndCats();
  document.getElementById("entry-modal").classList.add("open");
  setTimeout(() => document.getElementById("modal-amount").focus(), 120);
}

function openAutoConfirmPopup(ev) {
  populateFixedPayDayOptions();
  state.modal = {
    mode: "auto_popup",
    editId: null,
    type: ev.type || "expense",
    category: ev.suggestedCat || (ev.type === "income" ? "기타수입" : "식비"),
    source: "auto_push",
    cardName: ev.cardName || "카드",
    paymentMethod: ev.paymentMethod || "체크카드"
  };
  document.getElementById("modal-badge").textContent = "💳 카드 사용 자동 감지";
  document.getElementById("modal-card-sub").textContent = `${ev.paymentMethod} · ${ev.cardName}`;
  document.getElementById("modal-title").textContent = "어떤 지출인지 입력 후 저장할까요?";
  document.getElementById("modal-date").value = todayStr();
  document.getElementById("modal-amount").value = formatNumberWithCommas(ev.amount);
  document.getElementById("modal-merchant").value = ev.merchant;
  document.getElementById("modal-memo").value = "";
  document.getElementById("modal-payment").value = ev.paymentMethod || "체크카드";
  document.getElementById("modal-delete-btn").style.display = "none";
  resetModalInstallmentUI(ev.cardName || "", Number(ev.installmentMonths || 0));
  syncModalTypeAndCats();
  document.getElementById("entry-modal").classList.add("open");
  setTimeout(() => document.getElementById("modal-memo").focus(), 150);
}

function openEditModal(id) {
  populateFixedPayDayOptions();
  const tx = state.transactions.find(item => item.id === id);
  if (!tx) return;
  state.modal = {
    mode: "edit",
    editId: tx.id,
    type: tx.type,
    category: tx.category,
    source: tx.source,
    cardName: tx.cardName,
    paymentMethod: tx.paymentMethod
  };
  document.getElementById("modal-badge").textContent = "✏️ 내역 수정";
  document.getElementById("modal-card-sub").textContent = tx.dateStr;
  document.getElementById("modal-title").textContent = "기록 수정 또는 삭제";
  document.getElementById("modal-date").value = tx.dateStr || todayStr();
  document.getElementById("modal-amount").value = formatNumberWithCommas(tx.amount);
  document.getElementById("modal-merchant").value = tx.merchant;
  document.getElementById("modal-memo").value = tx.memo || "";
  document.getElementById("modal-payment").value = tx.paymentMethod || "체크카드";
  document.getElementById("modal-delete-btn").style.display = "block";
  resetModalInstallmentUI(tx.cardName || "", 0);
  syncModalTypeAndCats();
  document.getElementById("entry-modal").classList.add("open");
}

function resetModalInstallmentUI(cardName = "", detectedMonths = 0) {
  const chk = document.getElementById("modal-is-installment");
  const monthsEl = document.getElementById("modal-inst-months");
  const payDayEl = document.getElementById("modal-inst-payday");
  const cardEl = document.getElementById("modal-inst-card");
  const modeEl = document.getElementById("modal-inst-mode");
  if (chk) chk.checked = detectedMonths >= 2;
  if (monthsEl) monthsEl.value = String(detectedMonths >= 2 ? detectedMonths : 3);
  if (payDayEl) payDayEl.value = String(new Date().getDate());
  if (cardEl) cardEl.value = cardName && cardName !== "직접 입력" ? cardName : "";
  if (modeEl) modeEl.value = "fixed_only";
  onModalPaymentChange();
}

function onModalPaymentChange() {
  const box = document.getElementById("modal-installment-box");
  if (!box) return;
  const payment = (document.getElementById("modal-payment") || {}).value;
  const show = state.modal.mode !== "edit" && state.modal.type === "expense" && payment === "신용카드";
  box.style.display = show ? "block" : "none";
  if (!show) {
    const chk = document.getElementById("modal-is-installment");
    if (chk) chk.checked = false;
  }
  onModalInstallmentToggle();
}

function onModalInstallmentToggle() {
  const chk = document.getElementById("modal-is-installment");
  const fields = document.getElementById("modal-installment-fields");
  if (fields) fields.style.display = chk && chk.checked ? "block" : "none";
  updateModalInstallmentPreview();
}

function setModalInstMonths(months) {
  const el = document.getElementById("modal-inst-months");
  if (el) el.value = String(months);
  updateModalInstallmentPreview();
}

function updateModalInstallmentPreview() {
  const prevEl = document.getElementById("modal-inst-preview");
  if (!prevEl) return;
  const rawAmount = String((document.getElementById("modal-amount") || {}).value || "").replace(/[^0-9]/g, "");
  const total = parseInt(rawAmount, 10) || 0;
  const months = Math.max(2, parseInt((document.getElementById("modal-inst-months") || {}).value, 10) || 2);
  const monthly = total > 0 ? Math.round(total / months) : 0;
  prevEl.textContent = total > 0
    ? `월 납부 예정액: ${won(monthly)} (${won(total)} ÷ ${months}개월)`
    : `금액을 입력하면 ${months}개월 월 납부액이 자동 계산돼요`;
}

function closeModal() {
  document.getElementById("entry-modal").classList.remove("open");
}

function setModalType(type) {
  state.modal.type = type;
  const list = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  if (!list.includes(state.modal.category)) {
    state.modal.category = list[0];
  }
  syncModalTypeAndCats();
}

function selectModalCategory(cat) {
  state.modal.category = cat;
  syncModalTypeAndCats();
}

function syncModalTypeAndCats() {
  const isExp = state.modal.type === "expense";
  const btnExp = document.getElementById("modal-type-exp");
  const btnInc = document.getElementById("modal-type-inc");
  btnExp.className = `type-btn ${isExp ? "active exp" : ""}`;
  btnInc.className = `type-btn ${!isExp ? "active inc" : ""}`;

  const list = isExp ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  document.getElementById("modal-cat-grid").innerHTML = list.map(cat => {
    const icon = (CATEGORY_META[cat] && CATEGORY_META[cat].icon) || "✨";
    const sel = cat === state.modal.category ? "selected" : "";
    return `<button type="button" class="cat-chip ${sel}" onclick="selectModalCategory('${cat}')">${icon} ${cat}</button>`;
  }).join("");
  onModalPaymentChange();
}

function submitModal() {
  const rawAmount = String(document.getElementById("modal-amount").value || "").replace(/[^0-9]/g, "").trim();
  const amount = parseInt(rawAmount, 10);
  if (!amount || amount <= 0) {
    showToast("금액을 정확히 입력해 주세요");
    return;
  }

  const merchant = document.getElementById("modal-merchant").value.trim() || (state.modal.type === "income" ? "수입 내역" : "지출 내역");
  const memo = document.getElementById("modal-memo").value.trim();
  const paymentMethod = document.getElementById("modal-payment").value;
  const selectedDateStr = (document.getElementById("modal-date").value || "").trim() || todayStr();
  const buildTimestampForDate = (dateStr, fallbackTs) => {
    if (dateStr === todayStr()) return fallbackTs || Date.now();
    const parts = dateStr.split("-").map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0).getTime();
    }
    return fallbackTs || Date.now();
  };

  if (state.modal.mode === "edit" && state.modal.editId != null) {
    const prev = state.transactions.find(t => t.id === state.modal.editId);
    const nextTs = prev && prev.dateStr === selectedDateStr
      ? prev.timestamp
      : buildTimestampForDate(selectedDateStr, prev && prev.timestamp);
    updateTransactionRecord({
      ...prev,
      type: state.modal.type,
      amount,
      merchant,
      memo,
      category: state.modal.category,
      paymentMethod,
      dateStr: selectedDateStr,
      timestamp: nextTs
    });
    showToast("내역이 수정되었어요 ✨");
  } else {
    const now = buildTimestampForDate(selectedDateStr, Date.now());
    const isInstallment = state.modal.type === "expense"
      && paymentMethod === "신용카드"
      && document.getElementById("modal-is-installment")
      && document.getElementById("modal-is-installment").checked;

    if (isInstallment) {
      const months = Math.max(2, parseInt(document.getElementById("modal-inst-months").value, 10) || 3);
      const payDay = Math.min(31, Math.max(1, parseInt(document.getElementById("modal-inst-payday").value, 10) || new Date().getDate()));
      const instCard = (document.getElementById("modal-inst-card").value || "").trim()
        || (state.modal.cardName && state.modal.cardName !== "직접 입력" ? state.modal.cardName : "신용카드");
      const instMode = (document.getElementById("modal-inst-mode").value || "fixed_only");
      const monthlyAmount = Math.round(amount / months);
      const startYm = selectedDateStr.slice(0, 7);
      const fixedId = Date.now() + 1;

      state.fixedExpenses.push({
        id: fixedId,
        name: `${merchant} (${months}개월 할부)`,
        category: "신용카드 할부",
        amount: monthlyAmount,
        payDay,
        paymentMethod: "신용카드",
        cardName: instCard,
        totalPrice: amount,
        installmentTotal: months,
        installmentStartYm: startYm,
        memo: memo || `총 ${won(amount)} · ${months}개월 할부`
      });

      if (instMode === "first_and_fixed" || instMode === "full_and_fixed") {
        const recordAmt = instMode === "first_and_fixed" ? monthlyAmount : amount;
        addTransactionRecord({
          type: "expense",
          amount: recordAmt,
          merchant,
          memo: `${memo ? `${memo} ` : ""}[신용카드 ${months}개월 할부 · 월 ${won(monthlyAmount)}]`,
          category: state.modal.category,
          paymentMethod: "신용카드",
          cardName: instCard,
          source: state.modal.source || "manual",
          timestamp: now,
          dateStr: selectedDateStr
        });
        if (!state.fixedChecks[startYm]) state.fixedChecks[startYm] = {};
        state.fixedChecks[startYm][String(fixedId)] = {
          checked: true,
          checkedAt: Date.now(),
          recordedTxId: now
        };
      }

      saveFixedData();
      renderAll();
      showToast(`💳 '${merchant}' ${months}개월 할부(월 ${won(monthlyAmount)})를 고정지출에 등록했어요 ✨`);
      closeModal();
      return;
    }

    addTransactionRecord({
      type: state.modal.type,
      amount,
      merchant,
      memo,
      category: state.modal.category,
      paymentMethod,
      cardName: state.modal.cardName || paymentMethod,
      source: state.modal.source || "manual",
      timestamp: now,
      dateStr: selectedDateStr
    });
    const dateNotice = selectedDateStr === todayStr()
      ? "가계부 & 상태창에 반영되었어요 ✨"
      : `${selectedDateStr} 날짜로 기록되었어요 ✨`;
    showToast(dateNotice);
  }
  closeModal();
}

function deleteCurrentEdit() {
  if (state.modal.editId != null) {
    deleteTransactionRecord(state.modal.editId);
    closeModal();
    showToast("내역을 삭제했어요");
  }
}

/* Native Android Permission Handlers */
function handlePermissionAction(kind) {
  if (!isNative()) {
    showToast("Android 앱(APK) 설치 후 실제 휴대폰 권한을 연결할 수 있어요");
    return;
  }
  if (kind === "listener") window.AndroidBridge.openNotificationListenerSettings();
  else if (kind === "overlay") window.AndroidBridge.openOverlaySettings();
  else window.AndroidBridge.requestRuntimePermissions();
}

function saveFinanceGoals() {
  const rawSal = String((document.getElementById("input-monthly-salary") || {}).value || "").replace(/[^0-9]/g, "");
  const rawSav = String((document.getElementById("input-savings-goal") || {}).value || "").replace(/[^0-9]/g, "");
  const sal = rawSal ? parseInt(rawSal, 10) : 0;
  const sav = rawSav ? parseInt(rawSav, 10) : 0;
  saveSettingsPatch({ monthlySalary: sal, savingsGoal: sav });
  const autoAdded = ensureAutoMonthlySalaryRecord(true);
  renderAll();
  if (sal > 0 && sav > 0) {
    showToast(autoAdded
      ? `월급 ${won(sal)} 기록 & 목표 저축 ${won(sav)} 저장 완료 💰`
      : `월급 ${won(sal)} · 목표 저축 ${won(sav)} 저장 완료 🎯`);
  } else if (sal > 0) {
    showToast(autoAdded
      ? `월급 ${won(sal)} 저장 & 이번 달 수입에 자동 기록했어요 💰`
      : `월급 ${won(sal)} 저장 완료 💰`);
  } else if (sav > 0) {
    showToast(`목표 저축 ${won(sav)} 저장 완료 🎯`);
  } else {
    showToast("월급·목표 저축 설정을 초기화했어요");
  }
}

function saveBudgetGoal() {
  saveFinanceGoals();
}

function saveMonthlySalary() {
  saveFinanceGoals();
}

function saveSavingsGoal() {
  saveFinanceGoals();
}

function applyRecommendedBudget() {
  saveFinanceGoals();
}

/* =========================================================
   월급날(한 달 기준일) & 가계부 시작일 & 월급 금액 자유 지정
   ========================================================= */
function saveCycleStartDay(dayVal) {
  const day = Math.min(31, Math.max(1, parseInt(dayVal, 10) || 1));
  saveSettingsPatch({ cycleStartDay: day });
  syncViewToActiveCycle();
  ensureAutoMonthlySalaryRecord(true);
  renderAll();
  const range = getEffectiveCycleRange(state.viewYear, state.viewMonth, day);
  showToast(day === 1
    ? "매월 1일(달력 기준)으로 변경했어요"
    : `월급날 기준을 매월 ${day}일 (${range.shortLabel})로 맞췄어요 💰`);
}

function saveLedgerStartDate(dateVal) {
  const normalized = normalizeDateStr(dateVal);
  saveSettingsPatch({ ledgerStartDate: normalized });
  syncViewToActiveCycle();
  ensureAutoMonthlySalaryRecord(false);
  renderAll();
  showToast(normalized
    ? `가계부 시작일을 ${normalized.replace(/-/g, ".")}로 설정했어요 (이전 내역 집계 제외) ✨`
    : "가계부 시작일 제한을 해제했어요 (전체 기간 집계)");
}

function getCurrentActivePaydayStartStr(day = getCycleStartDay()) {
  const active = getActiveCycleForDate(new Date(), day);
  return getCycleRange(active.year, active.month, day).startStr;
}

function setLedgerStartToCurrentPayday() {
  const startStr = getCurrentActivePaydayStartStr(getCycleStartDay());
  saveLedgerStartDate(startStr);
}

function setLedgerStartToToday() {
  saveLedgerStartDate(todayStr());
}

function clearLedgerStartDate() {
  saveLedgerStartDate("");
}

function openPaydayModal() {
  populateFixedPayDayOptions();
  const sel = document.getElementById("payday-modal-select");
  if (sel) sel.value = String(getCycleStartDay());
  const salEl = document.getElementById("payday-modal-salary");
  const curSal = Number(state.settings.monthlySalary || 0);
  if (salEl) salEl.value = curSal > 0 ? formatNumberWithCommas(curSal) : "";
  const startEl = document.getElementById("payday-modal-start-date");
  if (startEl) startEl.value = getLedgerStartDate();
  updatePaydayModalPreview();
  const modal = document.getElementById("payday-modal");
  if (modal) modal.classList.add("open");
}

function closePaydayModal() {
  const modal = document.getElementById("payday-modal");
  if (modal) modal.classList.remove("open");
}

function pickPaydayModalDay(day) {
  const sel = document.getElementById("payday-modal-select");
  if (sel) sel.value = String(day);
  updatePaydayModalPreview();
}

function pickPaydayModalStartMode(mode) {
  const startEl = document.getElementById("payday-modal-start-date");
  if (!startEl) return;
  const sel = document.getElementById("payday-modal-select");
  const day = Math.min(31, Math.max(1, parseInt(sel ? sel.value : getCycleStartDay(), 10) || 1));
  if (mode === "payday") {
    startEl.value = getCurrentActivePaydayStartStr(day);
  } else if (mode === "today") {
    startEl.value = todayStr();
  } else {
    startEl.value = "";
  }
  updatePaydayModalPreview();
}

function updatePaydayModalPreview() {
  const sel = document.getElementById("payday-modal-select");
  const prev = document.getElementById("payday-modal-preview");
  if (!sel || !prev) return;
  const day = Math.min(31, Math.max(1, parseInt(sel.value, 10) || 1));
  const active = getActiveCycleForDate(new Date(), day);
  const range = getCycleRange(active.year, active.month, day);
  const startDate = normalizeDateStr((document.getElementById("payday-modal-start-date") || {}).value);
  const rawSal = String((document.getElementById("payday-modal-salary") || {}).value || "").replace(/[^0-9]/g, "");
  const sal = rawSal ? parseInt(rawSal, 10) : 0;
  const fixedSummary = getFixedSummaryForMonth(active.year, active.month);

  let html = day === 1
    ? `적용 기간: 매월 1일 ~ 말일 (${range.fullLabel})`
    : `적용 기간: 매월 ${day}일 시작 (${range.fullLabel})`;
  if (startDate) {
    html += `<br>📌 집계 시작일: <strong>${startDate.replace(/-/g, ".")}</strong> 이후 내역만 계산`;
  }
  if (sal > 0) {
    html += `<br>월급 ${won(sal)} − 고정지출 ${won(fixedSummary.totalAmount)} = 생활 가능액 ${won(sal - fixedSummary.totalAmount)}`;
  }
  prev.innerHTML = html;
}

function applyPaydayModal() {
  const sel = document.getElementById("payday-modal-select");
  const day = Math.min(31, Math.max(1, parseInt(sel ? sel.value : 1, 10) || 1));
  const rawSal = String((document.getElementById("payday-modal-salary") || {}).value || "").replace(/[^0-9]/g, "");
  const sal = rawSal ? parseInt(rawSal, 10) : 0;
  const startDate = normalizeDateStr((document.getElementById("payday-modal-start-date") || {}).value);
  closePaydayModal();
  saveSettingsPatch({ cycleStartDay: day, monthlySalary: sal, ledgerStartDate: startDate });
  syncViewToActiveCycle();
  const autoAdded = ensureAutoMonthlySalaryRecord(true);
  renderAll();
  const range = getEffectiveCycleRange(state.viewYear, state.viewMonth, day);
  const startSuffix = startDate ? ` · ${startDate.replace(/-/g, ".")}부터 집계` : "";
  showToast(sal > 0
    ? (autoAdded
      ? `매월 ${day}일 · 월급 ${won(sal)} 자동 수입이 기록되었어요${startSuffix} 💰`
      : `매월 ${day}일 · 월급 ${won(sal)} 설정 완료${startSuffix} 💰`)
    : (day === 1
      ? `매월 1일(달력 기준)으로 변경했어요${startSuffix}`
      : `월급날 기준을 매월 ${day}일 (${range.shortLabel})로 맞췄어요${startSuffix} 💰`));
}

function exportJsonBackup() {
  const data = JSON.stringify({
    exportedAt: new Date().toISOString(),
    appName: "똑똑가계부",
    cycleStartDay: getCycleStartDay(),
    ledgerStartDate: getLedgerStartDate(),
    monthlySalary: Number(state.settings.monthlySalary || 0),
    monthlyBudget: Number(state.settings.monthlyBudget || 1500000),
    savingsGoal: Number(state.settings.savingsGoal || 0),
    transactions: state.transactions,
    fixedExpenses: state.fixedExpenses,
    fixedChecks: state.fixedChecks
  }, null, 2);
  const fileName = `ddokddok_ledger_backup_${todayStr()}.json`;
  if (isNative() && typeof window.AndroidBridge.saveBackupFile === "function") {
    window.AndroidBridge.saveBackupFile(fileName, data);
    return;
  }
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  showToast("가계부 백업 파일(JSON)을 저장했어요");
}

function toggleAutoBackup(enabled) {
  state.autoBackup.enabled = !!enabled;
  if (isNative() && typeof window.AndroidBridge.setAutoBackupEnabled === "function") {
    window.AndroidBridge.setAutoBackupEnabled(!!enabled);
    if (typeof window.AndroidBridge.getAutoBackupStatusJson === "function") {
      state.autoBackup = { ...state.autoBackup, ...JSON.parse(window.AndroidBridge.getAutoBackupStatusJson() || "{}") };
    }
  }
  renderSettingsView();
  showToast(enabled ? "휴대폰 자동 백업을 켰어요 🔄" : "휴대폰 자동 백업을 껐어요");
}

function runAutoBackupNow() {
  if (isNative() && typeof window.AndroidBridge.runAutoBackupNow === "function") {
    if (!state.transactions.length) {
      showToast("백업할 가계부 내역이 아직 없어요");
      return;
    }
    const statusJson = window.AndroidBridge.runAutoBackupNow();
    if (statusJson) {
      state.autoBackup = { ...state.autoBackup, ...JSON.parse(statusJson) };
    }
    renderSettingsView();
    showToast("다운로드/MOA_Ledger 폴더에 자동 백업 완료 ✨");
    return;
  }
  exportJsonBackup();
}

function restoreFromAutoBackup() {
  if (isNative() && typeof window.AndroidBridge.readAutoBackupJson === "function") {
    const jsonText = window.AndroidBridge.readAutoBackupJson();
    if (jsonText && jsonText.trim().length > 2) {
      restoreTransactionsFromJsonText(jsonText);
      return;
    }
    showToast("아직 자동 백업된 내역이 없어요. 거래를 1건 이상 기록하면 자동 저장돼요.");
    return;
  }
  showToast("자동 백업 복원은 Android 앱에서 사용할 수 있어요");
}

function checkAutoRestoreOffer() {
  if (!isNative()) return;
  if (state.transactions.length > 0) return;
  if (!state.autoBackup || !state.autoBackup.hasReadableBackup || !state.autoBackup.readableBackupCount) return;
  const countEl = document.getElementById("auto-restore-count");
  if (countEl) countEl.textContent = `${state.autoBackup.readableBackupCount}건 발견`;
  const modal = document.getElementById("auto-restore-modal");
  if (modal) modal.classList.add("open");
}

function closeAutoRestoreModal() {
  const modal = document.getElementById("auto-restore-modal");
  if (modal) modal.classList.remove("open");
}

function confirmAutoRestore() {
  closeAutoRestoreModal();
  restoreFromAutoBackup();
}

function triggerImportJsonBackup() {
  if (isNative() && typeof window.AndroidBridge.openBackupFilePicker === "function") {
    window.AndroidBridge.openBackupFilePicker();
    return;
  }
  const input = document.getElementById("import-json-input");
  if (input) input.click();
}

function restoreTransactionsFromJsonText(rawText) {
  try {
    const cleaned = String(rawText || "").replace(/^\uFEFF/, "").trim();
    const parsed = JSON.parse(cleaned || "{}");
    const list = Array.isArray(parsed.transactions) ? parsed.transactions : (Array.isArray(parsed) ? parsed : []);
    const fixedList = Array.isArray(parsed.fixedExpenses) ? parsed.fixedExpenses : [];
    const fixedChecksIn = parsed.fixedChecks && typeof parsed.fixedChecks === "object" ? parsed.fixedChecks : null;
    if (!list.length && !fixedList.length) {
      showToast("불러올 거래 내역이 없는 파일이에요");
      return false;
    }

    const existingKeys = new Set(
      state.transactions.map(t => `${t.type}|${Number(t.amount)}|${t.dateStr}|${t.merchant}|${Number(t.timestamp || 0)}`)
    );

    let added = 0;
    let skipped = 0;
    list.forEach(item => {
      if (item && Number(item.amount) > 0) {
        const record = {
          type: item.type === "income" ? "income" : "expense",
          amount: Number(item.amount),
          merchant: item.merchant || "복원 내역",
          memo: item.memo || "",
          category: item.category || "기타",
          paymentMethod: item.paymentMethod || "체크카드",
          cardName: item.cardName || "",
          source: item.source || "manual",
          timestamp: Number(item.timestamp) || Date.now(),
          dateStr: item.dateStr || todayStr()
        };
        const key = `${record.type}|${record.amount}|${record.dateStr}|${record.merchant}|${record.timestamp}`;
        if (existingKeys.has(key)) {
          skipped++;
          return;
        }
        existingKeys.add(key);
        if (isNative()) {
          window.AndroidBridge.addTransaction(JSON.stringify(record));
        } else {
          record.id = Date.now() + added;
          state.transactions.unshift(record);
        }
        added++;
      }
    });

    let fixedAdded = 0;
    if (fixedList.length) {
      const existingFixedKeys = new Set(
        state.fixedExpenses.map(f => `${f.name}|${Number(f.amount)}|${Number(f.payDay)}|${f.category}`)
      );
      fixedList.forEach((f, idx) => {
        if (f && f.name && Number(f.amount) > 0) {
          const fk = `${f.name}|${Number(f.amount)}|${Number(f.payDay || 1)}|${f.category || "기타고정"}`;
          if (existingFixedKeys.has(fk)) return;
          existingFixedKeys.add(fk);
          state.fixedExpenses.push({
            id: Number(f.id) || (Date.now() + 5000 + idx),
            name: f.name,
            category: f.category === "할부" ? "신용카드 할부" : (f.category || "기타고정"),
            amount: Number(f.amount),
            payDay: Number(f.payDay || 1),
            paymentMethod: f.paymentMethod || "자동이체",
            cardName: f.cardName || "",
            totalPrice: Number(f.totalPrice || 0),
            installmentTotal: Number(f.installmentTotal || 0),
            installmentStartYm: f.installmentStartYm || "",
            memo: f.memo || ""
          });
          fixedAdded++;
        }
      });
      if (fixedChecksIn) {
        Object.keys(fixedChecksIn).forEach(ym => {
          state.fixedChecks[ym] = { ...(state.fixedChecks[ym] || {}), ...(fixedChecksIn[ym] || {}) };
        });
      }
      saveFixedData();
    }

    const settingsPatch = {};
    if (parsed && Number(parsed.cycleStartDay) >= 1 && Number(parsed.cycleStartDay) <= 31) {
      settingsPatch.cycleStartDay = Number(parsed.cycleStartDay);
    }
    if (parsed && typeof parsed.ledgerStartDate === "string") {
      settingsPatch.ledgerStartDate = normalizeDateStr(parsed.ledgerStartDate);
    }
    if (parsed && Number(parsed.monthlySalary) >= 0 && parsed.monthlySalary !== undefined) {
      settingsPatch.monthlySalary = Number(parsed.monthlySalary);
    }
    if (parsed && Number(parsed.monthlyBudget) >= 10000) {
      settingsPatch.monthlyBudget = Number(parsed.monthlyBudget);
    }
    if (parsed && Number(parsed.savingsGoal) >= 0 && parsed.savingsGoal !== undefined) {
      settingsPatch.savingsGoal = Number(parsed.savingsGoal);
    }
    if (Object.keys(settingsPatch).length > 0) {
      saveSettingsPatch(settingsPatch);
      syncViewToActiveCycle();
    }

    if (isNative()) {
      loadData();
    } else {
      persistLocal();
    }
    renderAll();

    const fixedSuffix = fixedAdded > 0 ? ` · 고정지출 ${fixedAdded}건` : "";
    if (added > 0 && skipped > 0) {
      showToast(`${added}건 복원 완료 (중복 ${skipped}건 제외${fixedSuffix}) ✨`);
    } else if (added > 0 || fixedAdded > 0) {
      showToast(`총 ${added}건${fixedSuffix} 복원 완료 ✨`);
    } else {
      showToast(`이미 모두 들어있는 내역이에요 (중복 ${skipped}건)`);
    }
    return true;
  } catch (_) {
    showToast("올바른 JSON 백업 파일이 아니에요");
    return false;
  }
}

function importJsonBackup(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    restoreTransactionsFromJsonText(reader.result);
    event.target.value = "";
  };
  reader.readAsText(file);
}

// Android Native -> WebView 백업 파일 불러오기 콜백
window.onNativeBackupJsonLoaded = function (jsonText) {
  restoreTransactionsFromJsonText(jsonText);
};

let lastUpdateCheckAt = 0;
let detectedRemoteVersion = "";
let dismissedRemoteVersion = "";

async function checkForAppUpdate(force = false) {
  const now = Date.now();
  if (!force && now - lastUpdateCheckAt < 30000) return;
  lastUpdateCheckAt = now;
  try {
    const res = await fetch(`${REMOTE_VERSION_URL}?t=${now}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const remoteVer = String((data && data.version) || "").trim();
    if (!remoteVer || remoteVer === APP_UI_VERSION) {
      hideUpdatePushBanner();
      return;
    }
    detectedRemoteVersion = remoteVer;
    if (remoteVer === dismissedRemoteVersion) return;
    showUpdatePushBanner(remoteVer, data.summary || "터치하면 최신 화면이 바로 적용돼요");
  } catch (_) {
    // 오프라인이거나 네트워크 일시 오류 시 조용히 무시
  }
}

function showUpdatePushBanner(version, summary) {
  const banner = document.getElementById("update-available-banner");
  if (!banner) return;
  const titleEl = document.getElementById("update-push-title");
  const descEl = document.getElementById("update-push-desc");
  if (titleEl) titleEl.textContent = `🚀 새 업데이트 (${version}) 준비됨`;
  if (descEl) descEl.textContent = summary;
  banner.style.display = "flex";
}

function hideUpdatePushBanner() {
  const banner = document.getElementById("update-available-banner");
  if (banner) banner.style.display = "none";
}

function dismissUpdatePushBanner() {
  dismissedRemoteVersion = detectedRemoteVersion;
  hideUpdatePushBanner();
}

function applyDetectedUpdate() {
  hideUpdatePushBanner();
  reloadLatestAppUi();
}

function reloadLatestAppUi() {
  if (isNative() && window.AndroidBridge.reloadLatestUi) {
    showToast("최신 화면을 불러오는 중...");
    window.AndroidBridge.reloadLatestUi();
  } else {
    try {
      const url = new URL(location.href);
      url.searchParams.set("v", String(Date.now()));
      location.replace(url.toString());
    } catch (_) {
      location.reload();
    }
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeJs(str) {
  return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/* Update Notice Modal (shown once per version update) */
function openUpdateNoticeModal(force = false) {
  const modal = document.getElementById("update-notice-modal");
  if (!modal) return;
  if (!force) {
    try {
      const seen = localStorage.getItem(STORAGE_SEEN_UPDATE_KEY);
      if (seen === UPDATE_NOTICE.version) return;
    } catch (_) {}
  }

  document.getElementById("update-notice-badge").textContent = `🎉 ${UPDATE_NOTICE.version} 업데이트`;
  document.getElementById("update-notice-date").textContent = UPDATE_NOTICE.date;
  document.getElementById("update-notice-title").textContent = UPDATE_NOTICE.title;
  document.getElementById("update-notice-list").innerHTML = UPDATE_NOTICE.items
    .map(item => `
      <li class="update-notice-item">
        <span class="update-item-tag">${escapeHtml(item.tag)}</span>
        <span>${escapeHtml(item.text)}</span>
      </li>`)
    .join("");
  modal.classList.add("open");
}

function dismissUpdateNotice() {
  const modal = document.getElementById("update-notice-modal");
  if (modal) modal.classList.remove("open");
  try {
    localStorage.setItem(STORAGE_SEEN_UPDATE_KEY, UPDATE_NOTICE.version);
  } catch (_) {}
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

// Android 뒤로가기 버튼 처리: 열려 있는 모달 닫기 -> 이전 탭 -> 홈 탭 -> 홈에서는 종료 신호 반환
window.handleAndroidBackPress = function () {
  const modals = [
    { id: "entry-modal", close: closeModal },
    { id: "fixed-modal", close: closeFixedModal },
    { id: "payday-modal", close: closePaydayModal },
    { id: "update-notice-modal", close: dismissUpdateNotice },
    { id: "auto-restore-modal", close: closeAutoRestoreModal }
  ];
  for (const m of modals) {
    const el = document.getElementById(m.id);
    if (el && el.classList.contains("open")) {
      m.close();
      return "handled";
    }
  }
  if (state.tabHistory && state.tabHistory.length > 0) {
    const prevTab = state.tabHistory.pop();
    if (prevTab && prevTab !== state.currentTab) {
      switchTab(prevTab, true);
      return "handled";
    }
  }
  if (state.currentTab && state.currentTab !== "home") {
    switchTab("home", true);
    return "handled";
  }
  return "exit";
};

// 브라우저 / PWA 환경 뒤로가기 방어
function initWebHistoryBackGuard() {
  if (isNative()) return;
  try {
    history.replaceState({ app: "ddokddok" }, "", location.href);
    history.pushState({ app: "ddokddok", guard: 1 }, "", location.href);
    window.addEventListener("popstate", () => {
      const res = window.handleAndroidBackPress();
      if (res === "handled") {
        history.pushState({ app: "ddokddok", guard: 1 }, "", location.href);
      }
    });
  } catch (_) {}
}

// Android Native -> WebView 실시간 동기화 콜백
window.onNativeLedgerUpdated = function () {
  loadData();
  renderAll();
  checkForAppUpdate(false);
};

document.addEventListener("DOMContentLoaded", () => {
  loadTheme();
  loadData();
  syncViewToActiveCycle();
  ensureAutoMonthlySalaryRecord(false);
  updateFabVisibility();
  renderAll();
  initWebHistoryBackGuard();
  const modalAmt = document.getElementById("modal-amount");
  if (modalAmt) {
    modalAmt.addEventListener("input", updateModalInstallmentPreview);
  }
  const autoAcc = document.getElementById("accordion-automation");
  if (autoAcc) {
    autoAcc.addEventListener("toggle", () => {
      autoAcc.dataset.userTouched = "1";
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkForAppUpdate(false);
    }
  });
  window.addEventListener("focus", () => checkForAppUpdate(false));
  setTimeout(() => {
    checkAutoRestoreOffer();
    openUpdateNoticeModal(false);
    checkForAppUpdate(true);
  }, 280);
  setInterval(() => checkForAppUpdate(false), 300000);
});
