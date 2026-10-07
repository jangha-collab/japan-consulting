# App Store(아이폰) 출시 안내

## 아이폰 앱의 차이
- Apple 정책상 **화면을 끄거나 다른 앱으로 전환하면 카메라 녹화가 멈춥니다**(백그라운드 카메라 사용 API가 없음).
  아이폰 앱은 녹화 중 화면이 꺼지지 않게 유지하며, 화면을 켜 둔 상태로 거치대에 두고 사용해야 합니다.
- 그 외 기능(녹화, 자동삭제, 행동 분석, 리포트, 글씨 크기, 회원가입)은 안드로이드·웹과 같습니다.

## 필요한 것
1. Apple Developer Program 가입(연 99달러): https://developer.apple.com/programs/
2. Mac + Xcode (또는 GitHub Actions 의 macOS 러너 + 서명 인증서)
3. App Store Connect 에 앱 등록(번들 ID `com.mclavis.carecam`)

## 빌드 방법 (Mac)
```bash
npm ci
npm run build
npx cap sync ios
npx cap open ios   # Xcode 가 열림
```
Xcode 에서 Signing & Capabilities → Team 선택 → Product → Archive → Distribute App → App Store Connect.

## 심사 메모(App Review Information)에 적을 내용
> 이 앱은 요양보호사가 근무 중 자신을 보호하기 위한 바디캠입니다. 카메라·마이크·동작 센서는 사용자가 "근무 시작"을 누른 동안에만 사용되며, 모든 영상은 기기에만 저장되고 서버로 전송되지 않습니다. 회원가입 없이 체험하려면 [심사용 계정]을 사용하세요.

## 개인정보 보호 라벨(App Privacy)
- 수집 데이터: **연락처 정보 → 이메일 주소** (앱 기능, 사용자 식별에 연결됨, 추적 아님)
- 사진·동영상·오디오: 수집 안 함(기기에서만 처리)

GitHub Actions 의 "iOS 앱 빌드 확인" 워크플로는 서명 없이 시뮬레이터용으로 컴파일만 확인합니다.
