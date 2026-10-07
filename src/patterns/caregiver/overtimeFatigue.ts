import type { RealtimePattern } from '../types';

/** 장시간 연속 근무: 4시간 동안 10분 이상의 휴식(정지) 구간이 한 번도 없을 때 */
export const overtimeFatigue: RealtimePattern = {
  kind: 'realtime',
  id: 'caregiver.overtimeFatigue',
  subject: 'caregiver',
  name: '장시간 연속 근무(휴식 부족)',
  description:
    '근무(녹화) 시작 후 4시간 이상 지났는데 최근 4시간 동안 "휴식 구간"이 한 번도 감지되지 않으면 휴식 부족으로 기록한다. 이후 1시간마다 다시 확인한다.',
  signals: ['근무 경과 시간', '휴식 구간 이벤트(caregiver.workActivity)'],
  thresholds: { continuousHours: 4 },
  severity: 'medium',
  windowSec: 1,
  cooldownSec: 3600,
  rationale: '근로기준법 제54조: 4시간 근로 시 30분 이상의 휴게시간을 근로시간 도중에 주어야 한다.',
  limitations: '실제 휴게시간에도 계속 움직였다면 휴식으로 잡히지 않는다.',
  guidance: '휴게시간이 보장되지 않는 날이 반복되면 근무 기록과 함께 시설·노동청 상담에 활용한다.',
  detect({ now, sessionStart, sessionEvents }) {
    const limitMs = this.thresholds.continuousHours * 3600_000;
    if (now - sessionStart < limitMs) return null;
    const restedRecently = sessionEvents.some(
      (e) => e.patternId === 'caregiver.workActivity' && e.t + e.durationSec * 1000 >= now - limitMs,
    );
    if (restedRecently) return null;
    const hours = (now - sessionStart) / 3600_000;
    return { score: Math.min(1, hours / 8), durationSec: 0, note: `${hours.toFixed(1)}시간째 휴식 미감지` };
  },
};
