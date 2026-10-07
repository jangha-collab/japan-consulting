import { getDB, type SegmentRec } from './db';
import { deleteNativeFile } from './nativeVideoStore';
import { ANALYSIS_RETENTION_DAYS } from './settings';

const DAY = 86_400_000;

export function expiresAt(seg: Pick<SegmentRec, 'start'>, retentionDays: number): number {
  return seg.start + retentionDays * DAY;
}

/** 보관기간이 지난(보호 표시 없는) 영상 조각 */
export function selectExpired<T extends Pick<SegmentRec, 'start' | 'protected'>>(
  segments: T[],
  retentionDays: number,
  now: number,
): T[] {
  return segments.filter((s) => !s.protected && expiresAt(s, retentionDays) <= now);
}

/** withinMs 안에 삭제될 예정인 영상 조각(안내 배너용) */
export function selectExpiringSoon<T extends Pick<SegmentRec, 'start' | 'protected'>>(
  segments: T[],
  retentionDays: number,
  now: number,
  withinMs = DAY,
): T[] {
  return segments.filter((s) => {
    if (s.protected) return false;
    const at = expiresAt(s, retentionDays);
    return at > now && at <= now + withinMs;
  });
}

export interface RetentionResult {
  deletedSegments: number;
  freedBytes: number;
  deletedEvents: number;
}

/** 자동삭제 실행. 녹화 중인 조각(finalized=false)은 건드리지 않는다. */
export async function runRetention(retentionDays: number, now = Date.now()): Promise<RetentionResult> {
  const db = await getDB();
  const segments = (await db.getAll('segments')).filter((s) => s.finalized);
  const expired = selectExpired(segments, retentionDays, now);
  let freedBytes = 0;
  // 안드로이드 앱의 백그라운드 녹화 파일은 앱 전용 폴더에서 지운다.
  for (const s of expired) if (s.source === 'native' && s.path) await deleteNativeFile(s.path).catch(() => {});
  if (expired.length) {
    const tx = db.transaction(['segments', 'blobs'], 'readwrite');
    for (const s of expired) {
      freedBytes += s.size;
      await tx.objectStore('segments').delete(s.id);
      await tx.objectStore('blobs').delete(s.id);
    }
    await tx.done;
  }

  // 분석 기록은 더 오래(90일) 보관
  const cutoff = now - ANALYSIS_RETENTION_DAYS * DAY;
  let deletedEvents = 0;
  const tx = db.transaction(['events', 'minutes'], 'readwrite');
  let evCursor = await tx.objectStore('events').index('t').openCursor(IDBKeyRange.upperBound(cutoff));
  while (evCursor) {
    deletedEvents++;
    await evCursor.delete();
    evCursor = await evCursor.continue();
  }
  await tx.objectStore('minutes').delete(IDBKeyRange.upperBound(cutoff));
  await tx.done;

  return { deletedSegments: expired.length, freedBytes, deletedEvents };
}
