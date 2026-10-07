import { fileUrl } from '../native/platform';
import { getDB, type SegmentRec, type SessionRec } from './db';
import { deleteNativeFile } from './nativeVideoStore';

export async function createSession(session: SessionRec): Promise<void> {
  await (await getDB()).put('sessions', session);
}

export async function endSession(id: string, end: number): Promise<void> {
  const db = await getDB();
  const s = await db.get('sessions', id);
  if (s) await db.put('sessions', { ...s, end });
}

export async function listSessions(): Promise<SessionRec[]> {
  const all = await (await getDB()).getAllFromIndex('sessions', 'start');
  return all.reverse();
}

export async function beginSegment(seg: SegmentRec): Promise<void> {
  await (await getDB()).put('segments', seg);
}

export async function appendChunk(segmentId: string, idx: number, blob: Blob): Promise<void> {
  if (blob.size === 0) return;
  await (await getDB()).add('chunks', { segmentId, idx, blob });
}

/** 임시 조각들을 하나의 영상 파일로 합쳐 저장하고 조각을 지운다. */
export async function finalizeSegment(segmentId: string, end?: number): Promise<SegmentRec | undefined> {
  const db = await getDB();
  const seg = await db.get('segments', segmentId);
  if (!seg) return undefined;
  const chunks = (await db.getAllFromIndex('chunks', 'segmentId', segmentId)).sort((a, b) => a.idx - b.idx);
  const blob = new Blob(chunks.map((c) => c.blob), { type: seg.mime });
  const done: SegmentRec = {
    ...seg,
    end: end ?? Math.max(seg.end, seg.start + chunks.length * 10_000),
    size: blob.size,
    finalized: true,
  };
  const tx = db.transaction(['segments', 'blobs', 'chunks'], 'readwrite');
  if (blob.size > 0) {
    await tx.objectStore('blobs').put(blob, segmentId);
    await tx.objectStore('segments').put(done);
  } else {
    await tx.objectStore('segments').delete(segmentId);
  }
  for (const c of chunks) await tx.objectStore('chunks').delete(c.key!);
  await tx.done;
  return blob.size > 0 ? done : undefined;
}

/** 앱이 녹화 중 강제 종료된 경우 남은 임시 조각을 영상으로 복구한다. */
export async function recoverUnfinished(activeSegmentId?: string): Promise<number> {
  const db = await getDB();
  const pending = (await db.getAll('segments')).filter((s) => !s.finalized && s.id !== activeSegmentId);
  let recovered = 0;
  for (const s of pending) if (await finalizeSegment(s.id)) recovered++;
  return recovered;
}

export async function listSegments(): Promise<SegmentRec[]> {
  const all = await (await getDB()).getAllFromIndex('segments', 'start');
  return all.filter((s) => s.finalized).reverse();
}

export async function getSegmentBlob(id: string): Promise<Blob | undefined> {
  const db = await getDB();
  const seg = await db.get('segments', id);
  if (seg?.source === 'native' && seg.path) {
    const res = await fetch(fileUrl(seg.path));
    return res.ok ? res.blob() : undefined;
  }
  return db.get('blobs', id);
}

export async function setProtected(id: string, value: boolean): Promise<void> {
  const db = await getDB();
  const s = await db.get('segments', id);
  if (s) await db.put('segments', { ...s, protected: value });
}

export async function deleteSegment(id: string): Promise<void> {
  const db = await getDB();
  const seg = await db.get('segments', id);
  if (seg?.source === 'native' && seg.path) await deleteNativeFile(seg.path).catch(() => {});
  const tx = db.transaction(['segments', 'blobs'], 'readwrite');
  await tx.objectStore('segments').delete(id);
  await tx.objectStore('blobs').delete(id);
  await tx.done;
}

export function extensionFor(mime: string): string {
  return mime.includes('mp4') ? 'mp4' : 'webm';
}
