import type { RealtimePattern } from '../types';
import { audioScore, countWhere, isLoud } from '../helpers';

/** 고함·비명·울음 반복 */
export const screaming: RealtimePattern = {
  kind: 'realtime',
  id: 'resident.screaming',
  subject: 'resident',
  name: '고함·비명·울음',
  description:
    '최근 10초 중 4초 이상 AI가 비명(scream) 또는 울음(crying)으로 분류하거나, 분류기가 없을 때 매우 큰 소리(-8 dBFS 이상)가 이어지면 기록한다.',
  signals: ['오디오 분류(scream, crying)', '음량(loudnessDb)'],
  thresholds: { windowSec: 10, minSec: 4, score: 0.4, loudOnlyDb: -8 },
  severity: 'medium',
  windowSec: 10,
  cooldownSec: 60,
  rationale: '반복적 고함·비명은 통증, 섬망, 치매 BPSD의 언어적 초조 행동 지표다.',
  limitations: '보호사 본인 목소리, TV 소리도 포함될 수 있다. 화자 구분은 하지 않는다.',
  guidance: '통증·배변·수면 문제 등 원인 확인을 위해 간호팀에 시간대와 함께 공유한다.',
  detect({ window }) {
    const t = this.thresholds;
    const hasClassifier = window.some((s) => s.audio !== undefined);
    const hits = countWhere(window, (s) =>
      hasClassifier ? audioScore(s, 'scream', 'crying') >= t.score : isLoud(s, t.loudOnlyDb),
    );
    if (hits < t.minSec) return null;
    return { score: hits / window.length, durationSec: hits };
  },
};
