<p align="center">
  <img src="assets/icon/play_store_512.png" width="128" height="128" alt="MOA 스마트 가계부 아이콘" style="border-radius: 28px;" />
</p>

<h1 align="center">MOA 스마트 가계부 (MOA Smart Ledger)</h1>

<p align="center">
  <strong>체크카드·신용카드 자동 감지 · 저장 전 지출 메모 팝업 · 동시 알람 푸시 · 상태창 오늘 지출/수입 상시 표시</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Android%208.0%2B-34D399?style=flat-square&logo=android&logoColor=white" />
  <img src="https://img.shields.io/badge/Language-Kotlin%20%2B%20HTML5-60A5FA?style=flat-square" />
  <img src="https://img.shields.io/badge/CI-GitHub%20Actions%20Auto%20APK-F5D08A?style=flat-square&logo=githubactions&logoColor=black" />
  <img src="https://img.shields.io/badge/License-MIT-94A3B8?style=flat-square" />
</p>

---

## ✨ 핵심 기능

1. **💳 체크카드 · 신용카드 실시간 자동 감지**
   - `CardNotificationListenerService` + `CardSmsReceiver`로 국내 주요 카드사·은행·간편결제 앱(신한, KB국민, 삼성, 현대, 롯데, 하나, 우리, NH농협, 카카오뱅크, 토스, 카카오페이, 네이버페이, IBK, 케이뱅크, BC 등)의 결제 푸시 및 승인 문자를 자동 인식합니다.
   - 푸시와 문자가 동시에 도착해도 25초 중복 방지 로직으로 한 번만 깔끔하게 감지합니다.

2. **📝 자동 입력 전 지출 내역 작성 팝업 (`QuickEntryPopupActivity`)**
   - 카드 사용이 감지되자마자 가계부에 바로 저장하지 않고, **다른 앱 위에 세련된 확인 팝업**을 띄워 **어떤 지출인지 메모를 직접 작성하고 카테고리를 고른 뒤** `[가계부에 저장]`을 눌러 기록할 수 있습니다.

3. **🔔 카드 사용 시 동시 휴대폰 알람 푸시 (`CardAlertNotifier`)**
   - 체크카드·신용카드 결제 감지 즉시 소리·진동이 포함된 **상단 헤드업(Heads-Up) 알람 푸시**가 동시에 발송됩니다.

4. **📊 휴대폰 상태창 오늘 지출 & 수입 상시 표시 (`DailyStatusBarService`)**
   - 포그라운드 서비스로 휴대폰 상태창(알림창)에 **`오늘 지출 00,000원 · 수입 00,000원`**이 실시간으로 항상 고정 표시되며, 거래가 저장될 때마다 즉시 갱신됩니다. (재부팅 시 자동 복원)

5. **🎨 세련된 다크 글래스모피즘 가계부 UI + 웹 미리보기**
   - 홈 대시보드(월 순수지·예산 진행률), 월간 달력 뷰, 카테고리 도넛 차트·최근 7일 지출 추이 분석, JSON 백업, 그리고 **원터치 카드 결제 시뮬레이터**를 제공합니다.

---

## 🧩 동작 흐름 (Architecture)

```mermaid
flowchart LR
    A["체크/신용카드 결제\n(앱 푸시 또는 SMS)"] --> B["CardTransactionParser\n금액·가맹점·카드명 추출"]
    B --> C["CardAlertNotifier\n동시 휴대폰 알람 푸시 🔔"]
    B --> D["QuickEntryPopupActivity\n입력 전 메모·카테고리 팝업 📝"]
    D -->|저장 버튼 클릭| E["SQLite DB\n(LedgerDatabaseHelper)"]
    E --> F["DailyStatusBarService\n상태창 오늘 지출/수입 실시간 갱신 📊"]
    E --> G["MainActivity\n가계부 대시보드 즉시 반영 ✨"]
```

---

## 📂 폴더 구조

```text
가계부 어플/
├── .github/
│   ├── workflows/build-apk.yml          # GitHub Push 시 안드로이드 APK 자동 빌드
│   └── ISSUE_TEMPLATE/                  # 이슈 템플릿 (버그/기능 제안)
├── app/
│   ├── build.gradle.kts                 # Android 앱 모듈 설정 (Kotlin, SDK 34)
│   └── src/main/
│       ├── AndroidManifest.xml          # 권한 및 서비스/리시버 선언
│       ├── java/com/moa/ledger/
│       │   ├── data/                    # Transaction 모델 & SQLite DB 헬퍼
│       │   ├── parser/                  # 국내 카드사/은행 푸시·SMS 파서
│       │   ├── service/                 # 알림 감지, SMS, 동시 푸시, 상태창 서비스
│       │   └── ui/                      # MainActivity & QuickEntryPopupActivity
│       ├── assets/www/                  # 세련된 가계부 UI (HTML/CSS/JS)
│       └── res/                         # 팝업 레이아웃, 테마, 앱 아이콘 (mipmap)
├── assets/icon/                         # 나노바나나로 생성한 고해상도 앱 아이콘 원본
├── docs/                                # GitHub Pages용 웹 미리보기/시뮬레이터
├── GITHUB_UPLOAD_GUIDE.md               # GitHub 업로드 & APK 다운로드 가이드
├── LICENSE                              # MIT 라이선스
└── README.md
```

---

## 🚀 내 휴대폰에 설치하기 (Android Studio 없이 가능!)

1. 이 폴더를 본인 GitHub 저장소에 업로드합니다. (자세한 명령어는 [`GITHUB_UPLOAD_GUIDE.md`](./GITHUB_UPLOAD_GUIDE.md) 참고)
2. GitHub 저장소 상단 **`Actions`** 탭 → **`Build Android APK (MOA 가계부)`** 워크플로 실행 완료를 기다립니다. (약 2~3분)
3. 하단 **`Artifacts`**에서 **`MOA-가계부-APK`**를 다운로드하여 압축을 풀고 `app-debug.apk`를 Android 휴대폰에 설치합니다.
4. 앱 실행 후 **`자동화` 탭**에서 필수 권한 4가지(알림 접근, 다른 앱 위에 표시, 알림 권한, SMS 권한)를 켜면 바로 자동 가계부가 동작합니다!

> 💡 **PC에서 디자인 & 팝업 미리보기**: `docs/index.html` 파일을 크롬/엣지 브라우저로 열거나 GitHub Pages를 활성화하면 **카드 결제 테스트(동시 푸시 + 입력 팝업 + 상태창 갱신)**를 바로 체험할 수 있습니다.
