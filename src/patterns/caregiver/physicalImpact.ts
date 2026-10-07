import type { RealtimePattern } from '../types';
import { last } from '../helpers';

/** 갑작스런 충격: 맞거나 밀쳐질 때처럼 몸에 순간적인 큰 가속도 변화가 생긴 경우 */
export const physicalImpact: RealtimePattern = {
  kind: 'realtime',
  id: 'caregiver.physicalImpact',
  subject: 'caregiver',
  name: '신체 충격(맞음·밀침 의심)',
  description:
    '가속도 크기가 순간적으로 25 m/s² 이상 변하는 충격을 "맞음·밀침 의심"으로 기록한다. 같은 시각의 영상을 바로 확인할 수 있도록 증거 후보로 표시된다.',
  signals: ['가속도 변화량(accelJerk)'],
  thresholds: { jerk: 25 },
  severity: 'high',
  windowSec: 1,
  cooldownSec: 10,
  rationale: '일상 보행의 가속도 변화는 10 m/s² 안팎이며, 타격·밀침·부딪힘은 순간적으로 20~40 m/s²를 넘는다.',
  limitations: '휴대폰을 떨어뜨리거나 문에 부딪혀도 기록된다. 반드시 영상으로 확인해야 한다.',
  guidance: '해당 영상을 "보호" 표시해 자동삭제에서 제외하고, 시설 책임자에게 보고·기록한다.',
  detect({ window }) {
    const s = last(window);
    if (!s || s.accelJerk === undefined || s.accelJerk < this.thresholds.jerk) return null;
    return { score: Math.min(1, s.accelJerk / 50), durationSec: 1, note: `충격 ${s.accelJerk.toFixed(1)} m/s²` };
  },
};
