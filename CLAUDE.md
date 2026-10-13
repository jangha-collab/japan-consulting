# CLAUDE.md

이 파일은 이 저장소에서 작업할 때 Claude Code가 참고하는 안내서입니다.

## 프로젝트 개요

**케어캠**(`package.json` 이름 `carecam`, 저장소 이름은 `japan-consulting`)은 요양보호사 보호용 무료 바디캠 앱입니다. 휴대폰 카메라·마이크·가속도 센서로 근무 중 상황을 녹화하고 행동 패턴을 분석합니다. 영상과 분석 기록은 **기기 안(IndexedDB, 안드로이드는 앱 전용 폴더)에만 저장**하고, 서버(Supabase)에는 로그인용 이메일만 둡니다. 이 원칙을 깨는 변경(영상·분석 데이터를 서버로 보내는 것 등)은 하지 않습니다.

하나의 코드베이스를 세 가지로 배포합니다.
- 웹 PWA: Vercel(`https://carecam-mclavis.vercel.app`), `main` 푸시 시 자동 배포
- 안드로이드 앱: Capacitor로 감싼 `android/` (화면이 꺼져도 녹화하는 포그라운드 서비스)
- 아이폰 앱: Capacitor로 감싼 `ios/`

UI 문구, 코드 주석, 문서는 모두 **한국어**입니다. 새로 쓰는 문구와 주석도 한국어로 맞춥니다.

## 명령어

```bash
npm install
npm run dev            # http://localhost:5173 (Supabase 없이 기기 단독 모드)
npm run build          # tsc --noEmit && vite build → dist/
npm run typecheck      # tsc --noEmit
npm test               # vitest 단위 테스트 (tests/unit/**)
npx vitest run tests/unit/engine.test.ts   # 테스트 파일 하나만
npm run test:e2e       # Playwright (Pixel 7 에뮬레이션, 가짜 카메라/마이크)
npm run docs:patterns  # src/patterns/** → docs/patterns/** 문서 재생성

npm run build && npx cap sync   # 웹 빌드를 네이티브 프로젝트에 반영
npx cap open android            # 또는 ios (Android Studio / Xcode 필요)
```

- e2e는 두 개의 dev 서버를 띄웁니다. `local`(5173, Supabase 미설정)과 `auth`(5174, 가짜 Supabase 주소로 회원가입 흐름을 확인하고 네트워크는 테스트에서 가로챔). 샌드박스에서는 `CHROMIUM_PATH` 환경변수로 크로미엄 경로를 지정할 수 있습니다.
- TypeScript는 `strict` + `noUnusedLocals` + `noUnusedParameters`입니다. 안 쓰는 변수·매개변수는 빌드 실패가 됩니다.
- 린터·포매터 설정은 없습니다. 기존 파일의 스타일(작은따옴표, 세미콜론, 2칸 들여쓰기)을 따릅니다.

## 아키텍처

프레임워크 없이 **Vite + TypeScript + 직접 DOM 조작**으로 만든 단일 페이지 앱입니다. `src/main.ts`가 해시 라우터(`#/`, `#/library`, `#/report`, `#/settings`)로 네 개 화면을 마운트합니다. 녹화 화면은 녹화 중 다른 탭으로 가도 카메라 미리보기가 유지되도록 숨기기만 합니다.

데이터 흐름은 다음과 같습니다.

1. **센서** (`src/sensors/`): `motionSampler`(가속도), `audioSampler`(음량 + MediaPipe YAMNet 소리 분류), `videoSampler`(화면 움직임 + MediaPipe Pose 자세 추정, 1fps)가 1초마다 `FeatureSample` 특징값만 만듭니다. 원본 영상·소리는 분석에 넘기지 않습니다.
2. **녹화** (`src/recorder/`): `sessionRecorder`는 `MediaRecorder`로 **5분마다 새 파일**을 시작하고 10초마다 임시 조각을 IndexedDB에 저장합니다(앱이 강제 종료돼도 다음 실행 때 복구). `nativeRecorder`는 안드로이드 포그라운드 서비스용 브리지입니다.
3. **분석 엔진** (`src/analysis/engine.ts`): `AnalysisEngine`이 특징값을 받아 모든 실시간 패턴을 실행하고 `DetectedEvent`와 분 단위 `MinuteBucket`을 냅니다. 저장소와 분리돼 있어 단위 테스트에서 그대로 쓸 수 있습니다. `monthlyReport.ts`는 최근 30/60/90일 리포트와 장기 패턴(일몰증후군)을 계산합니다.
4. **저장** (`src/storage/`): `db.ts`(idb 스키마: 세션·영상 조각·임시 조각·이벤트·분 기록), `videoStore`/`nativeVideoStore`, `eventStore`, `settings`, `retention`(자동삭제: 영상 1~7일, 분석 기록 90일, `protected` 영상은 제외).
5. **UI** (`src/ui/`): 화면별 `mount*Screen` 함수가 DOM을 직접 구성합니다.

### 행동 패턴 시스템 (`src/patterns/`)

패턴 하나는 **정의 파일 1개 + 생성 문서 1개**입니다. 요양보호사용은 `caregiver/`, 입소자용은 `resident/`에 있고, 공통 타입은 `types.ts`에 있습니다.
- `realtime` 패턴: 최근 `windowSec`초의 특징값 창을 보고 `detect()`가 즉시 판정하며, `cooldownSec` 동안은 같은 패턴을 다시 기록하지 않습니다.
- `aggregate` 패턴: 기간 전체의 이벤트와 분 기록을 보고 `evaluate()`가 판정합니다(현재 `sundowning`).
- 새 패턴을 추가하려면 정의 파일을 만들고 `src/patterns/index.ts`의 `PATTERNS`에 등록한 뒤 **`npm run docs:patterns`를 실행해 문서를 다시 생성**합니다. `docs/patterns/**`는 직접 고치지 않습니다. `tests/unit/docs.test.ts`가 문서와 코드가 일치하는지 검사하므로, 정의를 바꾸고 문서를 재생성하지 않으면 `npm test`가 실패합니다.
- 얼굴 인식 등 신원 식별은 하지 않습니다. 입소자 패턴은 개인별이 아니라 시간대·요일별 집계입니다. 분석 결과는 참고용이며 진단이 아니라는 점을 문구에서 유지합니다.

### 플랫폼 분기 (`src/native/`)

`platform.ts`의 `isNativeApp()`, `supportsBackgroundRecording()`(안드로이드만 true), `isIosApp()`로 웹/안드로이드/iOS 동작을 나눕니다. 안드로이드 네이티브 코드는 `android/app/src/main/java/com/mclavis/carecam/`(`RecordingService`, `BackgroundRecorderPlugin`, `MotionSummarizer`, `MainActivity`)에 있습니다. 앱 ID는 `com.mclavis.carecam`입니다.

### 인증 (`src/auth/auth.ts`, `supabase/`)

Supabase(이메일 가입 + 카카오 간편 로그인)를 사용합니다. 주소와 공개 키는 `.env.production`(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)에 있어 빌드에 자동 포함됩니다. 두 값이 비어 있으면 로그인 없이 **기기 단독 모드**로 동작합니다(`npm run dev`는 `.env.production`을 읽지 않으므로 항상 이 모드). 비밀번호 찾기는 메일의 인증번호(`{{ .Token }}`)를 앱에 입력하는 방식이라 이메일 템플릿(`supabase/email-templates/`)에 이 값이 반드시 들어가야 합니다. DB 함수(가입자 수, 회원 탈퇴)는 `supabase/schema.sql`에 있습니다.

## 작업 시 주의사항

- **비밀 키는 커밋하지 않습니다.** 저장소에 넣어도 되는 것은 Supabase 공개(publishable/anon) 키뿐이고 `service_role`/`sb_secret_` 키는 절대 넣지 않습니다. `.gitignore`가 `*.jks`, `*.keystore`를 제외하지만 `android/app/debug.keystore`만은 예외로 커밋돼 있습니다(설치 테스트용 APK가 덮어 설치되도록 서명을 고정). 스토어 업로드 키는 GitHub Secrets(`ANDROID_KEYSTORE_BASE64` 등)로만 다룹니다.
- **`public/sw.js`는 서비스워커**입니다. 캐시 동작을 바꾸면 이미 설치된 사용자의 앱이 갱신되지 않을 수 있으니 주의합니다(`vercel.json`에서 `sw.js`는 `no-cache`).
- **`vercel.json`의 Permissions-Policy**(카메라·마이크·가속도·자이로 `self`)를 줄이면 웹 녹화가 멈춥니다.
- AI 모델 파일은 처음 한 번 CDN에서 내려받아 캐시하며, 실패해도 녹화와 센서 분석은 계속돼야 합니다. 이 폴백을 깨지 않습니다.
- 법적 고지 문구(`이용 안내`, `public/privacy.html`, `docs/store/*`)는 개인정보·통신비밀보호법 관련 내용을 담고 있으므로 데이터 처리 방식을 바꾸면 함께 수정합니다.
- 설치형 앱 버전은 CI가 정합니다(`VERSION_CODE`=실행 번호, `VERSION_NAME`=`1.0.<실행 번호>` 또는 `v*` 태그). 앱 버전을 코드에서 직접 올릴 필요는 없습니다.

## CI (`.github/workflows/`)

- `android.yml`: `main` 푸시·PR·`v*` 태그마다 `npm ci` → `npm test` → `npm run build` → `npx cap sync android` → 디버그 APK 빌드. 업로드 키 Secrets가 있으면 서명된 AAB/APK도 만듭니다.
- `ios.yml`: macOS에서 웹 빌드 후 `cap sync ios`, 서명 없이 시뮬레이터 빌드만 확인합니다. (App Store 제출용 서명 빌드는 Apple 개발자 계정 준비 후 `docs/store/app-store.md` 참고)

따라서 PR을 열기 전에 로컬에서 `npm test`와 `npm run build`가 통과하는지 확인합니다.

## 문서

- `README.md`: 사용자·배포·Supabase/카카오 설정 안내
- `docs/patterns/`: 패턴 정의 문서 (**생성물**)
- `docs/store/`: Google Play·App Store 등록 자료
