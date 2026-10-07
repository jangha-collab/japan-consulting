import { App } from '@capacitor/app';
import { BackgroundRecorder } from '../native/backgroundRecorder';
import { newId } from '../storage/db';
import { eventsForSession } from '../storage/eventStore';
import { importNativeSegments } from '../storage/nativeVideoStore';
import type { Settings } from '../storage/settings';
import { createSession, endSession } from '../storage/videoStore';
import type { Recorder, RecorderStatus } from './sessionRecorder';
import { SEGMENT_MS } from './sessionRecorder';

const SYNC_MS = 60_000;

/**
 * 안드로이드 앱 전용 녹화기. 실제 녹화는 네이티브 포그라운드 서비스가 하므로
 * 화면을 끄거나 다른 앱을 써도 녹화가 계속된다. 이 클래스는 상태 표시와
 * 완료된 영상 조각 가져오기(움직임 분석 포함)만 담당한다.
 */
export class NativeSessionRecorder implements Recorder {
  readonly background = true;
  readonly stream = undefined;
  readonly activeSegmentId = undefined;
  status: RecorderStatus = { recording: false, events: [], aiVideo: false, aiAudio: false, motion: false, background: true };
  private timer?: number;
  private syncing = false;

  constructor(private readonly onChange: (s: RecorderStatus) => void = () => {}) {
    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void this.sync();
    });
  }

  /** 앱을 다시 열었을 때 이미 녹화 중인 서비스가 있으면 화면 상태를 복원한다. */
  async restore(): Promise<void> {
    const st = await BackgroundRecorder.status();
    if (st.recording && st.sessionId) {
      this.status = { ...this.status, recording: true, sessionId: st.sessionId, startedAt: st.startedAt, motion: true };
      this.startTimer();
      this.onChange(this.status);
    }
    await this.sync();
  }

  async start(settings: Settings): Promise<void> {
    if (this.status.recording) return;
    const sessionId = newId('s');
    const startedAt = Date.now();
    await createSession({ id: sessionId, start: startedAt });
    try {
      const res = await BackgroundRecorder.start({
        sessionId,
        quality: settings.quality,
        audio: settings.recordAudio,
        segmentMinutes: SEGMENT_MS / 60_000,
      });
      this.status = { recording: true, sessionId, startedAt, events: [], aiVideo: false, aiAudio: false, motion: true, audio: res.audio && settings.recordAudio, background: true };
    } catch (err) {
      await endSession(sessionId, Date.now());
      throw Object.assign(new Error('native start failed'), { name: (err as { code?: string })?.code ?? 'NotAllowedError' });
    }
    this.startTimer();
    this.onChange(this.status);
  }

  async stop(): Promise<void> {
    if (!this.status.recording) return;
    await BackgroundRecorder.stop();
    // 마지막 파일이 닫힐 때까지 잠시 기다린다.
    for (let i = 0; i < 16; i++) {
      if (!(await BackgroundRecorder.status()).recording) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    await this.finish();
  }

  private startTimer(): void {
    clearInterval(this.timer);
    this.timer = window.setInterval(() => void this.sync(), SYNC_MS);
  }

  private async finish(): Promise<void> {
    clearInterval(this.timer);
    const sessionId = this.status.sessionId;
    await importNativeSegments().catch(() => 0);
    if (sessionId) {
      await endSession(sessionId, Date.now());
      this.status.events = await eventsForSession(sessionId);
    }
    this.status = { ...this.status, recording: false };
    this.onChange(this.status);
  }

  /** 완료된 영상 조각을 가져오고, 알림창에서 종료된 경우를 반영한다. */
  async sync(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;
    try {
      await importNativeSegments();
      if (this.status.recording && this.status.sessionId) {
        const st = await BackgroundRecorder.status();
        if (!st.recording) {
          if (st.error) this.status.interrupted = true;
          await this.finish();
          return;
        }
        this.status.events = await eventsForSession(this.status.sessionId);
        this.onChange(this.status);
      }
    } catch (err) {
      console.warn('[carecam] 네이티브 녹화 동기화 실패', err);
    } finally {
      this.syncing = false;
    }
  }
}
