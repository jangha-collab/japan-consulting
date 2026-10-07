import type { RealtimePattern } from '../types';
import { countWhere } from '../helpers';

/** 근무 활동량·휴식 패턴: 10분 이상 몸의 움직임이 거의 없는 구간을 '휴식/정지'로 기록한다. */
export const workActivity: RealtimePattern = {
  kind: 'realtime',
  id: 'caregiver.workActivity',
  subject: 'caregiver',
  name: '근무 활동량·휴식 구간',
  description:
    '가속도 센서의 흔들림(표준편차)으로 근무 중 활동/정지 상태를 판정한다. 10분 동안 90% 이상 정지 상태면 휴식(정지) 구간 1건으로 기록하고, 월간 리포트에서는 분 단위 활동 비율로 시간대별 업무 강도를 보여준다.',
  signals: ['가속도 표준편차(activity)'],
  thresholds: { windowSec: 600, restActivity: 0.3, restRatio: 0.9, minCoverage: 0.8 },
  severity: 'info',
  windowSec: 600,
  cooldownSec: 600,
  rationale:
    '걷기·이동 보조 시 가속도 표준편차는 보통 1 m/s² 이상, 앉아 있거나 서서 대기할 때는 0.3 m/s² 미만이다.',
  limitations:
    '휴대폰을 책상에 내려놓으면 휴식으로 오인된다. 가슴/어깨에 고정 착용했을 때만 의미가 있다.',
  guidance: '휴식 구간이 거의 없는 날이 반복되면 근무표 조정·휴게시간 보장을 요청하는 근거로 활용한다.',
  detect({ window }) {
    const t = this.thresholds;
    const withAccel = window.filter((s) => s.activity !== undefined);
    if (window.length < t.windowSec || withAccel.length < t.windowSec * t.minCoverage) return null;
    const rest = countWhere(withAccel, (s) => (s.activity ?? 0) < t.restActivity);
    const ratio = rest / withAccel.length;
    if (ratio < t.restRatio) return null;
    return { score: ratio, durationSec: window.length, note: '정지/휴식 구간' };
  },
};
