import { describe, expect, it } from 'vitest';
import { PATTERNS } from '../../src/patterns';
import { workActivity } from '../../src/patterns/caregiver/workActivity';
import { heavyLifting } from '../../src/patterns/caregiver/heavyLifting';
import { physicalImpact } from '../../src/patterns/caregiver/physicalImpact';
import { caregiverFall } from '../../src/patterns/caregiver/caregiverFall';
import { verbalAbuseReceived } from '../../src/patterns/caregiver/verbalAbuseReceived';
import { overtimeFatigue } from '../../src/patterns/caregiver/overtimeFatigue';
import { aggression } from '../../src/patterns/resident/aggression';
import { fallRisk } from '../../src/patterns/resident/fallRisk';
import { agitation } from '../../src/patterns/resident/agitation';
import { screaming } from '../../src/patterns/resident/screaming';
import { careRefusal } from '../../src/patterns/resident/careRefusal';
import { sundowning } from '../../src/patterns/resident/sundowning';
import type { DetectedEvent, MinuteBucket } from '../../src/patterns/types';
import { T0, ctx, samples } from './helpers';

describe('registry', () => {
  it('has unique ids and one file per pattern subject folder', () => {
    const ids = PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PATTERNS) expect(p.id.startsWith(p.subject + '.')).toBe(true);
    expect(PATTERNS.filter((p) => p.subject === 'caregiver')).toHaveLength(6);
    expect(PATTERNS.filter((p) => p.subject === 'resident')).toHaveLength(6);
  });
});

describe('caregiver patterns', () => {
  it('workActivity detects a 10-minute rest, not active work', () => {
    expect(workActivity.detect(ctx(samples(600, { activity: 0.1 })))).not.toBeNull();
    expect(workActivity.detect(ctx(samples(600, { activity: 1.2 })))).toBeNull();
    expect(workActivity.detect(ctx(samples(300, { activity: 0.1 })))).toBeNull();
    // 센서 데이터가 없으면 판정하지 않음
    expect(workActivity.detect(ctx(samples(600)))).toBeNull();
  });

  it('heavyLifting counts a sustained bend followed by standing up', () => {
    const bend = samples(6, {}, (i) => ({ pitchDeg: i < 5 ? 60 : 10 }));
    expect(heavyLifting.detect(ctx(bend))).toMatchObject({ durationSec: 5 });
    const short = samples(4, {}, (i) => ({ pitchDeg: i < 2 ? 60 : 10 }));
    expect(heavyLifting.detect(ctx(short))).toBeNull();
    const stillBent = samples(6, { pitchDeg: 60 });
    expect(heavyLifting.detect(ctx(stillBent))).toBeNull();
  });

  it('physicalImpact fires on a large jerk only', () => {
    expect(physicalImpact.detect(ctx(samples(1, { accelJerk: 30 })))).not.toBeNull();
    expect(physicalImpact.detect(ctx(samples(1, { accelJerk: 8 })))).toBeNull();
  });

  it('caregiverFall needs free fall, impact and stillness', () => {
    const fall = samples(6, { activity: 2, accelMin: 9, accelPeak: 11 }, (i) =>
      i === 1 ? { accelMin: 1 } : i === 2 ? { accelPeak: 35 } : i >= 3 ? { activity: 0.1 } : {},
    );
    expect(caregiverFall.detect(ctx(fall))).not.toBeNull();
    const bump = samples(6, { activity: 2, accelMin: 9, accelPeak: 11 }, (i) =>
      i === 2 ? { accelPeak: 35 } : i >= 3 ? { activity: 0.1 } : {},
    );
    expect(caregiverFall.detect(ctx(bump))).toBeNull();
  });

  it('verbalAbuseReceived uses classifier when present, loudness otherwise', () => {
    const shout = samples(5, { loudnessDb: -12, audio: { shout: 0.6 } });
    expect(verbalAbuseReceived.detect(ctx(shout))).not.toBeNull();
    const loudSpeech = samples(5, { loudnessDb: -12, audio: { shout: 0.05 } });
    expect(verbalAbuseReceived.detect(ctx(loudSpeech))).toBeNull();
    expect(verbalAbuseReceived.detect(ctx(samples(5, { loudnessDb: -5 })))).not.toBeNull();
    expect(verbalAbuseReceived.detect(ctx(samples(5, { loudnessDb: -25 })))).toBeNull();
  });

  it('overtimeFatigue fires after 4h without a rest event', () => {
    const now = T0 + 4.5 * 3600_000;
    const w = samples(1, {}, undefined, now - 1000);
    expect(overtimeFatigue.detect({ window: w, now, sessionStart: T0, sessionEvents: [] })).not.toBeNull();
    const rest: DetectedEvent = { patternId: 'caregiver.workActivity', subject: 'caregiver', severity: 'info', t: T0 + 2 * 3600_000, durationSec: 600, score: 1 };
    expect(overtimeFatigue.detect({ window: w, now, sessionStart: T0, sessionEvents: [rest] })).toBeNull();
    expect(overtimeFatigue.detect({ window: w, now: T0 + 3600_000, sessionStart: T0, sessionEvents: [] })).toBeNull();
  });
});

describe('resident patterns', () => {
  it('aggression requires near fast arm plus impact or shout', () => {
    const hit = samples(3, { personVisible: true, personNear: true }, (i) => (i === 1 ? { armSpeed: 2.5, accelJerk: 20 } : {}));
    expect(aggression.detect(ctx(hit))).toMatchObject({ note: '빠른 팔 동작 + 신체 충격' });
    const wave = samples(3, { personVisible: true, personNear: true, armSpeed: 2.5 });
    expect(aggression.detect(ctx(wave))).toBeNull();
    const far = samples(3, { personVisible: true, personNear: false, armSpeed: 3, accelJerk: 20 });
    expect(aggression.detect(ctx(far))).toBeNull();
  });

  it('fallRisk needs an upright → lying transition', () => {
    const fall = samples(10, { personVisible: true }, (i) => ({ personLying: i >= 6 }));
    expect(fallRisk.detect(ctx(fall))).not.toBeNull();
    const inBed = samples(10, { personVisible: true, personLying: true });
    expect(fallRisk.detect(ctx(inBed))).toBeNull();
  });

  it('agitation needs sustained motion while caregiver is still', () => {
    const pacing = samples(300, { personVisible: true, frameMotion: 0.3, activity: 0.1 });
    expect(agitation.detect(ctx(pacing))).not.toBeNull();
    const walkingCaregiver = samples(300, { personVisible: true, frameMotion: 0.3, activity: 1.5 });
    expect(agitation.detect(ctx(walkingCaregiver))).toBeNull();
    const nobody = samples(300, { personVisible: false, frameMotion: 0.3, activity: 0.1 });
    expect(agitation.detect(ctx(nobody))).toBeNull();
  });

  it('screaming detects repeated scream/crying', () => {
    expect(screaming.detect(ctx(samples(10, { audio: { scream: 0.7 } })))).not.toBeNull();
    expect(screaming.detect(ctx(samples(10, { audio: { scream: 0.1 } })))).toBeNull();
    expect(screaming.detect(ctx(samples(10, { loudnessDb: -5 })))).not.toBeNull();
  });

  it('careRefusal needs nearness, loudness and a push', () => {
    const refusal = samples(10, { personNear: true, loudnessDb: -10 }, (i) => (i === 5 ? { accelJerk: 14 } : {}));
    expect(careRefusal.detect(ctx(refusal))).not.toBeNull();
    expect(careRefusal.detect(ctx(samples(10, { personNear: true, loudnessDb: -10 })))).toBeNull();
  });

  it('sundowning compares evening vs other hourly rates', () => {
    const minutes: MinuteBucket[] = [];
    const events: DetectedEvent[] = [];
    for (let d = 0; d < 10; d++) {
      const day = new Date(2026, 8, 1 + d);
      for (let h = 10; h < 20; h++) {
        for (let m = 0; m < 60; m += 1) {
          minutes.push({ t: new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime(), samples: 60, activeSec: 30, personSec: 30, avgDb: -30, peakDb: -20 });
        }
      }
      // 저녁(16~19시)에 이상행동 2건, 낮에는 0.2건
      for (const h of [17, 18]) events.push({ patternId: 'resident.agitation', subject: 'resident', severity: 'medium', t: new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, 10).getTime(), durationSec: 300, score: 1 });
      if (d % 5 === 0) events.push({ patternId: 'resident.screaming', subject: 'resident', severity: 'medium', t: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11, 0).getTime(), durationSec: 5, score: 1 });
    }
    const input = { events, minutes, from: 0, to: Date.now() };
    expect(sundowning.evaluate(input)).not.toBeNull();
    const flat = { ...input, events: events.map((e, i) => ({ ...e, t: minutes[(i * 997) % minutes.length].t })) };
    const flatResult = sundowning.evaluate(flat);
    expect(flatResult === null || flatResult.score < 1).toBe(true);
    expect(sundowning.evaluate({ ...input, minutes: minutes.slice(0, 600) })).toBeNull();
  });
});
