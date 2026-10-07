import type { RealtimePattern } from '../types';
import { tailRun } from '../helpers';

/** 요양보호사 본인 넘어짐: 자유낙하(가속도≈0) → 큰 충격 → 움직임 없음 순서 */
export const caregiverFall: RealtimePattern = {
  kind: 'realtime',
  id: 'caregiver.caregiverFall',
  subject: 'caregiver',
  name: '요양보호사 넘어짐',
  description:
    '가속도가 0에 가깝게 떨어지는 자유낙하 직후 30 m/s² 이상의 충격이 오고, 이후 2초 이상 움직임이 거의 없으면 넘어짐으로 기록한다.',
  signals: ['가속도 최솟값(accelMin)', '가속도 최댓값(accelPeak)', '활동량(activity)'],
  thresholds: { freeFall: 4, impact: 30, stillActivity: 0.4, stillSec: 2 },
  severity: 'high',
  windowSec: 6,
  cooldownSec: 30,
  rationale: '낙상 감지 웨어러블에서 널리 쓰는 "자유낙하-충격-정지" 3단계 판정 방식이다.',
  limitations: '휴대폰만 떨어진 경우에도 같은 형태가 나온다. 영상으로 확인이 필요하다.',
  guidance: '다친 곳이 있으면 산업재해 신청 근거가 되므로 영상을 보호하고 진료 기록을 남긴다.',
  detect({ window }) {
    const t = this.thresholds;
    const still = tailRun(window, (s) => s.activity !== undefined && s.activity < t.stillActivity);
    if (still < t.stillSec) return null;
    const before = window.slice(0, window.length - still);
    const impactIdx = before.findLastIndex((s) => (s.accelPeak ?? 0) >= t.impact);
    if (impactIdx < 0) return null;
    const freeFall = before.slice(Math.max(0, impactIdx - 2), impactIdx + 1).some((s) => (s.accelMin ?? 99) <= t.freeFall);
    if (!freeFall) return null;
    return { score: 0.9, durationSec: window.length - impactIdx, note: '자유낙하 후 충격·정지' };
  },
};
