import { describe, expect, it } from 'vitest';
import { AnalysisEngine } from '../../src/analysis/engine';
import type { DetectedEvent, MinuteBucket } from '../../src/patterns/types';
import { T0, samples } from './helpers';

describe('AnalysisEngine', () => {
  it('fires events and respects cooldown', () => {
    const events: DetectedEvent[] = [];
    const engine = new AnalysisEngine(T0, (e) => events.push(e));
    for (const s of samples(15, { accelJerk: 40, activity: 2 })) engine.push(s);
    const impacts = events.filter((e) => e.patternId === 'caregiver.physicalImpact');
    // 쿨다운 10초 → 15초 동안 2건
    expect(impacts).toHaveLength(2);
    expect(impacts[0].severity).toBe('high');
  });

  it('aggregates samples into minute buckets', () => {
    const minutes: MinuteBucket[] = [];
    const engine = new AnalysisEngine(T0, () => {}, (m) => minutes.push(m));
    for (const s of samples(130, { activity: 1, loudnessDb: -30 }, (i) => ({ personVisible: i % 2 === 0 }))) engine.push(s);
    engine.flush();
    expect(minutes.map((m) => m.samples)).toEqual([60, 60, 10]);
    expect(minutes[0]).toMatchObject({ activeSec: 60, personSec: 30, avgDb: -30, peakDb: -30 });
  });
});
