<!-- 이 파일은 `npm run docs:patterns` 로 src/patterns/caregiver/overtimeFatigue.ts 에서 생성됩니다. 직접 수정하지 마세요. -->
# 장시간 연속 근무(휴식 부족)

| 항목 | 내용 |
| --- | --- |
| ID | `caregiver.overtimeFatigue` |
| 대상 | 요양보호사 |
| 심각도 | 주의 |
| 판정 방식 | 실시간 판정 — 최근 1초 창, 같은 패턴 재기록 간격 3600초 |
| 정의 파일 | [`src/patterns/caregiver/overtimeFatigue.ts`](../../../src/patterns/caregiver/overtimeFatigue.ts) |

## 정의
근무(녹화) 시작 후 4시간 이상 지났는데 최근 4시간 동안 "휴식 구간"이 한 번도 감지되지 않으면 휴식 부족으로 기록한다. 이후 1시간마다 다시 확인한다.

## 사용 신호
- 근무 경과 시간
- 휴식 구간 이벤트(caregiver.workActivity)

## 판정 임계값
| 이름 | 값 |
| --- | --- |
| `continuousHours` | 4 |

## 근거
근로기준법 제54조: 4시간 근로 시 30분 이상의 휴게시간을 근로시간 도중에 주어야 한다.

## 한계 · 오탐 가능성
실제 휴게시간에도 계속 움직였다면 휴식으로 잡히지 않는다.

## 권장 대응
휴게시간이 보장되지 않는 날이 반복되면 근무 기록과 함께 시설·노동청 상담에 활용한다.

> 이 판정은 휴대폰 센서·AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않습니다.
