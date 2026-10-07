import { registerPlugin } from '@capacitor/core';

/** 네이티브가 저장한 영상 조각 메타데이터(android/.../RecordingService.java 의 .json) */
export interface NativeSegment {
  id: string;
  sessionId: string;
  start: number;
  end: number;
  size: number;
  finalized: boolean;
  mime: string;
  path: string;
  motionPath: string | null;
}

export interface BackgroundRecorderPlugin {
  start(opts: { sessionId: string; quality: 'low' | 'high'; audio: boolean; segmentMinutes: number }): Promise<{ started: boolean; audio: boolean }>;
  stop(): Promise<void>;
  status(): Promise<{ recording: boolean; sessionId: string | null; startedAt: number; error: string | null }>;
  listSegments(): Promise<{ segments: NativeSegment[] }>;
  readMotion(opts: { path: string }): Promise<{ text: string }>;
  deleteSegment(opts: { path: string }): Promise<void>;
}

/** 안드로이드 앱에서만 구현되어 있다. 웹·아이폰에서는 호출하지 않는다(platform.ts 로 분기). */
export const BackgroundRecorder = registerPlugin<BackgroundRecorderPlugin>('BackgroundRecorder');
