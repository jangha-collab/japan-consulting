import type { AudioLabel, FeatureSample } from '../patterns/types';
import type { AudioClassifier } from '@mediapipe/tasks-audio';

const MP_VERSION = '1.1.0';
const AUDIO_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@${MP_VERSION}/wasm`;
const YAMNET = 'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite';

/** YAMNet(AudioSet) 라벨 → 앱 라벨 */
const LABEL_MAP: Record<string, AudioLabel> = {
  Shout: 'shout',
  Yell: 'shout',
  Bellow: 'shout',
  'Children shouting': 'shout',
  Screaming: 'scream',
  'Crying, sobbing': 'crying',
  Whimper: 'crying',
  Wail: 'crying',
  Glass: 'glass',
  Shatter: 'glass',
  'Breaking': 'glass',
};

export function mapAudioCategories(categories: { categoryName: string; score: number }[]): Partial<Record<AudioLabel, number>> {
  const out: Partial<Record<AudioLabel, number>> = {};
  for (const c of categories) {
    const label = LABEL_MAP[c.categoryName];
    if (label) out[label] = Math.max(out[label] ?? 0, c.score);
  }
  return out;
}

export function toDbfs(rms: number): number {
  return rms <= 1e-8 ? -100 : 20 * Math.log10(rms);
}

/** 마이크 음량(매 0.1초)과 AI 소리 분류(매 2초)를 1초 단위로 요약한다. 소리 자체는 저장하지 않는다. */
export class AudioSampler {
  private ctx?: AudioContext;
  private analyser?: AnalyserNode;
  private buf?: Float32Array<ArrayBuffer>;
  private timer?: number;
  private peakDb = -100;
  private hadLevel = false;
  private classifier?: AudioClassifier;
  private lastLabels?: Partial<Record<AudioLabel, number>>;
  private tick = 0;

  async start(stream: MediaStream, useAi: boolean): Promise<void> {
    if (stream.getAudioTracks().length === 0) return;
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 16384; // 48kHz 기준 약 0.34초
    src.connect(this.analyser);
    this.buf = new Float32Array(this.analyser.fftSize);
    this.timer = window.setInterval(() => this.measure(), 100);
    if (useAi) void this.loadClassifier();
  }

  private async loadClassifier(): Promise<void> {
    try {
      const { AudioClassifier, FilesetResolver } = await import('@mediapipe/tasks-audio');
      const fileset = await FilesetResolver.forAudioTasks(AUDIO_WASM);
      this.classifier = await AudioClassifier.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: YAMNET },
        maxResults: 10,
      });
    } catch (err) {
      console.warn('[carecam] 소리 분류 모델을 불러오지 못했습니다. 음량만 사용합니다.', err);
    }
  }

  private measure(): void {
    if (!this.analyser || !this.buf) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const v of this.buf.subarray(this.buf.length - 4800)) sum += v * v;
    this.peakDb = Math.max(this.peakDb, toDbfs(Math.sqrt(sum / 4800)));
    this.hadLevel = true;
    this.tick++;
    if (this.classifier && this.ctx && this.tick % 20 === 0) {
      try {
        const results = this.classifier.classify(this.buf, this.ctx.sampleRate);
        const cats = results.flatMap((r) => r.classifications[0]?.categories ?? []);
        this.lastLabels = mapAudioCategories(cats);
      } catch {
        /* 분류 실패는 무시 */
      }
    }
  }

  get aiReady(): boolean {
    return !!this.classifier;
  }

  takeSecond(): Pick<FeatureSample, 'loudnessDb' | 'audio'> {
    const out: Pick<FeatureSample, 'loudnessDb' | 'audio'> = {};
    if (this.hadLevel) out.loudnessDb = Math.round(this.peakDb * 10) / 10;
    if (this.lastLabels) out.audio = this.lastLabels;
    this.peakDb = -100;
    this.hadLevel = false;
    return out;
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    void this.ctx?.close();
    this.classifier?.close();
    this.classifier = undefined;
    this.ctx = undefined;
    this.analyser = undefined;
    this.lastLabels = undefined;
  }
}
