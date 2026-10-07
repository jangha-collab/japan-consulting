import type { AggregatePattern } from '../types';

const EVENING_START = 16;
const EVENING_END = 22;

function isEvening(t: number): boolean {
  const h = new Date(t).getHours();
  return h >= EVENING_START && h < EVENING_END;
}

/** 일몰증후군: 오후 4시~밤 10시에 입소자 이상행동이 다른 시간대보다 뚜렷하게 많음 */
export const sundowning: AggregatePattern = {
  kind: 'aggregate',
  id: 'resident.sundowning',
  subject: 'resident',
  name: '일몰증후군(저녁 시간대 이상행동 집중)',
  description:
    '한 달 동안의 입소자 이상행동(공격, 초조·배회, 고함, 돌봄 거부)을 녹화 시간 1시간당 발생률로 바꿔, 오후 4시~밤 10시 발생률이 나머지 시간대의 2배 이상이면 일몰증후군 패턴으로 판정한다. 녹화가 7일 이상, 저녁 시간대 녹화가 3시간 이상일 때만 판정한다.',
  signals: ['입소자 이벤트 시각', '분 단위 녹화 기록'],
  thresholds: { ratio: 2, minDays: 7, minEveningHours: 3, minEvents: 5 },
  severity: 'medium',
  rationale: '일몰증후군(sundowning)은 치매 환자에게 해 질 무렵부터 혼란·초조·공격성이 증가하는 잘 알려진 현상이다.',
  limitations: '근무 시간대가 한쪽에 몰려 있으면 비교가 어렵다. 발생률 비교이므로 표본이 적으면 판정하지 않는다.',
  guidance: '저녁 시간대 조명 밝기 유지, 낮 활동 늘리기, 저녁 케어 인력 보강 등을 간호팀과 논의한다.',
  evaluate({ events, minutes }) {
    const t = this.thresholds;
    const days = new Set(minutes.map((m) => new Date(m.t).toDateString())).size;
    if (days < t.minDays) return null;
    let eveningMin = 0;
    let otherMin = 0;
    for (const m of minutes) (isEvening(m.t) ? (eveningMin += 1) : (otherMin += 1));
    if (eveningMin < t.minEveningHours * 60 || otherMin < 60) return null;
    const behaviours = events.filter((e) => e.subject === 'resident' && e.patternId !== 'resident.fallRisk');
    if (behaviours.length < t.minEvents) return null;
    const evening = behaviours.filter((e) => isEvening(e.t)).length;
    const eveningRate = evening / (eveningMin / 60);
    const otherRate = (behaviours.length - evening) / (otherMin / 60);
    const ratio = otherRate === 0 ? (eveningRate > 0 ? Infinity : 0) : eveningRate / otherRate;
    if (ratio < t.ratio) return null;
    return {
      score: Math.min(1, ratio / 4),
      summary: `저녁(16~22시) 이상행동 ${eveningRate.toFixed(2)}건/시간, 그 외 ${otherRate.toFixed(2)}건/시간 (${
        Number.isFinite(ratio) ? ratio.toFixed(1) + '배' : '그 외 시간 0건'
      })`,
    };
  },
};
