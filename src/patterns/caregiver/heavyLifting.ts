import type { RealtimePattern } from '../types';
import { tailRun } from '../helpers';

/** 허리 숙임·들어올림: 상체를 크게 숙인 자세가 일정 시간 유지된 뒤 다시 펴지면 1회로 센다. */
export const heavyLifting: RealtimePattern = {
  kind: 'realtime',
  id: 'caregiver.heavyLifting',
  subject: 'caregiver',
  name: '허리 숙임·들어올림 반복',
  description:
    '가슴에 착용한 휴대폰이 45° 이상 앞으로 기울어진 상태가 3초 이상 이어진 뒤 다시 바로 서면 "숙임 1회"로 기록한다. 이승·체위변경·목욕 보조 등 요통 위험 동작의 빈도를 시간대별로 보여준다.',
  signals: ['휴대폰 기울기(pitchDeg)'],
  thresholds: { bendDeg: 45, uprightDeg: 25, minHoldSec: 3 },
  severity: 'low',
  windowSec: 30,
  cooldownSec: 3,
  rationale: '산업안전보건 기준상 상체 45° 이상 굴곡 반복은 근골격계 부담작업의 대표 요인이다.',
  limitations: '휴대폰 착용 위치가 바뀌면 각도가 달라진다. 의자에 기대 앉은 자세도 기울기로 잡힐 수 있다.',
  guidance: '시간당 숙임 횟수가 많은 시간대에는 2인 1조 이승, 리프트 사용 등을 요청한다.',
  detect({ window }) {
    const t = this.thresholds;
    const n = window.length;
    if (n < t.minHoldSec + 1) return null;
    const latest = window[n - 1];
    if (latest.pitchDeg === undefined || latest.pitchDeg > t.uprightDeg) return null;
    // 방금 바로 섰고, 그 직전까지 숙인 자세가 이어졌는지 확인
    const before = window.slice(0, n - 1);
    const held = tailRun(before, (s) => (s.pitchDeg ?? 0) >= t.bendDeg);
    if (held < t.minHoldSec) return null;
    const maxDeg = Math.max(...before.slice(-held).map((s) => s.pitchDeg ?? 0));
    return { score: Math.min(1, maxDeg / 90), durationSec: held, note: `최대 ${Math.round(maxDeg)}° 숙임` };
  },
};
