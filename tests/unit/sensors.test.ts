import { describe, expect, it } from 'vitest';
import { summarizeMotion } from '../../src/sensors/motionSampler';
import { mapAudioCategories, toDbfs } from '../../src/sensors/audioSampler';
import { armSpeed, frameDiff, poseFeatures } from '../../src/sensors/videoSampler';

function landmarks(sh: [number, number][], hip: [number, number][], wrist: [number, number][] = [[0.3, 0.6], [0.7, 0.6]]) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }));
  [lm[11], lm[12]] = sh.map(([x, y]) => ({ x, y, z: 0, visibility: 0.9 }));
  [lm[23], lm[24]] = hip.map(([x, y]) => ({ x, y, z: 0, visibility: 0.9 }));
  [lm[15], lm[16]] = wrist.map(([x, y]) => ({ x, y, z: 0, visibility: 0.9 }));
  return lm;
}

describe('sensor feature extraction', () => {
  it('summarizes upright vs bent phone', () => {
    const upright = summarizeMotion([{ x: 0, y: 9.8, z: 0 }, { x: 0, y: 9.8, z: 0 }]);
    expect(upright.pitchDeg).toBeCloseTo(0);
    expect(upright.activity).toBeCloseTo(0);
    const bent = summarizeMotion([{ x: 0, y: 4.9, z: 8.5 }]);
    expect(bent.pitchDeg!).toBeGreaterThan(55);
    const hit = summarizeMotion([{ x: 0, y: 9.8, z: 0 }, { x: 0, y: 40, z: 0 }]);
    expect(hit.accelJerk!).toBeGreaterThan(25);
    expect(summarizeMotion([])).toEqual({});
  });

  it('maps YAMNet labels and converts dBFS', () => {
    expect(mapAudioCategories([{ categoryName: 'Yell', score: 0.4 }, { categoryName: 'Shout', score: 0.7 }, { categoryName: 'Speech', score: 0.9 }])).toEqual({ shout: 0.7 });
    expect(toDbfs(1)).toBe(0);
    expect(toDbfs(0.1)).toBeCloseTo(-20);
  });

  it('derives lying / near / arm speed from pose', () => {
    const standing = poseFeatures(landmarks([[0.4, 0.3], [0.6, 0.3]], [[0.42, 0.6], [0.58, 0.6]]));
    expect(standing).toMatchObject({ personVisible: true, personLying: false, personNear: false });
    const lying = poseFeatures(landmarks([[0.2, 0.5], [0.2, 0.6]], [[0.6, 0.5], [0.6, 0.6]]));
    expect(lying.personLying).toBe(true);
    const near = poseFeatures(landmarks([[0.2, 0.3], [0.8, 0.3]], [[0.3, 0.8], [0.7, 0.8]], [[0.1, 0.5], [0.9, 0.5]]));
    expect(near.personNear).toBe(true);
    const moved = poseFeatures(landmarks([[0.2, 0.3], [0.8, 0.3]], [[0.3, 0.8], [0.7, 0.8]], [[0.5, 0.2], [0.9, 0.5]]));
    expect(armSpeed(near, moved)!).toBeGreaterThan(0.8);
    expect(poseFeatures(undefined).personVisible).toBe(false);
  });

  it('computes frame difference ratio', () => {
    const a = new Uint8ClampedArray([0, 0, 0, 0]);
    const b = new Uint8ClampedArray([0, 100, 0, 100]);
    expect(frameDiff(a, b)).toBe(0.5);
  });
});
