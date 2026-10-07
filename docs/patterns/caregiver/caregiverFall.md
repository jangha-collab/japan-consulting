<!-- 이 파일은 `npm run docs:patterns` 로 src/patterns/caregiver/caregiverFall.ts 에서 생성됩니다. 직접 수정하지 마세요. -->
# 요양보호사 넘어짐

| 항목 | 내용 |
| --- | --- |
| ID | `caregiver.caregiverFall` |
| 대상 | 요양보호사 |
| 심각도 | 경고 |
| 판정 방식 | 실시간 판정 — 최근 6초 창, 같은 패턴 재기록 간격 30초 |
| 정의 파일 | [`src/patterns/caregiver/caregiverFall.ts`](../../../src/patterns/caregiver/caregiverFall.ts) |

## 정의
가속도가 0에 가깝게 떨어지는 자유낙하 직후 30 m/s² 이상의 충격이 오고, 이후 2초 이상 움직임이 거의 없으면 넘어짐으로 기록한다.

## 사용 신호
- 가속도 최솟값(accelMin)
- 가속도 최댓값(accelPeak)
- 활동량(activity)

## 판정 임계값
| 이름 | 값 |
| --- | --- |
| `freeFall` | 4 |
| `impact` | 30 |
| `stillActivity` | 0.4 |
| `stillSec` | 2 |

## 근거
낙상 감지 웨어러블에서 널리 쓰는 "자유낙하-충격-정지" 3단계 판정 방식이다.

## 한계 · 오탐 가능성
휴대폰만 떨어진 경우에도 같은 형태가 나온다. 영상으로 확인이 필요하다.

## 권장 대응
다친 곳이 있으면 산업재해 신청 근거가 되므로 영상을 보호하고 진료 기록을 남긴다.

> 이 판정은 휴대폰 센서·AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않습니다.
