import { describe, expect, it } from 'vitest';
import { analyzeMotion, parseMotion, toSegmentRec } from '../../src/storage/nativeVideoStore';
import { selectExpired } from '../../src/storage/retention';
import { T0, samples } from './helpers';

describe('native background recording import', () => {
  it('parses motion jsonl, skipping a truncated last line', () => {
    const text = [
      JSON.stringify({ t: T0 + 1000, activity: 0.1 }),
      JSON.stringify({ t: T0, activity: 0.2 }),
      '',
      '{"t": 123, "activ', // 앱 종료로 잘린 줄
    ].join('\n');
    const out = parseMotion(text);
    expect(out.map((s) => s.t)).toEqual([T0, T0 + 1000]);
  });

  it('runs the same pattern engine on recorded motion', () => {
    const motion = samples(20, { activity: 1, accelPeak: 11, accelMin: 9, accelJerk: 3, pitchDeg: 10 }, (i) =>
      i === 5 ? { accelJerk: 40 } : {},
    );
    const { events, minutes } = analyzeMotion(motion, T0);
    expect(events.map((e) => e.patternId)).toContain('caregiver.physicalImpact');
    expect(minutes.reduce((a, m) => a + m.samples, 0)).toBe(20);
  });

  it('uses earlier events of the same shift (overtime check across segments)', () => {
    const start = T0;
    const later = samples(1, { activity: 1 }, undefined, start + 4.5 * 3600_000);
    const rest = { patternId: 'caregiver.workActivity', subject: 'caregiver' as const, severity: 'info' as const, t: start + 3 * 3600_000, durationSec: 600, score: 1 };
    expect(analyzeMotion(later, start, [rest]).events.some((e) => e.patternId === 'caregiver.overtimeFatigue')).toBe(false);
    expect(analyzeMotion(later, start, []).events.some((e) => e.patternId === 'caregiver.overtimeFatigue')).toBe(true);
  });

  it('maps native segments to library records that auto-delete like web ones', () => {
    const rec = toSegmentRec({ id: 'n_1', sessionId: 's_1', start: T0, end: T0 + 300_000, size: 10, finalized: true, mime: 'video/mp4', path: '/data/x.mp4', motionPath: null });
    expect(rec).toMatchObject({ source: 'native', path: '/data/x.mp4', protected: false, finalized: true });
    expect(selectExpired([rec], 1, T0 + 2 * 86_400_000)).toHaveLength(1);
    expect(selectExpired([{ ...rec, protected: true }], 1, T0 + 2 * 86_400_000)).toHaveLength(0);
  });
});
