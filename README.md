# 케어캠 — 요양보호사 보호용 무료 바디캠 (PWA)

요양보호사가 **본인 휴대폰 하나로** 근무 중 상황을 녹화하고, 폭언·폭행·허위 신고 등으로부터 스스로를 보호할 증거를 남기는 무료 웹앱입니다.

**바로 사용하기: https://carecam-mclavis.vercel.app** — 휴대폰 크롬/사파리로 접속한 뒤 브라우저 메뉴의 **홈 화면에 추가**를 누르면 앱처럼 쓸 수 있습니다.

- **버튼 하나**: `근무 시작` / `근무 종료`
- **회원가입**: 이메일로 무료 가입. 화면 상단에 **실제 가입자 수**가 표시됩니다.
- **기기 안에만 저장**: 영상·소리·분석 기록은 서버로 보내지 않습니다. 서버(Supabase)에는 로그인용 이메일만 저장됩니다.
- **행동 패턴 분석**: 휴대폰 가속도 센서, 마이크, 카메라(AI 자세 추정)로 요양보호사와 입소자의 행동 패턴을 자동으로 기록하고, 최근 30/60/90일 리포트를 만듭니다.
- **자동삭제**: 영상은 1~7일(사용자 선택) 보관 후 자동삭제됩니다. `🔒 보호`로 표시한 영상은 지워지지 않습니다. 분석 기록(영상 제외)은 90일 보관됩니다.

## 설치형 앱 (안드로이드 · 아이폰)
같은 코드를 [Capacitor](https://capacitorjs.com)로 감싸 설치형 앱으로도 만듭니다(`android/`, `ios/`).

| | 안드로이드 앱 | 아이폰 앱 | 웹(PWA) |
| --- | --- | --- | --- |
| 화면을 꺼도 녹화 | **가능** (포그라운드 서비스, 알림창에 "녹화 중") | 불가(Apple 정책) — 화면 켜짐 유지 | 불가 |
| 화면 꺼진 동안 분석 | 몸 움직임(충격·넘어짐·허리 숙임·휴식) | - | - |
| 화면 켜진 동안 AI 자세·소리 분석 | - (카메라를 서비스가 사용) | 가능 | 가능 |
| 배포 | Google Play / APK | App Store | 웹 주소 |

- **설치 테스트용 APK**는 저장소의 고정 디버그 키(`android/app/debug.keystore`)로 서명되어, 새 버전을 기존 앱 위에 덮어 설치할 수 있습니다. (1.0.3 이하 버전이 설치돼 있다면 한 번만 앱을 삭제한 뒤 설치하세요.)
- 안드로이드에서 **뒤로가기(취소) 버튼을 2초 안에 두 번** 누르면 앱이 종료됩니다. 녹화 중이면 녹화는 알림창에서 계속됩니다.
- **안드로이드 APK·AAB 빌드**: GitHub Actions "Android 앱 빌드"가 main 푸시·PR·태그마다 자동 실행됩니다. 실행 결과의 Artifacts에서 APK를 내려받아 설치할 수 있습니다.
- **Google Play 등록**: [docs/store/google-play.md](docs/store/google-play.md) (업로드 키, GitHub Secrets, 데이터 보안 양식, 포그라운드 서비스 신고 문구)
- **App Store 등록**: [docs/store/app-store.md](docs/store/app-store.md)
- **개인정보처리방침**: [`public/privacy.html`](public/privacy.html) — 웹 배포 주소의 `/privacy.html`을 스토어에 입력합니다. 문의 이메일을 채워 넣으세요.
- 네이티브 녹화 코드: `android/app/src/main/java/com/mclavis/carecam/` (`RecordingService`, `BackgroundRecorderPlugin`)

로컬에서 앱 빌드(Android Studio·Xcode 필요):
```bash
npm run build && npx cap sync
npx cap open android   # 또는 npx cap open ios
```

## 화면
| 탭 | 기능 |
| --- | --- |
| 녹화 | 시작/종료 버튼, 미리보기, 경과 시간, 센서·AI 상태, 이번 근무에서 감지된 상황 |
| 기록 | 날짜별 영상(5분 단위 파일), 감지 상황을 누르면 해당 시점부터 재생, 보호·저장·공유·삭제 |
| 분석 | 녹화 시간, 시간대별 활동 비율, 패턴별 건수·시간당 빈도·많이 발생한 시간·2주 추세, 시간대/요일별 입소자 이상행동, 일몰증후군 판정, CSV/JSON/PDF 내보내기 |
| 설정 | 계정(로그아웃·회원 탈퇴), 이용 안내(법적 고지), 보관 기간 1~7일, 화질, AI 분석, 저장 공간 |

## 행동 패턴 정의 (파일별)
패턴 하나당 **정의 코드 1개 + 문서 1개**로 나뉘어 있습니다. 전체 목록: [`docs/patterns/README.md`](docs/patterns/README.md)

| 요양보호사 (`src/patterns/caregiver/`) | 입소자 (`src/patterns/resident/`) |
| --- | --- |
| 근무 활동량·휴식 구간 `workActivity` | 공격행동 `aggression` |
| 허리 숙임·들어올림 반복 `heavyLifting` | 낙상 의심 `fallRisk` |
| 신체 충격(맞음·밀침 의심) `physicalImpact` | 초조·배회 `agitation` |
| 요양보호사 넘어짐 `caregiverFall` | 고함·비명·울음 `screaming` |
| 고성·폭언 노출 `verbalAbuseReceived` | 돌봄 거부 의심 `careRefusal` |
| 장시간 연속 근무 `overtimeFatigue` | 일몰증후군(월간) `sundowning` |

문서(`docs/patterns/**`)는 코드에서 생성됩니다: `npm run docs:patterns`. 얼굴 인식 등 신원 식별은 하지 않으므로 입소자 패턴은 개인별이 아니라 **시간대·요일별 집계**입니다. 분석 결과는 참고용이며 의학적 진단이 아닙니다.

## 동작 방식
- `getUserMedia` 후면 카메라 + `MediaRecorder`. **5분마다 새 파일**을 시작하고(공백 없이 겹쳐 전환), 10초마다 임시 조각을 IndexedDB에 저장합니다. 앱이 갑자기 꺼져도 다음 실행 때 복구됩니다.
- `Screen Wake Lock`으로 화면이 꺼지지 않게 하고, `navigator.storage.persist()`로 저장 공간 삭제를 막습니다.
- 1초마다 특징값만 추출: 가속도(충격·자세·활동량), 음량, AI 소리 분류(MediaPipe YAMNet), 화면 움직임, AI 자세(MediaPipe Pose Lite, 1fps).
- AI 모델 파일은 처음 한 번 CDN에서 내려받아 캐시합니다. 실패해도 녹화와 센서 기반 분석은 계속됩니다.

### 알아둘 제약
- 브라우저 특성상 **화면을 잠그거나 다른 앱으로 전환하면 녹화가 멈춥니다**(특히 iPhone). 화면을 켠 채로 거치대에 두세요. 끊기면 그때까지의 영상은 저장되고 안내가 나옵니다.
- 용량: 절약(480p) 시간당 약 230MB, 선명(720p) 약 550MB. 8시간 근무 시 약 1.8GB / 4.4GB.
- 카메라는 **https** 주소에서만 동작합니다.

## 회원 기능 설정 (Supabase 무료 플랜)
연결된 프로젝트: `https://utfvofmamcomkdmhqdrg.supabase.co` (서울 리전)

주소와 공개 키(publishable key)는 [`.env.production`](.env.production)에 들어 있어 웹·앱 빌드에 자동으로 포함됩니다. 다른 Supabase 프로젝트로 바꾸려면 이 파일만 수정하면 됩니다. `service_role`/`sb_secret_` 키는 절대 저장소에 넣지 마세요.

Supabase 대시보드에서 한 번 해야 할 일:
1. **SQL Editor**에서 [`supabase/schema.sql`](supabase/schema.sql)을 실행합니다(가입자 수·회원 탈퇴 함수). 실행하지 않으면 가입자 수가 표시되지 않습니다.
2. **Authentication → URL Configuration**의 Site URL과 Redirect URLs에 `https://carecam-mclavis.vercel.app`을 넣습니다(인증 메일 링크용).

3. **Authentication → Emails**에서 메일 내용을 한글로 바꿉니다. 비밀번호 찾기는 메일의 **인증번호**를 앱에 입력하는 방식이라, Reset Password 템플릿에 `{{ .Token }}`이 꼭 들어가야 합니다.
   - Reset Password: [`supabase/email-templates/reset-password.html`](supabase/email-templates/reset-password.html) (제목: `[케어캠] 비밀번호 재설정 인증번호`)
   - Confirm signup: [`supabase/email-templates/confirm-signup.html`](supabase/email-templates/confirm-signup.html) (제목: `[케어캠] 회원가입 이메일 인증`)

**카카오 간편 로그인** (로그인 화면의 노란 "카카오 로그인" 버튼)
1. [Kakao Developers](https://developers.kakao.com) → 내 애플리케이션 → **애플리케이션 추가하기**(앱 이름: 케어캠)
2. **앱 키**에서 **REST API 키**를 복사합니다.
3. **카카오 로그인 → 활성화 설정 ON**, **Redirect URI**에 `https://utfvofmamcomkdmhqdrg.supabase.co/auth/v1/callback` 등록
4. **카카오 로그인 → 보안 → Client Secret** 코드 생성 후 **활성화 상태: 사용함**, 코드를 복사합니다.
5. **카카오 로그인 → 동의항목**: 닉네임은 "필수 동의", 프로필 사진은 "선택 동의", **카카오계정(이메일)은 "선택 동의"**로 설정합니다. Supabase 가 카카오에 이메일(account_email)을 항상 함께 요청하므로, 이메일 동의항목이 설정되지 않으면 KOE205 오류가 납니다. 이메일 동의항목은 비즈 앱에서만 설정할 수 있으니 먼저 **앱 → 일반 → 앱 아이콘**에 로고(`docs/store/carecam-logo-512.png`)를 등록하고 **비즈니스 정보 → 개인 개발자 비즈 앱 전환**을 진행합니다. **카카오 로그인 → 일반**의 사용 설정도 ON 이어야 합니다(KOE004).
6. Supabase → **Authentication → Sign In / Providers → Kakao** 를 켜고 REST API 키(Client ID)와 Client Secret 을 넣습니다. **Allow users without an email** 도 켜 둡니다(이메일 제공에 동의하지 않은 사용자도 가입 가능).
7. Supabase → **Authentication → URL Configuration → Redirect URLs** 에 `com.mclavis.carecam://login-callback` 을 추가합니다(앱에서 로그인 후 돌아오는 주소).
8. 카카오 가입자도 가입자 수에 포함되도록 `supabase/schema.sql` 을 다시 실행합니다.

**아이디·비밀번호 찾기**(로그인 화면 아래 링크)
- 아이디는 가입한 이메일입니다. 이 휴대폰에서 로그인한 적이 있으면 마지막 아이디를 일부 가려서 보여줍니다(기기 안에만 저장).
- 비밀번호는 이메일로 받은 인증번호를 입력하고 새 비밀번호를 정하면 바로 로그인됩니다. 웹 주소가 필요 없어 앱에서도 동작합니다.

가입자 수는 회원가입 화면과 로그인 후 상단 배지에 표시되며(이메일 인증 완료 회원만), Supabase **Authentication → Users**에서도 볼 수 있습니다. 개발 서버(`npm run dev`)는 `.env.production`을 읽지 않으므로 회원가입 없이 기기 단독 모드로 열립니다.

## 개발
```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # dist/ (정적 파일)
npm test             # 단위 테스트(패턴·자동삭제·리포트·센서)
npm run test:e2e     # Playwright (가짜 카메라로 녹화·자동삭제, 가짜 Supabase로 회원가입)
```

## 무료 배포
정적 파일만 있으면 되므로 Vercel, Netlify, GitHub Pages, Cloudflare Pages 등에 무료로 배포할 수 있습니다(`base: './'`).
- Vercel: 현재 https://carecam-mclavis.vercel.app 으로 배포되어 있습니다. 저장소의 `vercel.json`에 빌드 설정(Vite, `npm run build`, `dist`)과 헤더(카메라·마이크·센서 권한, 서비스워커 캐시)가 들어 있어 저장소를 Import하기만 하면 됩니다. `main`에 푸시할 때마다 자동으로 배포됩니다. 회원 기능을 켜려면 프로젝트 환경변수에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 추가하고 다시 배포하세요.

## 이용 시 법적 유의사항
- 입소자 영상은 개인정보(건강 관련 민감정보 포함)입니다. 시설·입소자·보호자에게 알리고 동의를 받는 것을 권장합니다.
- 통신비밀보호법: 본인이 참여한 대화 녹음은 가능하지만, 타인 간 대화 녹음은 금지됩니다.
- 영상은 증거 목적으로만 사용하고 인터넷에 게시하지 마세요.
