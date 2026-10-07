import type { FeatureSample } from '../../src/patterns/types';

export const T0 = new Date(2026, 9, 1, 9, 0, 0).getTime();

/** n초 분량의 샘플을 만든다. fn으로 초별 값을 덮어쓴다. */
export function samples(n: number, base: Partial<FeatureSample> = {}, fn?: (i: number) => Partial<FeatureSample>, t0 = T0): FeatureSample[] {
  return Array.from({ length: n }, (_, i) => ({ t: t0 + i * 1000, ...base, ...(fn?.(i) ?? {}) }));
}

export function ctx(window: FeatureSample[], extra: Partial<{ sessionStart: number; now: number; sessionEvents: never[] }> = {}) {
  const now = window.length ? window[window.length - 1].t + 1000 : T0;
  return { window, now, sessionStart: window[0]?.t ?? T0, sessionEvents: [], ...extra };
}
