<!-- 이 파일은 `npm run docs:patterns` 로 src/patterns/resident/agitation.ts 에서 생성됩니다. 직접 수정하지 마세요. -->
# 초조·배회 행동

| 항목 | 내용 |
| --- | --- |
| ID | `resident.agitation` |
| 대상 | 입소자 |
| 심각도 | 주의 |
| 판정 방식 | 실시간 판정 — 최근 300초 창, 같은 패턴 재기록 간격 600초 |
| 정의 파일 | [`src/patterns/resident/agitation.ts`](../../../src/patterns/resident/agitation.ts) |

## 정의
최근 5분 중 절반 이상 사람이 화면에 보이고, 그중 60% 이상의 시간 동안 화면 움직임이 큰데(변화 픽셀 15% 이상) 요양보호사 본인은 거의 움직이지 않았다면 초조·배회 행동으로 기록한다.

## 사용 신호
- 사람 감지(personVisible)
- 화면 움직임(frameMotion)
- 보호사 활동량(activity)

## 판정 임계값
| 이름 | 값 |
| --- | --- |
| `windowSec` | 300 |
| `visibleRatio` | 0.5 |
| `motion` | 0.15 |
| `motionRatio` | 0.6 |
| `caregiverStill` | 0.5 |

## 근거
카메라가 고정된 상태(보호사 정지)에서의 화면 움직임은 상대방의 움직임이다. 지속적 서성임·안절부절은 치매 BPSD의 초조(agitation) 지표다.

## 한계 · 오탐 가능성
다른 사람이 여러 명 지나다니는 공용 공간에서는 과대 집계될 수 있다.

## 권장 대응
자주 나타나는 시간대를 기록해 배회 예방(동행 산책, 환경 조정) 계획에 활용한다.

> 이 판정은 휴대폰 센서·AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않습니다.
