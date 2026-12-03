# 📦 GitHub 업로드 & Android APK 자동 빌드 가이드

이 가이드를 따라 하면 **안드로이드 스튜디오를 설치하지 않아도** GitHub에 코드를 올리고, GitHub에서 자동으로 빌드된 **`app-debug.apk`** 파일을 휴대폰에 설치할 수 있습니다.

---

## 1단계: GitHub에서 새 저장소(Repository) 만들기

1. [GitHub](https://github.com/new)에 로그인합니다.
2. **Repository name**에 원하는 이름을 입력합니다. (예: `moa-smart-ledger`)
3. 공개 설정은 **Private(비공개)** 또는 **Public(공개)** 중 원하는 대로 선택합니다.
4. `Add a README file`, `.gitignore`, `license`는 **체크하지 않고** `Create repository` 버튼을 누릅니다.

---

## 2단계: 내 PC 폴더를 GitHub에 올리기

PowerShell을 열고 아래 명령어를 순서대로 입력합니다.  
(`<본인아이디>`와 `<저장소이름>`을 1단계에서 만든 주소로 바꿔주세요!)

```powershell
cd "c:\은목AI\가계부 어플"
git branch -M main
git remote add origin https://github.com/<본인아이디>/<저장소이름>.git
git push -u origin main
```

---

## 3단계: GitHub에서 자동 생성된 APK 다운로드하기

1. 방금 올린 GitHub 저장소 페이지에서 상단 **`Actions`** 탭을 클릭합니다.
2. **`Build Android APK (MOA 가계부)`** 항목이 초록색 체크(✅)로 완료될 때까지 약 2~3분 기다립니다.
3. 완료된 항목을 클릭한 뒤, 페이지 하단 **Artifacts** 영역의 **`MOA-가계부-APK`**를 클릭해 다운로드합니다.
4. 다운로드한 ZIP 파일 안의 `app-debug.apk`를 Android 휴대폰으로 옮겨 설치합니다.

---

## 4단계: 휴대폰 설치 후 최초 1회 권한 켜기

앱을 열고 하단 **`자동화`** 탭에서 아래 4가지를 허용해 주세요:

1. **알림 접근 권한** → 카드사/은행 앱 결제 푸시 자동 감지
2. **다른 앱 위에 표시** → 카드 사용 직후 지출 메모 입력 팝업 즉시 표시
3. **휴대폰 알림 권한** → 카드 사용 시 동시 알람 푸시 + 상태창 오늘 지출/수입 고정
4. **문자(SMS) 수신 권한** → 카드 승인 문자 자동 감지

---

## (선택) GitHub Pages로 웹 미리보기 사이트 열기

1. GitHub 저장소 상단 **`Settings`** → 왼쪽 **`Pages`** 메뉴로 이동합니다.
2. **Source**를 `Deploy from a branch`, **Branch**를 `main` / `/docs` 폴더로 선택 후 **Save**를 누릅니다.
3. 1분 뒤 생성되는 URL로 접속하면 휴대폰이나 PC 브라우저에서 세련된 UI와 카드 결제 팝업 시뮬레이터를 바로 볼 수 있습니다!
