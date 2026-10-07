import type { RealtimePattern } from '../types';
import { tailRun } from '../helpers';

/** 낙상: 서 있던(또는 앉아 있던) 사람이 10초 안에 누운 자세로 바뀌어 유지되는 경우 */
export const fallRisk: RealtimePattern = {
  kind: 'realtime',
  id: 'resident.fallRisk',
  subject: 'resident',
  name: '입소자 낙상 의심',
  description:
    '최근 10초 안에 몸통이 세워진 상태로 보였던 사람이 갑자기 누운 자세(몸통이 수평에서 30° 이내)로 바뀌어 3초 이상 유지되면 낙상 의심으로 기록한다.',
  signals: ['사람 감지(personVisible)', '누운 자세(personLying)'],
  thresholds: { lyingSec: 3 },
  severity: 'high',
  windowSec: 10,
  cooldownSec: 60,
  rationale: '침대에 이미 누워 있는 경우를 제외하기 위해 "선 자세 → 누운 자세" 전환만 낙상 후보로 본다.',
  limitations:
    '침대에 스스로 눕는 동작, 카메라 각도 변화(보호사가 몸을 숙임)로도 전환이 생길 수 있다. 바닥 위치는 판단하지 않는다.',
  guidance: '즉시 상태를 확인하고 낙상 보고서를 작성한다. 반복 시간대가 있다면 낙상 예방 계획에 반영한다.',
  detect({ window }) {
    const lying = tailRun(window, (s) => s.personVisible === true && s.personLying === true);
    if (lying < this.thresholds.lyingSec) return null;
    const before = window.slice(0, window.length - lying);
    const wasUpright = before.some((s) => s.personVisible === true && s.personLying === false);
    if (!wasUpright) return null;
    return { score: 0.8, durationSec: lying, note: '선 자세 → 누운 자세 전환' };
  },
};
