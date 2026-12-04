/* MOA 스마트 가계부 - Native Android Bridge + Browser Preview Engine */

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

const EXPENSE_CATEGORIES = ["식비", "카페/간식", "데이트", "교통", "쇼핑", "생활/마트", "의료/건강", "구독/통신", "문화/여가", "기타"];
const INCOME_CATEGORIES = ["급여", "용돈", "금융수입", "부수입", "기타수입"];

const APP_UI_VERSION = "v1.0.6";
const STORAGE_SEEN_UPDATE_KEY = "moa_ledger_seen_update_version";
const UPDATE_NOTICE = {
  version: APP_UI_VERSION,
  date: "2026-12-04",
  title: "MOA 가계부 v1.0.6 업데이트 안내",
  items: [
    { tag: "자동 백업", text: "지출·수입을 기록할 때마다 휴대폰 '다운로드 > MOA_Ledger' 폴더에 자동으로 최신 백업이 저장돼요." },
    { tag: "원터치 복원", text: "자동화 탭의 '자동 백업 복원' 버튼으로 간편하게 복원할 수 있으며 중복 내역은 자동으로 건너뛰어요." },
    { tag: "편의 기능", text: "💕 데이트 카테고리, 과거 날짜 지정, 카테고리별 지출 분석, 전체 기간 통합검색이 모두 포함되어 있어요." }
  ]
};
const isNative = () => typeof window.AndroidBridge !== "undefined" && window.AndroidBridge.isNativeAndroid();

const STORAGE_TX_KEY = "moa_ledger_tx_v1";
const STORAGE_SETTINGS_KEY = "moa_ledger_settings_v1";

const state = {
  transactions: [],
  settings: {
    monthlyBudget: 1500000,
    autoPopupEnabled: true,
    pushAlertEnabled: true,
    statusBarEnabled: true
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
  viewYear: new Date().getFullYear(),
  viewMonth: new Date().getMonth() + 1,
  filterType: "all", // all | expense | income
  selectedDate: formatDate(new Date()),
  analyticsSelectedCat: undefined, // undefined = auto-open top category, null = all collapsed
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
  }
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

function loadData() {
  if (isNative()) {
    try {
      state.transactions = JSON.parse(window.AndroidBridge.getTransactionsJson() || "[]");
      state.settings = JSON.parse(window.AndroidBridge.getSettingsJson() || "{}");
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
      state.settings = { ...state.settings, ...JSON.parse(savedSettings) };
    }
  }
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
  state.settings = { ...state.settings, ...patch };
  if (isNative()) {
    window.AndroidBridge.saveSettings(JSON.stringify(state.settings));
  } else {
    persistLocal();
  }
  renderStatusBar();
  renderSettingsView();
}

function getMonthTransactions(year, month) {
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

function renderStatusBar() {
  const today = getTodaySummary();
  const dot = document.getElementById("status-live-dot");
  const text = document.getElementById("status-bar-summary");
  const pill = document.getElementById("status-bar-pill");

  if (state.settings.statusBarEnabled) {
    dot.classList.remove("off");
    text.innerHTML = `상태창 · 오늘 지출 <strong class="exp">${won(today.expense)}</strong> · 수입 <strong class="inc">${won(today.income)}</strong>`;
    pill.textContent = isNative() ? "상태창 ON" : "상태창 미리보기";
  } else {
    dot.classList.add("off");
    text.textContent = "상태창 상시 표시가 꺼져 있습니다";
    pill.textContent = "꺼짐";
  }
}

function renderHeader() {
  document.getElementById("month-label").textContent = `${state.viewYear}년 ${state.viewMonth}월`;
}

function renderHomeView() {
  const monthTx = getMonthTransactions(state.viewYear, state.viewMonth);
  let totalExp = 0;
  let totalInc = 0;
  monthTx.forEach(tx => {
    if (tx.type === "income") totalInc += Number(tx.amount);
    else totalExp += Number(tx.amount);
  });

  const net = totalInc - totalExp;
  const netSign = net >= 0 ? "+" : "-";
  document.getElementById("hero-net-balance").textContent = `${netSign}${won(Math.abs(net))}`;
  document.getElementById("hero-month-exp").textContent = won(totalExp);
  document.getElementById("hero-month-inc").textContent = won(totalInc);

  const budget = Number(state.settings.monthlyBudget || 1500000);
  const pct = budget > 0 ? Math.min(100, Math.round((totalExp / budget) * 100)) : 0;
  const remain = Math.max(0, budget - totalExp);

  document.getElementById("budget-summary-left").innerHTML = `월 예산 ${won(budget)} 중 <strong>${pct}%</strong> 사용`;
  document.getElementById("budget-summary-right").textContent = `남은 예산 ${won(remain)}`;

  const fill = document.getElementById("budget-progress-fill");
  fill.style.width = `${pct}%`;
  fill.classList.remove("warn", "over");
  if (pct >= 100) fill.classList.add("over");
  else if (pct >= 75) fill.classList.add("warn");

  // Filter & group by date
  const filtered = monthTx.filter(tx => state.filterType === "all" || tx.type === state.filterType);
  const listEl = document.getElementById("tx-list-container");

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div style="font-size:28px;margin-bottom:8px;">💳</div>
        아직 기록된 내역이 없어요.<br>
        카드를 사용하면 자동으로 팝업이 뜨며, 우측 하단 <strong>+</strong> 버튼으로 직접 추가할 수도 있어요!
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

  listEl.innerHTML = sortedDates.map(dateKey => {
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
  const monthTx = getMonthTransactions(year, month);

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
    if (dateKey === today) classes.push("today");
    if (dateKey === state.selectedDate) classes.push("selected");

    cells += `
      <div class="${classes.join(" ")}" onclick="selectCalendarDate('${dateKey}')">
        <div class="cal-day-num">${d}</div>
        ${info && info.exp > 0 ? `<div class="cal-sum exp">-${shortWon(info.exp)}</div>` : ""}
        ${info && info.inc > 0 ? `<div class="cal-sum inc">+${shortWon(info.inc)}</div>` : ""}
      </div>`;
  }

  document.getElementById("calendar-grid").innerHTML = cells;

  const selectedItems = (byDay[state.selectedDate] && byDay[state.selectedDate].items) || [];
  document.getElementById("calendar-selected-title").textContent = `${state.selectedDate} 내역 (${selectedItems.length}건)`;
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

function renderAnalyticsView() {
  const monthTx = getMonthTransactions(state.viewYear, state.viewMonth);
  const expTx = monthTx
    .filter(tx => tx.type !== "income")
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  const totalExp = expTx.reduce((acc, tx) => acc + Number(tx.amount), 0);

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
    <circle cx="73" cy="73" r="${radius}" fill="transparent" stroke="rgba(255,255,255,0.07)" stroke-width="15" />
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
  document.getElementById("toggle-auto-popup").checked = !!state.settings.autoPopupEnabled;
  document.getElementById("toggle-push-alert").checked = !!state.settings.pushAlertEnabled;
  document.getElementById("toggle-status-bar").checked = !!state.settings.statusBarEnabled;
  document.getElementById("input-monthly-budget").value = formatNumberWithCommas(state.settings.monthlyBudget || 1500000);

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
  if (isNative()) {
    setBadge("perm-listener", state.permissions.notificationListener, "허용됨 ✅", "권한 켜기");
    setBadge("perm-overlay", state.permissions.overlay, "허용됨 ✅", "권한 켜기");
    setBadge("perm-notif", state.permissions.notification, "허용됨 ✅", "권한 켜기");
    const remoteOn = window.AndroidBridge.isRemoteAutoUpdateActive && window.AndroidBridge.isRemoteAutoUpdateActive();
    document.getElementById("env-mode-badge").textContent = remoteOn ? "자동 업데이트 연동 중" : "오프라인 내장 모드";
    if (verDesc) {
      verDesc.textContent = remoteOn
        ? `현재 ${APP_UI_VERSION} · 온라인 자동 업데이트 활성`
        : `현재 ${APP_UI_VERSION} · 내장 화면 사용 중`;
    }
  } else {
    setBadge("perm-listener", true, "시뮬레이션 ON", "설정");
    setBadge("perm-overlay", true, "시뮬레이션 ON", "설정");
    setBadge("perm-notif", true, "시뮬레이션 ON", "설정");
    document.getElementById("env-mode-badge").textContent = "웹 미리보기 모드";
    if (verDesc) verDesc.textContent = `현재 ${APP_UI_VERSION} · 웹 미리보기`;
  }
}

function renderAll() {
  renderStatusBar();
  renderHeader();
  renderHomeView();
  renderCalendarView();
  renderSearchView();
  renderAnalyticsView();
  renderSettingsView();
}

/* Navigation & Filtering */
function switchTab(tab) {
  state.currentTab = tab;
  document.querySelectorAll(".view-section").forEach(el => el.classList.remove("active"));
  document.getElementById(`view-${tab}`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.tab === tab);
  });
  renderAll();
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
function openManualModal() {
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
  syncModalTypeAndCats();
  document.getElementById("entry-modal").classList.add("open");
  setTimeout(() => document.getElementById("modal-amount").focus(), 120);
}

function openAutoConfirmPopup(ev) {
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
  syncModalTypeAndCats();
  document.getElementById("entry-modal").classList.add("open");
  setTimeout(() => document.getElementById("modal-memo").focus(), 150);
}

function openEditModal(id) {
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
  syncModalTypeAndCats();
  document.getElementById("entry-modal").classList.add("open");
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

function saveBudgetGoal() {
  const raw = String(document.getElementById("input-monthly-budget").value || "").replace(/[^0-9]/g, "");
  const val = parseInt(raw, 10);
  if (!val || val < 10000) {
    showToast("10,000원 이상의 월 예산을 입력해 주세요");
    return;
  }
  saveSettingsPatch({ monthlyBudget: val });
  renderHomeView();
  showToast(`월 목표 예산이 ${won(val)}으로 저장되었어요`);
}

function exportJsonBackup() {
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), transactions: state.transactions }, null, 2);
  const fileName = `moa_ledger_backup_${todayStr()}.json`;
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
    // 앱을 삭제 후 재설치한 경우 안드로이드 보안 정책상 MOA_Ledger 폴더에서 1번 선택
    showToast("MOA_Ledger 폴더의 moa_auto_backup.json을 선택해 주세요");
    triggerImportJsonBackup();
    return;
  }
  triggerImportJsonBackup();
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
    if (!list.length) {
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

    if (isNative()) {
      loadData();
    } else {
      persistLocal();
    }
    renderAll();

    if (added > 0 && skipped > 0) {
      showToast(`${added}건 복원 완료 (중복 ${skipped}건 제외) ✨`);
    } else if (added > 0) {
      showToast(`총 ${added}건의 가계부 내역을 복원했어요 ✨`);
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

function copyBackupJsonText() {
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), transactions: state.transactions }, null, 2);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(data)
      .then(() => showToast("백업 텍스트를 클립보드에 복사했어요 📋"))
      .catch(() => fallbackCopyText(data));
  } else {
    fallbackCopyText(data);
  }
}

function fallbackCopyText(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    showToast("백업 텍스트를 복사했어요 📋");
  } catch (_) {
    showToast("복사에 실패했어요");
  }
  document.body.removeChild(ta);
}

function openPasteRestoreModal() {
  const ta = document.getElementById("paste-restore-textarea");
  if (ta) ta.value = "";
  const modal = document.getElementById("paste-restore-modal");
  if (modal) modal.classList.add("open");
}

function closePasteRestoreModal() {
  const modal = document.getElementById("paste-restore-modal");
  if (modal) modal.classList.remove("open");
}

function submitPasteRestore() {
  const ta = document.getElementById("paste-restore-textarea");
  const ok = restoreTransactionsFromJsonText(ta ? ta.value : "");
  if (ok) closePasteRestoreModal();
}

// Android Native -> WebView 백업 파일 불러오기 콜백
window.onNativeBackupJsonLoaded = function (jsonText) {
  restoreTransactionsFromJsonText(jsonText);
};

function reloadLatestAppUi() {
  if (isNative() && window.AndroidBridge.reloadLatestUi) {
    showToast("최신 화면을 불러오는 중...");
    window.AndroidBridge.reloadLatestUi();
  } else {
    location.reload();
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

// Android Native -> WebView 실시간 동기화 콜백
window.onNativeLedgerUpdated = function () {
  loadData();
  renderAll();
};

document.addEventListener("DOMContentLoaded", () => {
  loadData();
  renderAll();
  setTimeout(() => {
    checkAutoRestoreOffer();
    openUpdateNoticeModal(false);
  }, 280);
});
