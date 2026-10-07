import type { RealtimePattern } from '../types';
import { countWhere, isLoud } from '../helpers';

/** 공격행동: 가까이 있는 사람의 빠른 팔 동작 + 동시에 충격 또는 고성 */
export const aggression: RealtimePattern = {
  kind: 'realtime',
  id: 'resident.aggression',
  subject: 'resident',
  name: '공격행동(때림·할큄·밀침)',
  description:
    '카메라 가까이 있는 사람의 손목이 빠르게(어깨 폭의 1.5배/초 이상) 움직이고, 3초 안에 요양보호사 몸에 충격(15 m/s² 이상)이나 큰 소리가 함께 발생하면 공격행동으로 기록한다.',
  signals: ['사람 근접(personNear)', '손목 속도(armSpeed)', '가속도 변화(accelJerk)', '음량(loudnessDb)'],
  thresholds: { armSpeed: 1.5, jerk: 15, loudDb: -15 },
  severity: 'high',
  windowSec: 3,
  cooldownSec: 15,
  rationale:
    '치매 노인의 BPSD(행동·심리증상) 중 신체적 공격은 근거리에서의 빠른 팔 동작과 접촉 충격이 동시에 나타난다는 점을 이용한다.',
  limitations: '빠른 손 흔들기, 박수, 보호사 본인의 손이 화면에 잡힌 경우 오탐이 있을 수 있다.',
  guidance:
    '영상을 보호하고 시설에 보고한다. 반복 시간대·상황(식사, 기저귀 교체 등)을 간호팀과 공유해 케어 계획(2인 케어 등)을 조정한다.',
  detect({ window }) {
    const t = this.thresholds;
    const swing = window.some((s) => s.personNear && (s.armSpeed ?? 0) >= t.armSpeed);
    if (!swing) return null;
    const impact = window.some((s) => (s.accelJerk ?? 0) >= t.jerk);
    const loud = countWhere(window, (s) => isLoud(s, t.loudDb)) > 0;
    if (!impact && !loud) return null;
    const maxArm = Math.max(...window.map((s) => s.armSpeed ?? 0));
    return {
      score: Math.min(1, (impact ? 0.6 : 0.3) + maxArm / 10),
      durationSec: window.length,
      note: impact ? '빠른 팔 동작 + 신체 충격' : '빠른 팔 동작 + 고성',
    };
  },
};
