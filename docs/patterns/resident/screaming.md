<!-- 이 파일은 `npm run docs:patterns` 로 src/patterns/resident/screaming.ts 에서 생성됩니다. 직접 수정하지 마세요. -->
# 고함·비명·울음

| 항목 | 내용 |
| --- | --- |
| ID | `resident.screaming` |
| 대상 | 입소자 |
| 심각도 | 주의 |
| 판정 방식 | 실시간 판정 — 최근 10초 창, 같은 패턴 재기록 간격 60초 |
| 정의 파일 | [`src/patterns/resident/screaming.ts`](../../../src/patterns/resident/screaming.ts) |

## 정의
최근 10초 중 4초 이상 AI가 비명(scream) 또는 울음(crying)으로 분류하거나, 분류기가 없을 때 매우 큰 소리(-8 dBFS 이상)가 이어지면 기록한다.

## 사용 신호
- 오디오 분류(scream, crying)
- 음량(loudnessDb)

## 판정 임계값
| 이름 | 값 |
| --- | --- |
| `windowSec` | 10 |
| `minSec` | 4 |
| `score` | 0.4 |
| `loudOnlyDb` | -8 |

## 근거
반복적 고함·비명은 통증, 섬망, 치매 BPSD의 언어적 초조 행동 지표다.

## 한계 · 오탐 가능성
보호사 본인 목소리, TV 소리도 포함될 수 있다. 화자 구분은 하지 않는다.

## 권장 대응
통증·배변·수면 문제 등 원인 확인을 위해 간호팀에 시간대와 함께 공유한다.

> 이 판정은 휴대폰 센서·AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않습니다.
