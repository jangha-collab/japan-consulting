/**
 * 행동 패턴 정의의 공통 타입.
 *
 * 패턴은 두 종류다.
 * - realtime: 녹화 중 1초마다 들어오는 특징값(FeatureSample) 창(window)을 보고 즉시 이벤트를 만든다.
 * - aggregate: 한 달치 이벤트·분 단위 기록을 보고 장기 패턴(예: 일몰증후군)을 판정한다.
 */

export type Subject = 'caregiver' | 'resident';
export type Severity = 'info' | 'low' | 'medium' | 'high';

/** 1초 단위 특징값. 센서가 없거나 분석이 꺼져 있으면 해당 필드는 비어 있다. */
export interface FeatureSample {
  /** 이 1초 구간의 시작 시각(epoch ms) */
  t: number;

  // --- 휴대폰 가속도 센서(요양보호사 본인 몸의 움직임) ---
  /** 1초 동안 가속도 크기(중력 포함, m/s²)의 최댓값 */
  accelPeak?: number;
  /** 1초 동안 가속도 크기의 최솟값(자유낙하 시 0에 가까워짐) */
  accelMin?: number;
  /** 연속 측정값 사이 가속도 크기 변화의 최댓값(m/s²) — 충격 지표 */
  accelJerk?: number;
  /** 가속도 크기의 표준편차(m/s²) — 활동량 지표 */
  activity?: number;
  /** 휴대폰이 똑바로 선 자세에서 앞뒤로 기울어진 각도(도). 가슴에 착용 시 허리 숙임 지표 */
  pitchDeg?: number;

  // --- 마이크 ---
  /** 1초 동안 최대 음량(dBFS, 0이 최대, 보통 대화는 -30 ~ -20) */
  loudnessDb?: number;
  /** 오디오 분류 점수 0~1 (shout, scream, crying, glass) */
  audio?: Partial<Record<AudioLabel, number>>;

  // --- 카메라(상대방: 주로 입소자) ---
  /** 직전 프레임 대비 변한 픽셀 비율 0~1 */
  frameMotion?: number;
  /** 화면에 사람이 보이는지 */
  personVisible?: boolean;
  /** 사람의 몸통이 수평(누운 자세)에 가까운지 */
  personLying?: boolean;
  /** 사람이 카메라 가까이(어깨 폭이 화면의 35% 이상) 있는지 */
  personNear?: boolean;
  /** 손목 이동 속도(어깨 폭 단위/초) */
  armSpeed?: number;
}

export type AudioLabel = 'shout' | 'scream' | 'crying' | 'glass';

export interface Detection {
  score: number;
  durationSec: number;
  note?: string;
}

export interface DetectedEvent {
  patternId: string;
  subject: Subject;
  severity: Severity;
  /** 이벤트가 시작된 시각(epoch ms) */
  t: number;
  durationSec: number;
  score: number;
  note?: string;
}

export interface RealtimeContext {
  /** 최근 windowSec 초의 특징값(오래된 것 → 최신 순) */
  window: FeatureSample[];
  now: number;
  sessionStart: number;
  /** 이번 근무(세션)에서 이미 감지된 이벤트 */
  sessionEvents: DetectedEvent[];
}

/** 분 단위 요약 기록. 영상이 삭제돼도 월간 분석에 사용된다. */
export interface MinuteBucket {
  /** 분 시작 시각(epoch ms) */
  t: number;
  /** 이 분에 기록된 초 수 */
  samples: number;
  /** 활동 상태(activity ≥ 기준)인 초 수 */
  activeSec: number;
  /** 사람이 화면에 보인 초 수 */
  personSec: number;
  avgDb: number | null;
  peakDb: number | null;
}

export interface AggregateInput {
  events: DetectedEvent[];
  minutes: MinuteBucket[];
  from: number;
  to: number;
}

export interface AggregateFinding {
  score: number;
  summary: string;
}

interface PatternMeta {
  id: string;
  subject: Subject;
  /** 화면/문서에 표시할 이름 */
  name: string;
  /** 패턴 정의(무엇을 이 패턴으로 보는가) */
  description: string;
  /** 사용하는 신호 */
  signals: string[];
  /** 판정 임계값 */
  thresholds: Record<string, number>;
  severity: Severity;
  /** 판정 근거 */
  rationale: string;
  /** 알려진 한계·오탐 가능성 */
  limitations: string;
  /** 감지 시 권장 대응 */
  guidance: string;
}

export interface RealtimePattern extends PatternMeta {
  kind: 'realtime';
  windowSec: number;
  /** 같은 패턴이 연속으로 중복 기록되지 않도록 하는 최소 간격(초) */
  cooldownSec: number;
  detect(ctx: RealtimeContext): Detection | null;
}

export interface AggregatePattern extends PatternMeta {
  kind: 'aggregate';
  evaluate(input: AggregateInput): AggregateFinding | null;
}

export type PatternDefinition = RealtimePattern | AggregatePattern;
