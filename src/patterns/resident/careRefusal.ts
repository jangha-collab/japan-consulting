import type { RealtimePattern } from '../types';
import { countWhere, isLoud } from '../helpers';

/** 돌봄 거부: 케어를 위해 가까이 있을 때 고성과 밀침이 함께 나타남 */
export const careRefusal: RealtimePattern = {
  kind: 'realtime',
  id: 'resident.careRefusal',
  subject: 'resident',
  name: '돌봄 거부 의심',
  description:
    '최근 10초 중 5초 이상 사람이 가까이 있고(케어 중), 3초 이상 큰 소리(-15 dBFS 이상)가 나며, 중간 세기의 밀침(12 m/s² 이상)이 한 번 이상 있으면 돌봄 거부로 기록한다.',
  signals: ['사람 근접(personNear)', '음량(loudnessDb)', '가속도 변화(accelJerk)'],
  thresholds: { nearSec: 5, loudSec: 3, loudDb: -15, pushJerk: 12 },
  severity: 'medium',
  windowSec: 10,
  cooldownSec: 60,
  rationale: '목욕·식사·기저귀 교체 등 신체 접촉 케어 중 언어적 거부와 밀어냄이 함께 나타나는 것이 돌봄 거부의 전형이다.',
  limitations: '공격행동과 일부 겹칠 수 있다(공격행동은 빠른 팔 동작이 핵심). 소리의 주인은 구분하지 않는다.',
  guidance: '거부가 잦은 케어 종류·시간대를 파악해 접근 방법(설명, 시간 변경, 담당자 변경)을 조정한다.',
  detect({ window }) {
    const t = this.thresholds;
    if (countWhere(window, (s) => s.personNear === true) < t.nearSec) return null;
    if (countWhere(window, (s) => isLoud(s, t.loudDb)) < t.loudSec) return null;
    if (!window.some((s) => (s.accelJerk ?? 0) >= t.pushJerk)) return null;
    return { score: 0.6, durationSec: window.length };
  },
};
