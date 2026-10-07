import type { FeatureSample } from '../patterns/types';

type MotionFeatures = Pick<FeatureSample, 'accelPeak' | 'accelMin' | 'accelJerk' | 'activity' | 'pitchDeg'>;

interface DeviceMotionEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/** iOS는 사용자 버튼 클릭 안에서 권한을 요청해야 한다. */
export async function requestMotionPermission(): Promise<boolean> {
  const DME = (globalThis as unknown as { DeviceMotionEvent?: DeviceMotionEventWithPermission }).DeviceMotionEvent;
  if (!DME) return false;
  if (typeof DME.requestPermission !== 'function') return true;
  try {
    return (await DME.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** 1초 동안의 가속도 측정값을 모아 특징값으로 요약한다(순수 함수, 테스트용으로 분리). */
export function summarizeMotion(readings: { x: number; y: number; z: number }[]): MotionFeatures {
  if (readings.length === 0) return {};
  const mags = readings.map((r) => Math.hypot(r.x, r.y, r.z));
  const mean = mags.reduce((a, b) => a + b, 0) / mags.length;
  const variance = mags.reduce((a, b) => a + (b - mean) ** 2, 0) / mags.length;
  let jerk = 0;
  for (let i = 1; i < mags.length; i++) jerk = Math.max(jerk, Math.abs(mags[i] - mags[i - 1]));
  // 휴대폰을 세로로 가슴에 착용했을 때 중력은 y축. 앞으로 숙이면 중력이 z축으로 넘어간다.
  const avg = readings.reduce((a, r) => ({ x: a.x + r.x, y: a.y + r.y, z: a.z + r.z }), { x: 0, y: 0, z: 0 });
  const pitchDeg = (Math.atan2(Math.hypot(avg.x, avg.z), Math.abs(avg.y)) * 180) / Math.PI;
  return {
    accelPeak: Math.max(...mags),
    accelMin: Math.min(...mags),
    accelJerk: jerk,
    activity: Math.sqrt(variance),
    pitchDeg,
  };
}

export class MotionSampler {
  private readings: { x: number; y: number; z: number }[] = [];
  private readonly onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (a && a.x !== null && a.y !== null && a.z !== null) this.readings.push({ x: a.x, y: a.y, z: a.z });
  };

  start(): void {
    window.addEventListener('devicemotion', this.onMotion);
  }

  stop(): void {
    window.removeEventListener('devicemotion', this.onMotion);
    this.readings = [];
  }

  /** 지난 1초의 요약을 돌려주고 버퍼를 비운다. */
  takeSecond(): MotionFeatures {
    const f = summarizeMotion(this.readings);
    this.readings = [];
    return f;
  }
}
