import type { AudioLabel, FeatureSample } from './types';

export function countWhere(window: FeatureSample[], pred: (s: FeatureSample) => boolean): number {
  let n = 0;
  for (const s of window) if (pred(s)) n++;
  return n;
}

/** 창의 끝(최신)에서부터 조건을 연속으로 만족하는 샘플 수 */
export function tailRun(window: FeatureSample[], pred: (s: FeatureSample) => boolean): number {
  let n = 0;
  for (let i = window.length - 1; i >= 0 && pred(window[i]); i--) n++;
  return n;
}

export function last(window: FeatureSample[]): FeatureSample | undefined {
  return window[window.length - 1];
}

export function audioScore(s: FeatureSample, ...labels: AudioLabel[]): number {
  let max = 0;
  for (const l of labels) max = Math.max(max, s.audio?.[l] ?? 0);
  return max;
}

export function isLoud(s: FeatureSample, db: number): boolean {
  return s.loudnessDb !== undefined && s.loudnessDb >= db;
}

export function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}
