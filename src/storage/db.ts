import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DetectedEvent, MinuteBucket } from '../patterns/types';

/** 한 번의 근무(시작 버튼 ~ 종료 버튼) */
export interface SessionRec {
  id: string;
  start: number;
  end?: number;
}

/** 5분 단위 영상 조각. 각 조각은 단독 재생 가능한 파일이다. */
export interface SegmentRec {
  id: string;
  sessionId: string;
  start: number;
  end: number;
  mime: string;
  size: number;
  /** true면 자동삭제에서 제외(증거 보존) */
  protected: boolean;
  /** 녹화가 정상 종료되어 blobs 저장소에 합쳐졌는지 */
  finalized: boolean;
  /** 'native': 안드로이드 앱의 백그라운드 녹화 파일(blobs 대신 path 에 저장) */
  source?: 'idb' | 'native';
  /** source가 'native'일 때 앱 전용 폴더의 mp4 절대 경로 */
  path?: string;
}

/** 녹화 중 10초마다 저장되는 임시 조각(앱이 갑자기 꺼져도 복구 가능) */
export interface ChunkRec {
  key?: number;
  segmentId: string;
  idx: number;
  blob: Blob;
}

export interface EventRec extends DetectedEvent {
  id?: number;
  sessionId: string;
}

export interface MinuteRec extends MinuteBucket {
  sessionId: string;
}

interface CareCamDB extends DBSchema {
  sessions: { key: string; value: SessionRec; indexes: { start: number } };
  segments: { key: string; value: SegmentRec; indexes: { sessionId: string; start: number } };
  blobs: { key: string; value: Blob };
  chunks: { key: number; value: ChunkRec; indexes: { segmentId: string } };
  events: { key: number; value: EventRec; indexes: { t: number; sessionId: string } };
  minutes: { key: number; value: MinuteRec };
  kv: { key: string; value: unknown };
}

export type DB = IDBPDatabase<CareCamDB>;

let dbPromise: Promise<DB> | null = null;

export function getDB(): Promise<DB> {
  dbPromise ??= openDB<CareCamDB>('carecam', 1, {
    upgrade(db) {
      db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('start', 'start');
      const seg = db.createObjectStore('segments', { keyPath: 'id' });
      seg.createIndex('sessionId', 'sessionId');
      seg.createIndex('start', 'start');
      db.createObjectStore('blobs');
      db.createObjectStore('chunks', { keyPath: 'key', autoIncrement: true }).createIndex('segmentId', 'segmentId');
      const ev = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
      ev.createIndex('t', 't');
      ev.createIndex('sessionId', 'sessionId');
      db.createObjectStore('minutes', { keyPath: 't' });
      db.createObjectStore('kv');
    },
  });
  return dbPromise;
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
