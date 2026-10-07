<!-- 이 파일은 `npm run docs:patterns` 로 src/patterns/caregiver/verbalAbuseReceived.ts 에서 생성됩니다. 직접 수정하지 마세요. -->
# 고성·폭언 노출

| 항목 | 내용 |
| --- | --- |
| ID | `caregiver.verbalAbuseReceived` |
| 대상 | 요양보호사 |
| 심각도 | 주의 |
| 판정 방식 | 실시간 판정 — 최근 5초 창, 같은 패턴 재기록 간격 30초 |
| 정의 파일 | [`src/patterns/caregiver/verbalAbuseReceived.ts`](../../../src/patterns/caregiver/verbalAbuseReceived.ts) |

## 정의
최근 5초 중 3초 이상 큰 소리(-15 dBFS 이상)이면서 AI가 "고함(shout)"으로 분류하면 고성·폭언 노출로 기록한다. AI 오디오 분석이 꺼져 있으면 더 높은 음량(-10 dBFS) 기준만 사용한다.

## 사용 신호
- 음량(loudnessDb)
- 오디오 분류(shout)

## 판정 임계값
| 이름 | 값 |
| --- | --- |
| `windowSec` | 5 |
| `minSec` | 3 |
| `loudDb` | -15 |
| `loudOnlyDb` | -10 |
| `shoutScore` | 0.3 |

## 근거
일반 대화는 휴대폰 마이크 기준 -30 ~ -20 dBFS이며, 가까운 거리의 고함은 -15 dBFS 이상으로 측정된다.

## 한계 · 오탐 가능성
말의 내용(욕설 여부)은 분석하지 않는다(대화 내용 비저장). TV·청력이 약한 분과의 큰 대화도 잡힐 수 있다.

## 권장 대응
반복되는 경우 감정노동 보호 조치(고객응대근로자 보호, 산업안전보건법 제41조)를 요청하는 근거로 활용한다.

> 이 판정은 휴대폰 센서·AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않습니다.
