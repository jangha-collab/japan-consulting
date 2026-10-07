import type { RealtimePattern } from '../types';
import { audioScore, countWhere, isLoud } from '../helpers';

/** 고성·폭언 노출: 큰 소리의 고함이 몇 초간 이어지는 상황 */
export const verbalAbuseReceived: RealtimePattern = {
  kind: 'realtime',
  id: 'caregiver.verbalAbuseReceived',
  subject: 'caregiver',
  name: '고성·폭언 노출',
  description:
    '최근 5초 중 3초 이상 큰 소리(-15 dBFS 이상)이면서 AI가 "고함(shout)"으로 분류하면 고성·폭언 노출로 기록한다. AI 오디오 분석이 꺼져 있으면 더 높은 음량(-10 dBFS) 기준만 사용한다.',
  signals: ['음량(loudnessDb)', '오디오 분류(shout)'],
  thresholds: { windowSec: 5, minSec: 3, loudDb: -15, loudOnlyDb: -10, shoutScore: 0.3 },
  severity: 'medium',
  windowSec: 5,
  cooldownSec: 30,
  rationale: '일반 대화는 휴대폰 마이크 기준 -30 ~ -20 dBFS이며, 가까운 거리의 고함은 -15 dBFS 이상으로 측정된다.',
  limitations: '말의 내용(욕설 여부)은 분석하지 않는다(대화 내용 비저장). TV·청력이 약한 분과의 큰 대화도 잡힐 수 있다.',
  guidance: '반복되는 경우 감정노동 보호 조치(고객응대근로자 보호, 산업안전보건법 제41조)를 요청하는 근거로 활용한다.',
  detect({ window }) {
    const t = this.thresholds;
    const hasClassifier = window.some((s) => s.audio !== undefined);
    const hits = countWhere(window, (s) =>
      hasClassifier
        ? isLoud(s, t.loudDb) && audioScore(s, 'shout', 'scream') >= t.shoutScore
        : isLoud(s, t.loudOnlyDb),
    );
    if (hits < t.minSec) return null;
    return { score: hits / window.length, durationSec: hits, note: hasClassifier ? '고함 분류' : '고음량' };
  },
};
