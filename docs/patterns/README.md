<!-- 이 파일은 `npm run docs:patterns` 로 생성됩니다. 직접 수정하지 마세요. -->
# 행동 패턴 정의서

케어캠은 녹화 중 1초마다 휴대폰 센서(가속도)·마이크(음량, AI 소리 분류)·카메라(화면 움직임, AI 자세 추정)에서
**특징값만** 뽑아 아래 패턴 정의에 따라 상황을 자동 기록합니다. 얼굴 인식 등 신원 식별은 하지 않으며,
모든 계산은 휴대폰 안에서 이루어집니다.

패턴 하나당 정의 코드 파일 1개(`src/patterns/<대상>/<이름>.ts`)와 문서 파일 1개(이 폴더)가 짝을 이룹니다.

## 요양보호사 행동 패턴
| 패턴 | ID | 심각도 | 판정 |
| --- | --- | --- | --- |
| [근무 활동량·휴식 구간](./caregiver/workActivity.md) | `caregiver.workActivity` | 정보 | 실시간 |
| [허리 숙임·들어올림 반복](./caregiver/heavyLifting.md) | `caregiver.heavyLifting` | 낮음 | 실시간 |
| [신체 충격(맞음·밀침 의심)](./caregiver/physicalImpact.md) | `caregiver.physicalImpact` | 경고 | 실시간 |
| [요양보호사 넘어짐](./caregiver/caregiverFall.md) | `caregiver.caregiverFall` | 경고 | 실시간 |
| [고성·폭언 노출](./caregiver/verbalAbuseReceived.md) | `caregiver.verbalAbuseReceived` | 주의 | 실시간 |
| [장시간 연속 근무(휴식 부족)](./caregiver/overtimeFatigue.md) | `caregiver.overtimeFatigue` | 주의 | 실시간 |

## 입소자 행동 패턴(이상행동)
| 패턴 | ID | 심각도 | 판정 |
| --- | --- | --- | --- |
| [공격행동(때림·할큄·밀침)](./resident/aggression.md) | `resident.aggression` | 경고 | 실시간 |
| [입소자 낙상 의심](./resident/fallRisk.md) | `resident.fallRisk` | 경고 | 실시간 |
| [초조·배회 행동](./resident/agitation.md) | `resident.agitation` | 주의 | 실시간 |
| [고함·비명·울음](./resident/screaming.md) | `resident.screaming` | 주의 | 실시간 |
| [돌봄 거부 의심](./resident/careRefusal.md) | `resident.careRefusal` | 주의 | 실시간 |
| [일몰증후군(저녁 시간대 이상행동 집중)](./resident/sundowning.md) | `resident.sundowning` | 주의 | 월간 |

## 심각도
- **경고**: 즉시 영상 확인·보호 표시가 필요한 상황(충격, 넘어짐, 공격, 낙상)
- **주의**: 반복되면 근무 환경·케어 계획 조정이 필요한 상황
- **낮음 / 정보**: 업무 강도·휴식 등 추세 파악용 기록

## 새 패턴 추가 방법
1. `src/patterns/<caregiver|resident>/<이름>.ts` 에 `PatternDefinition` 을 작성
2. `src/patterns/index.ts` 의 `PATTERNS` 에 등록
3. `npm run docs:patterns` 로 문서 생성, `tests/unit/patterns.test.ts` 에 테스트 추가
