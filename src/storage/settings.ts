import { getDB } from './db';

export type Quality = 'low' | 'high';

export interface Settings {
  /** 영상 보관 일수(1~7). 지나면 자동삭제(보호 표시 영상 제외) */
  retentionDays: number;
  quality: Quality;
  /** AI 영상·소리 분석 사용 여부(끄면 가속도·음량만 사용) */
  aiAnalysis: boolean;
  /** 녹음 포함 여부 */
  recordAudio: boolean;
  /** 첫 실행 안내(법적 고지) 확인 여부 */
  noticeAccepted: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  retentionDays: 7,
  quality: 'low',
  aiAnalysis: true,
  recordAudio: true,
  noticeAccepted: false,
};

/** 분석 기록(이벤트·분 단위 요약) 보관 일수. 영상보다 길게 보관해 월간 분석에 사용한다. */
export const ANALYSIS_RETENTION_DAYS = 90;

export const QUALITY_PRESETS: Record<Quality, { width: number; height: number; videoBps: number; label: string }> = {
  low: { width: 640, height: 480, videoBps: 500_000, label: '절약(480p, 시간당 약 230MB)' },
  high: { width: 1280, height: 720, videoBps: 1_200_000, label: '선명(720p, 시간당 약 550MB)' },
};

export function clampRetention(days: number): number {
  return Math.min(7, Math.max(1, Math.round(days)));
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDB();
  const saved = (await db.get('kv', 'settings')) as Partial<Settings> | undefined;
  const s = { ...DEFAULT_SETTINGS, ...saved };
  s.retentionDays = clampRetention(s.retentionDays);
  return s;
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const db = await getDB();
  const next = { ...(await loadSettings()), ...patch };
  next.retentionDays = clampRetention(next.retentionDays);
  await db.put('kv', next, 'settings');
  return next;
}
