import { REALTIME_PATTERNS } from '../patterns';
import type { DetectedEvent, FeatureSample, MinuteBucket, RealtimePattern } from '../patterns/types';

/** activity(가속도 표준편차)가 이 값 이상이면 '활동 중'으로 센다 */
export const ACTIVE_THRESHOLD = 0.5;

const MAX_WINDOW = Math.max(...REALTIME_PATTERNS.map((p) => p.windowSec));

/**
 * 1초 단위 특징값을 받아 모든 실시간 패턴을 실행하는 엔진.
 * 저장(IndexedDB)과 분리되어 있어 단위 테스트에서 그대로 사용할 수 있다.
 */
export class AnalysisEngine {
  private samples: FeatureSample[] = [];
  private lastFired = new Map<string, number>();
  readonly sessionEvents: DetectedEvent[] = [];
  private minute?: MinuteAccumulator;

  constructor(
    private readonly sessionStart: number,
    private readonly onEvent: (e: DetectedEvent) => void,
    private readonly onMinute: (m: MinuteBucket) => void = () => {},
    private readonly patterns: RealtimePattern[] = REALTIME_PATTERNS,
  ) {}

  /** 이전에 감지된 같은 근무의 이벤트를 알려준다(나눠서 분석할 때 장시간 근무 판정 등에 필요). */
  seedEvents(events: DetectedEvent[]): void {
    this.sessionEvents.push(...events);
  }

  push(sample: FeatureSample): DetectedEvent[] {
    this.samples.push(sample);
    if (this.samples.length > MAX_WINDOW) this.samples.splice(0, this.samples.length - MAX_WINDOW);
    this.accumulateMinute(sample);

    const now = sample.t + 1000;
    const fired: DetectedEvent[] = [];
    for (const p of this.patterns) {
      const last = this.lastFired.get(p.id);
      if (last !== undefined && now - last < p.cooldownSec * 1000) continue;
      const window = this.samples.slice(-p.windowSec);
      const d = p.detect({ window, now, sessionStart: this.sessionStart, sessionEvents: this.sessionEvents });
      if (!d) continue;
      const ev: DetectedEvent = {
        patternId: p.id,
        subject: p.subject,
        severity: p.severity,
        t: now - Math.max(1, d.durationSec) * 1000,
        durationSec: d.durationSec,
        score: Math.round(d.score * 100) / 100,
        note: d.note,
      };
      this.lastFired.set(p.id, now);
      this.sessionEvents.push(ev);
      fired.push(ev);
      this.onEvent(ev);
    }
    return fired;
  }

  private accumulateMinute(s: FeatureSample): void {
    const minuteStart = Math.floor(s.t / 60_000) * 60_000;
    if (this.minute && this.minute.t !== minuteStart) this.flush();
    this.minute ??= new MinuteAccumulator(minuteStart);
    this.minute.add(s);
  }

  /** 진행 중인 분 요약을 내보낸다(녹화 종료 시 호출). */
  flush(): void {
    if (this.minute) this.onMinute(this.minute.result());
    this.minute = undefined;
  }
}

class MinuteAccumulator {
  private samples = 0;
  private activeSec = 0;
  private personSec = 0;
  private dbSum = 0;
  private dbCount = 0;
  private peakDb: number | null = null;

  constructor(readonly t: number) {}

  add(s: FeatureSample): void {
    this.samples++;
    if ((s.activity ?? 0) >= ACTIVE_THRESHOLD) this.activeSec++;
    if (s.personVisible) this.personSec++;
    if (s.loudnessDb !== undefined) {
      this.dbSum += s.loudnessDb;
      this.dbCount++;
      this.peakDb = Math.max(this.peakDb ?? -100, s.loudnessDb);
    }
  }

  result(): MinuteBucket {
    return {
      t: this.t,
      samples: this.samples,
      activeSec: this.activeSec,
      personSec: this.personSec,
      avgDb: this.dbCount ? Math.round((this.dbSum / this.dbCount) * 10) / 10 : null,
      peakDb: this.peakDb,
    };
  }
}
