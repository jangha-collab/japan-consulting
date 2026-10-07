import { AnalysisEngine } from '../analysis/engine';
import { BackgroundRecorder, type NativeSegment } from '../native/backgroundRecorder';
import type { DetectedEvent, FeatureSample, MinuteBucket } from '../patterns/types';
import { getDB, type SegmentRec } from './db';
import { addEvent, eventsForSession, putMinute } from './eventStore';

/** .motion.jsonl(1초당 한 줄) → FeatureSample 목록. 깨진 줄은 건너뛴다. */
export function parseMotion(text: string): FeatureSample[] {
  const out: FeatureSample[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line) as FeatureSample;
      if (typeof o.t === 'number') out.push(o);
    } catch {
      /* 앱이 기록 도중 종료되면 마지막 줄이 잘릴 수 있다 */
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/** 백그라운드 녹화 동안 모인 움직임 기록을 실시간 분석과 같은 엔진으로 분석한다. */
export function analyzeMotion(
  samples: FeatureSample[],
  sessionStart: number,
  priorEvents: DetectedEvent[] = [],
): { events: DetectedEvent[]; minutes: MinuteBucket[] } {
  const events: DetectedEvent[] = [];
  const minutes: MinuteBucket[] = [];
  const engine = new AnalysisEngine(sessionStart, (e) => events.push(e), (m) => minutes.push(m));
  engine.seedEvents(priorEvents);
  for (const s of samples) engine.push(s);
  engine.flush();
  return { events, minutes };
}

export function toSegmentRec(n: NativeSegment): SegmentRec {
  return {
    id: n.id,
    sessionId: n.sessionId,
    start: n.start,
    end: n.end,
    mime: n.mime || 'video/mp4',
    size: n.size,
    protected: false,
    finalized: true,
    source: 'native',
    path: n.path,
  };
}

/**
 * 네이티브가 새로 완료한 영상 조각을 기록 목록에 등록하고 움직임을 분석한다.
 * 이미 등록된 조각은 건너뛰므로 여러 번 호출해도 안전하다.
 */
export async function importNativeSegments(): Promise<number> {
  const { segments } = await BackgroundRecorder.listSegments();
  const db = await getDB();
  let imported = 0;
  for (const n of segments.filter((s) => s.finalized && s.size > 0).sort((a, b) => a.start - b.start)) {
    if (await db.get('segments', n.id)) continue;
    await db.put('segments', toSegmentRec(n));
    imported++;
    if (!n.motionPath) continue;
    const { text } = await BackgroundRecorder.readMotion({ path: n.motionPath });
    const session = await db.get('sessions', n.sessionId);
    const prior = await eventsForSession(n.sessionId);
    const { events, minutes } = analyzeMotion(parseMotion(text), session?.start ?? n.start, prior);
    for (const e of events) await addEvent({ ...e, sessionId: n.sessionId });
    for (const m of minutes) await putMinute({ ...m, sessionId: n.sessionId });
  }
  return imported;
}

export async function deleteNativeFile(path: string): Promise<void> {
  await BackgroundRecorder.deleteSegment({ path });
}
