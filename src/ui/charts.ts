import { esc } from '../util';

export interface BarOptions {
  labels: string[];
  /** 레이블을 몇 개마다 표시할지 */
  labelEvery?: number;
  unit?: string;
  highlightMax?: boolean;
  ariaLabel: string;
}

/** 의존성 없는 단순 SVG 막대 차트 */
export function barChart(values: (number | null)[], opts: BarOptions): string {
  const w = 320;
  const h = 120;
  const pad = { top: 10, bottom: 20, left: 4, right: 4 };
  const n = values.length;
  const max = Math.max(1e-9, ...values.map((v) => v ?? 0));
  const bw = (w - pad.left - pad.right) / n;
  const every = opts.labelEvery ?? 1;
  const maxIdx = values.indexOf(Math.max(...values.map((v) => v ?? 0)));
  let bars = '';
  values.forEach((v, i) => {
    const x = pad.left + i * bw;
    const val = v ?? 0;
    const bh = ((h - pad.top - pad.bottom) * val) / max;
    const y = h - pad.bottom - bh;
    const cls = v === null ? 'bar-empty' : opts.highlightMax && i === maxIdx && val > 0 ? 'bar-hi' : 'bar';
    bars += `<rect class="${cls}" x="${(x + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(v === null ? 0 : 1, bh).toFixed(1)}" rx="2"><title>${esc(opts.labels[i])}: ${v === null ? '기록 없음' : Number.isInteger(val) ? val : val.toFixed(2)}${opts.unit ?? ''}</title></rect>`;
    if (i % every === 0) {
      bars += `<text class="axis" x="${(x + bw / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle">${esc(opts.labels[i])}</text>`;
    }
  });
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(opts.ariaLabel)}">${bars}</svg>`;
}

export const HOUR_LABELS = Array.from({ length: 24 }, (_, i) => String(i));
export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
