import type { RealtimePattern } from '../types';
import { countWhere } from '../helpers';

/** 초조·배회: 보호사는 가만히 있는데 화면 속 사람이 5분 이상 계속 움직이는 상태 */
export const agitation: RealtimePattern = {
  kind: 'realtime',
  id: 'resident.agitation',
  subject: 'resident',
  name: '초조·배회 행동',
  description:
    '최근 5분 중 절반 이상 사람이 화면에 보이고, 그중 60% 이상의 시간 동안 화면 움직임이 큰데(변화 픽셀 15% 이상) 요양보호사 본인은 거의 움직이지 않았다면 초조·배회 행동으로 기록한다.',
  signals: ['사람 감지(personVisible)', '화면 움직임(frameMotion)', '보호사 활동량(activity)'],
  thresholds: { windowSec: 300, visibleRatio: 0.5, motion: 0.15, motionRatio: 0.6, caregiverStill: 0.5 },
  severity: 'medium',
  windowSec: 300,
  cooldownSec: 600,
  rationale:
    '카메라가 고정된 상태(보호사 정지)에서의 화면 움직임은 상대방의 움직임이다. 지속적 서성임·안절부절은 치매 BPSD의 초조(agitation) 지표다.',
  limitations: '다른 사람이 여러 명 지나다니는 공용 공간에서는 과대 집계될 수 있다.',
  guidance: '자주 나타나는 시간대를 기록해 배회 예방(동행 산책, 환경 조정) 계획에 활용한다.',
  detect({ window }) {
    const t = this.thresholds;
    if (window.length < t.windowSec) return null;
    const visible = window.filter((s) => s.personVisible);
    if (visible.length < window.length * t.visibleRatio) return null;
    const moving = countWhere(
      visible,
      (s) => (s.frameMotion ?? 0) >= t.motion && (s.activity === undefined || s.activity < t.caregiverStill),
    );
    const ratio = moving / visible.length;
    if (ratio < t.motionRatio) return null;
    return { score: ratio, durationSec: window.length, note: `움직임 비율 ${Math.round(ratio * 100)}%` };
  },
};
