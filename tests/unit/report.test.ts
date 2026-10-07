import { describe, expect, it } from 'vitest';
import { buildMonthlyReport, eventsToCsv } from '../../src/analysis/monthlyReport';
import type { DetectedEvent, MinuteBucket } from '../../src/patterns/types';

const DAY = 86_400_000;

describe('monthly report', () => {
  const to = new Date(2026, 9, 31, 23, 0).getTime();
  const from = to - 30 * DAY;
  const minutes: MinuteBucket[] = [];
  const events: DetectedEvent[] = [];
  for (let d = 0; d < 20; d++) {
    const base = new Date(2026, 9, 5 + d, 9, 0).getTime();
    for (let m = 0; m < 480; m++) minutes.push({ t: base + m * 60_000, samples: 60, activeSec: m < 240 ? 45 : 15, personSec: 20, avgDb: -30, peakDb: -20 });
    events.push({ patternId: 'resident.aggression', subject: 'resident', severity: 'high', t: base + 5 * 3600_000, durationSec: 3, score: 0.8 });
    events.push({ patternId: 'caregiver.heavyLifting', subject: 'caregiver', severity: 'low', t: base + 3600_000, durationSec: 4, score: 0.6 });
  }
  const sessions = Array.from({ length: 20 }, (_, d) => ({ start: new Date(2026, 9, 5 + d, 9).getTime(), end: new Date(2026, 9, 5 + d, 17).getTime() }));
  const r = buildMonthlyReport({ events, minutes, sessions, from, to });

  it('summarises recorded time and activity', () => {
    expect(r.recordedHours).toBeCloseTo(160);
    expect(r.daysRecorded).toBe(20);
    expect(r.caregiver.avgShiftHours).toBeCloseTo(8);
    expect(r.caregiver.activeRatio).toBeCloseTo(0.5);
    expect(r.caregiver.activeByHour[9]).toBeCloseTo(0.75);
    expect(r.caregiver.activeByHour[3]).toBeNull();
  });

  it('counts pattern stats with peak hour', () => {
    const agg = r.resident.stats.find((s) => s.pattern.id === 'resident.aggression')!;
    expect(agg.count).toBe(20);
    expect(agg.peakHour).toBe(14);
    expect(r.resident.byHour[14]).toBe(20);
    expect(r.highlights.some((h) => h.includes('공격행동'))).toBe(true);
  });

  it('exports CSV with BOM and Korean headers', () => {
    const csv = eventsToCsv(events.slice(0, 2));
    expect(csv.startsWith('﻿"일시"')).toBe(true);
    expect(csv.split('\n')).toHaveLength(3);
  });

  it('handles an empty month', () => {
    const empty = buildMonthlyReport({ events: [], minutes: [], sessions: [], from, to });
    expect(empty.highlights).toEqual(['아직 분석할 녹화 기록이 없습니다.']);
  });
});
