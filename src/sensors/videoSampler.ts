import type { FeatureSample } from '../patterns/types';
import type { PoseLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

const MP_VERSION = '1.1.0';
const VISION_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const POSE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

type VideoFeatures = Pick<FeatureSample, 'frameMotion' | 'personVisible' | 'personLying' | 'personNear' | 'armSpeed'>;

const L_SHOULDER = 11;
const R_SHOULDER = 12;
const L_WRIST = 15;
const R_WRIST = 16;
const L_HIP = 23;
const R_HIP = 24;

export interface PoseFeatures {
  personVisible: boolean;
  personLying?: boolean;
  personNear?: boolean;
  shoulderWidth?: number;
  wrists?: { x: number; y: number }[];
}

const mid = (a: NormalizedLandmark, b: NormalizedLandmark) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** 포즈 랜드마크 → 자세 특징(순수 함수, 테스트용으로 분리). 얼굴 등 신원 정보는 쓰지 않는다. */
export function poseFeatures(lm: NormalizedLandmark[] | undefined): PoseFeatures {
  if (!lm || lm.length < 25) return { personVisible: false };
  const core = [lm[L_SHOULDER], lm[R_SHOULDER], lm[L_HIP], lm[R_HIP]];
  const vis = core.reduce((a, p) => a + (p.visibility ?? 1), 0) / core.length;
  if (vis < 0.5) return { personVisible: false };
  const sh = mid(lm[L_SHOULDER], lm[R_SHOULDER]);
  const hip = mid(lm[L_HIP], lm[R_HIP]);
  // 몸통(어깨 중심 → 엉덩이 중심)이 수직에서 60° 이상 기울면 누운 자세
  const torsoFromVertical = (Math.atan2(Math.abs(hip.x - sh.x), Math.abs(hip.y - sh.y)) * 180) / Math.PI;
  const shoulderWidth = Math.hypot(lm[L_SHOULDER].x - lm[R_SHOULDER].x, lm[L_SHOULDER].y - lm[R_SHOULDER].y);
  return {
    personVisible: true,
    personLying: torsoFromVertical >= 60,
    personNear: shoulderWidth >= 0.35,
    shoulderWidth,
    wrists: [lm[L_WRIST], lm[R_WRIST]].map((p) => ({ x: p.x, y: p.y })),
  };
}

/** 이전 프레임 대비 손목 이동량 / 어깨 폭 (1초 간격이므로 곧 '초당 속도') */
export function armSpeed(prev: PoseFeatures | undefined, cur: PoseFeatures): number | undefined {
  if (!prev?.wrists || !cur.wrists || !cur.shoulderWidth) return undefined;
  const d = Math.max(...cur.wrists.map((w, i) => Math.hypot(w.x - prev.wrists![i].x, w.y - prev.wrists![i].y)));
  return d / Math.max(cur.shoulderWidth, 0.05);
}

/** 두 회색조 프레임에서 크게 변한 픽셀 비율 */
export function frameDiff(a: Uint8ClampedArray, b: Uint8ClampedArray, threshold = 25): number {
  let changed = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > threshold) changed++;
  return n ? changed / n : 0;
}

/** 카메라 프레임을 1초에 한 번만 분석한다(배터리 절약). */
export class VideoSampler {
  private canvas = document.createElement('canvas');
  private ctx2d = this.canvas.getContext('2d', { willReadFrequently: true });
  private prevGray?: Uint8ClampedArray;
  private prevPose?: PoseFeatures;
  private pose?: PoseLandmarker;
  private video?: HTMLVideoElement;

  async start(video: HTMLVideoElement, useAi: boolean): Promise<void> {
    this.video = video;
    this.canvas.width = 64;
    this.canvas.height = 48;
    if (useAi) void this.loadPose();
  }

  private async loadPose(): Promise<void> {
    try {
      const { PoseLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(VISION_WASM);
      this.pose = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
    } catch (err) {
      console.warn('[carecam] 자세 분석 모델을 불러오지 못했습니다. 화면 움직임만 사용합니다.', err);
    }
  }

  get aiReady(): boolean {
    return !!this.pose;
  }

  sample(now: number): VideoFeatures {
    const v = this.video;
    if (!v || v.readyState < 2 || !this.ctx2d) return {};
    const out: VideoFeatures = {};

    this.ctx2d.drawImage(v, 0, 0, 64, 48);
    const rgba = this.ctx2d.getImageData(0, 0, 64, 48).data;
    const gray = new Uint8ClampedArray(64 * 48);
    for (let i = 0; i < gray.length; i++) gray[i] = (rgba[i * 4] * 3 + rgba[i * 4 + 1] * 6 + rgba[i * 4 + 2]) / 10;
    if (this.prevGray) out.frameMotion = Math.round(frameDiff(this.prevGray, gray) * 1000) / 1000;
    this.prevGray = gray;

    if (this.pose) {
      try {
        const res = this.pose.detectForVideo(v, now);
        const pf = poseFeatures(res.landmarks[0]);
        out.personVisible = pf.personVisible;
        if (pf.personVisible) {
          out.personLying = pf.personLying;
          out.personNear = pf.personNear;
          const speed = armSpeed(this.prevPose, pf);
          if (speed !== undefined) out.armSpeed = Math.round(speed * 100) / 100;
        }
        this.prevPose = pf.personVisible ? pf : undefined;
      } catch {
        /* 한 프레임 실패는 무시 */
      }
    }
    return out;
  }

  stop(): void {
    this.pose?.close();
    this.pose = undefined;
    this.prevGray = undefined;
    this.prevPose = undefined;
    this.video = undefined;
  }
}
