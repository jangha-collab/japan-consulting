# Google Play 등록 안내

케어캠 안드로이드 앱(`com.mclavis.carecam`)을 Google Play에 올리는 절차와, Play Console에 그대로 붙여 넣을 답변을 모았습니다.

## 1. 준비물 (최초 1회)
1. **Play 개발자 계정** 등록: https://play.google.com/console — 등록비 25달러(1회).
   - 계정 유형은 **개인(Personal)**, 개발자 이름은 **김장하**로 등록합니다(신분증 본인 인증 필요).
   - 개인 계정은 **비공개 테스트(테스터 12명 이상, 14일 연속)**를 마쳐야 프로덕션 출시를 신청할 수 있습니다.
   - 계정 유형은 만든 뒤 바꿀 수 없으니 처음에 개인으로 선택합니다.
2. **업로드 키 만들기** (내 컴퓨터에서 한 번만, JDK 필요)
   ```bash
   keytool -genkeypair -v -keystore carecam-upload.jks -alias carecam \
     -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 carecam-upload.jks > carecam-upload.jks.b64   # macOS: base64 -i carecam-upload.jks
   ```
   키 파일과 비밀번호는 잃어버리지 않게 안전하게 보관하세요. 저장소에 올리면 안 됩니다.
3. **GitHub Secrets 등록**: 저장소 → Settings → Secrets and variables → Actions → New repository secret
   | 이름 | 값 |
   | --- | --- |
   | `ANDROID_KEYSTORE_BASE64` | `carecam-upload.jks.b64` 파일 내용 |
   | `ANDROID_KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
   | `ANDROID_KEY_ALIAS` | `carecam` |
   | `ANDROID_KEY_PASSWORD` | 키 비밀번호 |

   Supabase 주소·공개 키와 웹 주소는 저장소의 `.env.production`에 들어 있어 따로 등록할 필요가 없습니다.

## 2. 앱 파일 만들기
- main 에 병합하거나 Actions → "Android 앱 빌드" → Run workflow 를 누릅니다.
- 실행이 끝나면 Artifacts 에서 `carecam-android-…` 을 내려받습니다.
  - `carecam-x.y.z.aab` → Play Console 업로드용
  - `carecam-x.y.z.apk` → 직접 설치 테스트용 (서명됨)
  - `carecam-x.y.z-debug.apk` → 키 없이도 항상 만들어지는 테스트용
- `v1.0.0` 같은 태그를 푸시하면 GitHub Release 에도 자동으로 첨부됩니다.
- 업로드할 때마다 버전 코드가 올라가야 하므로 Actions 실행 번호를 버전 코드로 씁니다.

## 3. Play Console 입력 내용

### 앱 기본 정보
- 앱 이름: **케어캠 - 요양보호사 바디캠**
- 짧은 설명(80자): `요양보호사가 스스로를 지키는 무료 바디캠. 영상은 내 휴대폰에만 저장됩니다.`
- 자세한 설명: [store-listing.md](store-listing.md)
- 카테고리: 도구 (또는 의료)
- 개인정보처리방침 URL: 웹 배포 주소의 `/privacy.html` (예: `https://<배포주소>/privacy.html`)
  웹 배포가 안 되어 있으면 GitHub Pages 등 공개 주소가 필요합니다.
- 개발자 이름: 김장하 (개인)
- 연락처 이메일: jangha0605@gmail.com

### 데이터 보안(Data safety) 양식
| 질문 | 답변 |
| --- | --- |
| 데이터를 수집하거나 공유하나요? | 예(수집) / 공유 아니요 |
| 수집 데이터 | **개인 정보 → 이메일 주소, 이름(닉네임), 사용자 ID(카카오 회원번호)**, **사진(카카오 프로필 사진, 동의 시)** — 계정 관리 목적 |
| 사진·동영상, 오디오 | **수집 안 함** — 기기에서만 처리·저장되고 개발자에게 전송되지 않음(Play 정의상 "수집"에 해당하지 않음) |
| 전송 중 암호화 | 예 (HTTPS) |
| 삭제 요청 방법 | 앱 설정 → 회원 탈퇴 |

### 권한 및 포그라운드 서비스 신고
Play Console → 앱 콘텐츠 → **포그라운드 서비스 권한**
- 유형: `camera`, `microphone`
- 사용 사례 설명(붙여 넣기):
  > 케어캠은 요양보호사가 근무 중 폭언·폭행으로부터 자신을 보호하기 위한 바디캠 앱입니다. 사용자가 "근무 시작" 버튼을 누르면 휴대폰을 몸에 착용한 채 화면을 끈 상태에서도 카메라·마이크 녹화를 계속해야 하므로 포그라운드 서비스를 사용합니다. 녹화 중에는 상시 알림이 표시되며, 사용자가 "근무 종료"를 누르거나 알림의 종료 버튼을 누르면 즉시 중단됩니다.
- 시연 동영상: 근무 시작 → 화면 끄기 → 알림 표시 → 근무 종료 과정을 30초 정도 화면 녹화해 YouTube(일부 공개)에 올리고 링크를 넣습니다.

### 콘텐츠 등급·타깃
- 대상 연령: 18세 이상
- 광고: 없음

## 4. 출시 순서
1. 내부 테스트 트랙에 AAB 업로드 → 본인 휴대폰에서 설치 확인
2. 비공개 테스트(개인 계정이면 12명·14일) → 프로덕션 출시 신청
3. 심사 통과 후 Play 스토어에서 "케어캠" 검색으로 설치 가능
