import { AGGREGATE_PATTERNS, PATTERNS } from '../patterns';
import type { DetectedEvent, MinuteBucket, PatternDefinition, Subject } from '../patterns/types';

export interface PatternStat {
  pattern: PatternDefinition;
  count: number;
  /** 녹화 1시간당 발생 건수 */
  perHour: number;
  /** 가장 많이 발생한 시간대(0~23시), 없으면 null */
  peakHour: number | null;
  /** 주차별 건수(오래된 주 → 최근 주, 4~5개) */
  weekly: number[];
  /** 지난 2주 대비 최근 2주 증감률(%) */
  trendPct: number | null;
}

export interface AggregateResult {
  pattern: PatternDefinition;
  summary: string;
  score: number;
}

export interface MonthlyReport {
  from: number;
  to: number;
  recordedHours: number;
  daysRecorded: number;
  /** 시간대별(0~23시) 녹화 분 */
  recordedByHour: number[];
  caregiver: {
    activeRatio: number;
    /** 시간대별 활동 비율 0~1 (녹화 없는 시간대는 null) */
    activeByHour: (number | null)[];
    avgShiftHours: number;
    stats: PatternStat[];
  };
  resident: {
    /** 시간대별 이상행동 건수 */
    byHour: number[];
    /** 요일별(일~토) 이상행동 건수 */
    byWeekday: number[];
    stats: PatternStat[];
  };
  aggregates: AggregateResult[];
  highlights: string[];
}

const DAY = 86_400_000;

function hourOf(t: number): number {
  return new Date(t).getHours();
}

export interface ReportInput {
  events: DetectedEvent[];
  minutes: MinuteBucket[];
  sessions: { start: number; end?: number }[];
  from: number;
  to: number;
}

export function buildMonthlyReport({ events, minutes, sessions, from, to }: ReportInput): MonthlyReport {
  events = events.filter((e) => e.t >= from && e.t <= to);
  minutes = minutes.filter((m) => m.t >= from && m.t <= to);
  const recordedSec = minutes.reduce((a, m) => a + m.samples, 0);
  const recordedHours = recordedSec / 3600;

  const recordedByHour = new Array(24).fill(0);
  const activeSecByHour = new Array(24).fill(0);
  const sampleSecByHour = new Array(24).fill(0);
  let activeSec = 0;
  for (const m of minutes) {
    const h = hourOf(m.t);
    recordedByHour[h] += 1;
    activeSecByHour[h] += m.activeSec;
    sampleSecByHour[h] += m.samples;
    activeSec += m.activeSec;
  }
  const daysRecorded = new Set(minutes.map((m) => new Date(m.t).toDateString())).size;

  const weeks = Math.max(1, Math.ceil((to - from) / (7 * DAY)));
  const statFor = (p: PatternDefinition): PatternStat => {
    const list = events.filter((e) => e.patternId === p.id);
    const hours = new Array(24).fill(0);
    const weekly = new Array(weeks).fill(0);
    for (const e of list) {
      hours[hourOf(e.t)]++;
      weekly[Math.min(weeks - 1, Math.floor((e.t - from) / (7 * DAY)))]++;
    }
    const peak = Math.max(...hours);
    const mid = to - 14 * DAY;
    const recent = list.filter((e) => e.t >= mid).length;
    const prior = list.filter((e) => e.t < mid && e.t >= mid - 14 * DAY).length;
    return {
      pattern: p,
      count: list.length,
      perHour: recordedHours > 0 ? list.length / recordedHours : 0,
      peakHour: peak > 0 ? hours.indexOf(peak) : null,
      weekly,
      trendPct: prior > 0 ? Math.round(((recent - prior) / prior) * 100) : null,
    };
  };
  const statsOf = (subject: Subject) =>
    PATTERNS.filter((p) => p.subject === subject && p.kind === 'realtime').map(statFor);

  const residentEvents = events.filter((e) => e.subject === 'resident');
  const byHour = new Array(24).fill(0);
  const byWeekday = new Array(7).fill(0);
  for (const e of residentEvents) {
    byHour[hourOf(e.t)]++;
    byWeekday[new Date(e.t).getDay()]++;
  }

  const finished = sessions.filter((s) => s.end && s.start >= from && s.start <= to);
  const avgShiftHours = finished.length
    ? finished.reduce((a, s) => a + (s.end! - s.start), 0) / finished.length / 3600_000
    : 0;

  const aggregates: AggregateResult[] = [];
  for (const p of AGGREGATE_PATTERNS) {
    const f = p.evaluate({ events, minutes, from, to });
    if (f) aggregates.push({ pattern: p, summary: f.summary, score: f.score });
  }

  const report: MonthlyReport = {
    from,
    to,
    recordedHours,
    daysRecorded,
    recordedByHour,
    caregiver: {
      activeRatio: recordedSec ? activeSec / recordedSec : 0,
      activeByHour: sampleSecByHour.map((s, h) => (s ? activeSecByHour[h] / s : null)),
      avgShiftHours,
      stats: statsOf('caregiver'),
    },
    resident: { byHour, byWeekday, stats: statsOf('resident') },
    aggregates,
    highlights: [],
  };
  report.highlights = buildHighlights(report);
  return report;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function buildHighlights(r: MonthlyReport): string[] {
  const out: string[] = [];
  if (r.recordedHours === 0) return ['아직 분석할 녹화 기록이 없습니다.'];
  const all = [...r.caregiver.stats, ...r.resident.stats].filter((s) => s.pattern.severity === 'high' && s.count > 0);
  for (const s of all) {
    out.push(
      `${s.pattern.name} ${s.count}건${s.peakHour !== null ? ` (주로 ${s.peakHour}시대)` : ''} — 영상 확인 및 보호 표시를 권장합니다.`,
    );
  }
  for (const s of [...r.caregiver.stats, ...r.resident.stats]) {
    if (s.trendPct !== null && s.trendPct >= 50 && s.count >= 4) {
      out.push(`${s.pattern.name}이(가) 최근 2주간 ${s.trendPct}% 증가했습니다.`);
    }
  }
  const maxDay = Math.max(...r.resident.byWeekday);
  if (maxDay >= 3) out.push(`입소자 이상행동은 ${WEEKDAYS[r.resident.byWeekday.indexOf(maxDay)]}요일에 가장 많았습니다.`);
  const maxHour = Math.max(...r.resident.byHour);
  if (maxHour >= 3) out.push(`입소자 이상행동이 가장 많은 시간대는 ${r.resident.byHour.indexOf(maxHour)}시대입니다.`);
  for (const a of r.aggregates) out.push(`${a.pattern.name}: ${a.summary}`);
  const lifting = r.caregiver.stats.find((s) => s.pattern.id === 'caregiver.heavyLifting');
  if (lifting && lifting.perHour >= 10) {
    out.push(`허리 숙임이 시간당 평균 ${lifting.perHour.toFixed(1)}회로 많습니다. 보조기구·2인 케어를 요청해 보세요.`);
  }
  if (out.length === 0) out.push('이번 기간에는 눈에 띄는 이상 패턴이 없었습니다.');
  return out;
}

/** 이벤트 목록을 CSV로 */
export function eventsToCsv(events: DetectedEvent[]): string {
  const name = (id: string) => PATTERNS.find((p) => p.id === id)?.name ?? id;
  const rows = [['일시', '대상', '패턴', '심각도', '지속(초)', '점수', '메모']];
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    rows.push([
      new Date(e.t).toLocaleString('ko-KR'),
      e.subject === 'caregiver' ? '요양보호사' : '입소자',
      name(e.patternId),
      e.severity,
      String(e.durationSec),
      String(e.score),
      e.note ?? '',
    ]);
  }
  return '﻿' + rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\n');
}
