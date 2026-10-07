import { KeepAwake } from '@capacitor-community/keep-awake';
import { AnalysisEngine } from '../analysis/engine';
import { isIosApp } from '../native/platform';
import type { DetectedEvent } from '../patterns/types';
import { AudioSampler } from '../sensors/audioSampler';
import { MotionSampler, requestMotionPermission } from '../sensors/motionSampler';
import { VideoSampler } from '../sensors/videoSampler';
import { newId } from '../storage/db';
import { addEvent, putMinute } from '../storage/eventStore';
import { QUALITY_PRESETS, type Settings } from '../storage/settings';
import { appendChunk, beginSegment, createSession, endSession, finalizeSegment } from '../storage/videoStore';

/** 한 영상 파일의 길이. 이 간격으로 새 파일을 시작해 긴 근무도 안전하게 저장한다. */
export const SEGMENT_MS = 5 * 60_000;
/** 임시 조각 저장 간격 — 앱이 강제 종료돼도 최대 이 시간만큼만 잃는다. */
const CHUNK_MS = 10_000;

const MIME_CANDIDATES = [
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];

export function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

interface ActiveSegment {
  id: string;
  recorder: MediaRecorder;
  idx: number;
  writes: Promise<void>;
  stopped: Promise<void>;
}

export interface RecorderStatus {
  recording: boolean;
  startedAt?: number;
  sessionId?: string;
  events: DetectedEvent[];
  aiVideo: boolean;
  aiAudio: boolean;
  motion: boolean;
  /** 카메라가 외부 요인(화면 잠금, 다른 앱의 카메라 사용 등)으로 끊겨 녹화가 중단됨 */
  interrupted?: boolean;
  /** 소리도 함께 녹음 중인지 */
  audio?: boolean;
  /** 화면이 꺼져도 녹화가 계속되는 네이티브(안드로이드 앱) 녹화인지 */
  background?: boolean;
}

/** 녹화 화면이 사용하는 공통 녹화기 인터페이스(웹: SessionRecorder, 안드로이드 앱: NativeSessionRecorder) */
export interface Recorder {
  status: RecorderStatus;
  readonly background: boolean;
  readonly activeSegmentId: string | undefined;
  start(settings: Settings, preview: HTMLVideoElement): Promise<void>;
  stop(): Promise<void>;
  restore?(): Promise<void>;
}

/**
 * 시작/종료 버튼 하나로 동작하는 근무 녹화기.
 * - 카메라·마이크 스트림을 5분 단위 영상 파일로 저장
 * - 1초마다 센서 특징값을 모아 분석 엔진에 전달
 */
export class SessionRecorder implements Recorder {
  readonly background = false;
  stream?: MediaStream;
  private segment?: ActiveSegment;
  private segmentTimer?: number;
  private tickTimer?: number;
  private wakeLock?: WakeLockSentinel;
  private engine?: AnalysisEngine;
  private motion = new MotionSampler();
  private audio = new AudioSampler();
  private video = new VideoSampler();
  private motionGranted = false;
  private mime = '';
  private settings?: Settings;
  status: RecorderStatus = { recording: false, events: [], aiVideo: false, aiAudio: false, motion: false };

  constructor(private readonly onChange: (s: RecorderStatus) => void = () => {}) {}

  /** 반드시 버튼 클릭 핸들러 안에서 호출(iOS 권한 요구사항) */
  async start(settings: Settings, preview: HTMLVideoElement): Promise<void> {
    if (this.status.recording) return;
    this.settings = settings;
    this.motionGranted = await requestMotionPermission();
    const q = QUALITY_PRESETS[settings.quality];
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: 24, max: 30 } },
      audio: settings.recordAudio ? { echoCancellation: true, noiseSuppression: false } : false,
    });
    for (const track of this.stream.getTracks()) {
      track.addEventListener('ended', () => {
        if (!this.status.recording) return;
        this.status = { ...this.status, interrupted: true };
        void this.stop();
      });
    }
    preview.srcObject = this.stream;
    preview.muted = true;
    await preview.play().catch(() => {});

    this.mime = pickMime();
    const startedAt = Date.now();
    const sessionId = newId('s');
    await createSession({ id: sessionId, start: startedAt });

    this.engine = new AnalysisEngine(
      startedAt,
      (ev) => {
        void addEvent({ ...ev, sessionId });
        this.status.events = [...this.status.events, ev];
        this.emit();
      },
      (m) => void putMinute({ ...m, sessionId }),
    );

    if (this.motionGranted) this.motion.start();
    await this.audio.start(this.stream, settings.aiAnalysis).catch(() => {});
    await this.video.start(preview, settings.aiAnalysis);

    this.status = {
      recording: true,
      startedAt,
      sessionId,
      events: [],
      aiVideo: false,
      aiAudio: false,
      motion: this.motionGranted,
      audio: this.stream.getAudioTracks().length > 0,
    };
    await this.startSegment();
    this.segmentTimer = window.setInterval(() => void this.rotateSegment(), SEGMENT_MS);
    this.tickTimer = window.setInterval(() => this.tick(), 1000);
    await this.acquireWakeLock();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.emit();
  }

  private readonly onVisibility = () => {
    if (document.visibilityState === 'visible' && this.status.recording) void this.acquireWakeLock();
  };

  private async acquireWakeLock(): Promise<void> {
    // 아이폰 앱(WKWebView)은 Wake Lock API 대신 네이티브 화면 유지 플러그인을 쓴다.
    if (isIosApp()) {
      await KeepAwake.keepAwake().catch(() => {});
      return;
    }
    try {
      this.wakeLock = await navigator.wakeLock?.request('screen');
    } catch {
      /* 지원하지 않거나 거부됨 */
    }
  }

  private tick(): void {
    if (!this.engine) return;
    const t = Date.now() - 1000;
    this.engine.push({ t, ...this.motion.takeSecond(), ...this.audio.takeSecond(), ...this.video.sample(Date.now()) });
    const aiVideo = this.video.aiReady;
    const aiAudio = this.audio.aiReady;
    if (aiVideo !== this.status.aiVideo || aiAudio !== this.status.aiAudio) {
      this.status = { ...this.status, aiVideo, aiAudio };
      this.emit();
    }
  }

  private async startSegment(): Promise<void> {
    if (!this.stream || !this.status.sessionId) return;
    const id = newId('v');
    const start = Date.now();
    const q = QUALITY_PRESETS[this.settings!.quality];
    const recorder = new MediaRecorder(this.stream, {
      ...(this.mime ? { mimeType: this.mime } : {}),
      videoBitsPerSecond: q.videoBps,
      audioBitsPerSecond: 32_000,
    });
    const mime = recorder.mimeType || this.mime || 'video/webm';
    await beginSegment({ id, sessionId: this.status.sessionId, start, end: start, mime, size: 0, protected: false, finalized: false });
    const seg: ActiveSegment = { id, recorder, idx: 0, writes: Promise.resolve(), stopped: Promise.resolve() };
    recorder.ondataavailable = (e) => {
      const idx = seg.idx++;
      seg.writes = seg.writes.then(() => appendChunk(id, idx, e.data));
    };
    seg.stopped = new Promise((resolve) => (recorder.onstop = () => resolve()));
    recorder.start(CHUNK_MS);
    this.segment = seg;
  }

  /** 새 파일을 먼저 시작한 뒤 이전 파일을 닫아 녹화 공백을 없앤다. */
  private async rotateSegment(): Promise<void> {
    const prev = this.segment;
    await this.startSegment();
    if (prev) await this.closeSegment(prev);
  }

  private async closeSegment(seg: ActiveSegment): Promise<void> {
    if (seg.recorder.state !== 'inactive') seg.recorder.stop();
    await seg.stopped;
    await seg.writes;
    await finalizeSegment(seg.id, Date.now());
  }

  async stop(): Promise<void> {
    if (!this.status.recording) return;
    clearInterval(this.segmentTimer);
    clearInterval(this.tickTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    const seg = this.segment;
    this.segment = undefined;
    if (seg) await this.closeSegment(seg);
    this.engine?.flush();
    this.engine = undefined;
    this.motion.stop();
    this.audio.stop();
    this.video.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    await this.wakeLock?.release().catch(() => {});
    if (isIosApp()) await KeepAwake.allowSleep().catch(() => {});
    this.wakeLock = undefined;
    if (this.status.sessionId) await endSession(this.status.sessionId, Date.now());
    this.status = { ...this.status, recording: false };
    this.emit();
  }

  get activeSegmentId(): string | undefined {
    return this.segment?.id;
  }

  private emit(): void {
    this.onChange(this.status);
  }
}
