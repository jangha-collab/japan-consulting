import { buildMonthlyReport, eventsToCsv, type MonthlyReport, type PatternStat } from '../analysis/monthlyReport';
import { PATTERNS } from '../patterns';
import type { PatternDefinition } from '../patterns/types';
import { eventsBetween, minutesBetween } from '../storage/eventStore';
import { listSessions } from '../storage/videoStore';
import { SEVERITY_LABEL, download, el, esc } from '../util';
import { HOUR_LABELS, WEEKDAY_LABELS, barChart } from './charts';

const DAY = 86_400_000;

export function mountReportScreen(root: HTMLElement) {
  root.innerHTML = `
    <div class="report-head">
      <label class="field inline">기간
        <select id="range">
          <option value="30">최근 30일</option>
          <option value="60">최근 60일</option>
          <option value="90">최근 90일</option>
        </select>
      </label>
      <div class="row">
        <button type="button" id="csv">표 저장(엑셀)</button>
        <button type="button" id="json">데이터 저장</button>
        <button type="button" id="print">인쇄·PDF</button>
      </div>
    </div>
    <div id="report"></div>
  `;
  let lastRange = { from: 0, to: 0 };

  async function refresh(): Promise<void> {
    const days = Number(el<HTMLSelectElement>(root, '#range').value);
    const to = Date.now();
    const from = to - days * DAY;
    lastRange = { from, to };
    const [events, minutes, sessions] = await Promise.all([eventsBetween(from, to), minutesBetween(from, to), listSessions()]);
    el(root, '#report').innerHTML = renderReport(buildMonthlyReport({ events, minutes, sessions, from, to }));
  }

  el(root, '#range').addEventListener('change', () => void refresh());
  el(root, '#csv').addEventListener('click', async () => {
    const events = await eventsBetween(lastRange.from, lastRange.to);
    download(new Blob([eventsToCsv(events)], { type: 'text/csv' }), `carecam_events_${stamp()}.csv`);
  });
  el(root, '#json').addEventListener('click', async () => {
    const [events, minutes, sessions] = await Promise.all([
      eventsBetween(lastRange.from, lastRange.to),
      minutesBetween(lastRange.from, lastRange.to),
      listSessions(),
    ]);
    const report = buildMonthlyReport({ events, minutes, sessions, ...lastRange });
    const data = {
      generatedAt: new Date().toISOString(),
      range: lastRange,
      summary: { ...report, caregiver: { ...report.caregiver, stats: report.caregiver.stats.map(slimStat) }, resident: { ...report.resident, stats: report.resident.stats.map(slimStat) }, aggregates: report.aggregates.map((a) => ({ id: a.pattern.id, summary: a.summary, score: a.score })) },
      events,
    };
    download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `carecam_report_${stamp()}.json`);
  });
  el(root, '#print').addEventListener('click', () => {
    root.querySelectorAll('details').forEach((d) => (d.open = true));
    window.print();
  });

  return { refresh };
}

function slimStat(s: PatternStat) {
  return { id: s.pattern.id, name: s.pattern.name, count: s.count, perHour: s.perHour, peakHour: s.peakHour, weekly: s.weekly, trendPct: s.trendPct };
}

function stamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function renderReport(r: MonthlyReport): string {
  const range = `${new Date(r.from).toLocaleDateString('ko-KR')} ~ ${new Date(r.to).toLocaleDateString('ko-KR')}`;
  return `
    <p class="muted print-only">케어캠 행동 패턴 리포트 · ${range}</p>
    <div class="stats">
      ${stat('녹화 시간', `${r.recordedHours.toFixed(1)}시간`)}
      ${stat('근무일', `${r.daysRecorded}일`)}
      ${stat('평균 근무', `${r.caregiver.avgShiftHours.toFixed(1)}시간`)}
      ${stat('활동 비율', `${Math.round(r.caregiver.activeRatio * 100)}%`)}
    </div>
    <section class="card">
      <h2>요약</h2>
      <ul class="highlights">${r.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    </section>

    <section class="card">
      <h2>요양보호사 행동 패턴</h2>
      <h3>시간대별 활동 비율</h3>
      ${barChart(r.caregiver.activeByHour.map((v) => (v === null ? null : Math.round(v * 100))), { labels: HOUR_LABELS, labelEvery: 3, unit: '%', ariaLabel: '시간대별 활동 비율' })}
      ${statTable(r.caregiver.stats)}
    </section>

    <section class="card">
      <h2>입소자 행동 패턴</h2>
      <h3>시간대별 이상행동</h3>
      ${barChart(r.resident.byHour, { labels: HOUR_LABELS, labelEvery: 3, unit: '건', highlightMax: true, ariaLabel: '시간대별 입소자 이상행동 건수' })}
      <h3>요일별 이상행동</h3>
      ${barChart(r.resident.byWeekday, { labels: WEEKDAY_LABELS, unit: '건', highlightMax: true, ariaLabel: '요일별 입소자 이상행동 건수' })}
      ${statTable(r.resident.stats)}
      <h3>장기 패턴</h3>
      ${
        r.aggregates.length
          ? `<ul class="highlights">${r.aggregates.map((a) => `<li><b>${esc(a.pattern.name)}</b> — ${esc(a.summary)}</li>`).join('')}</ul>`
          : '<p class="muted">판정된 장기 패턴이 없습니다(데이터가 7일 이상 쌓이면 판정합니다).</p>'
      }
    </section>

    <section class="card defs">
      <h2>패턴 정의</h2>
      <p class="muted">각 패턴은 아래 기준으로 자동 판정됩니다. 판정 기준 문서는 저장소의 <code>docs/patterns/</code> 폴더에 패턴별 파일로 정리되어 있습니다.</p>
      <h3>요양보호사</h3>
      ${PATTERNS.filter((p) => p.subject === 'caregiver').map(defBlock).join('')}
      <h3>입소자</h3>
      ${PATTERNS.filter((p) => p.subject === 'resident').map(defBlock).join('')}
    </section>
    <p class="muted disclaimer">※ 이 분석은 휴대폰 센서와 AI의 자동 추정으로 참고용입니다. 의학적 진단이나 법적 판단을 대신하지 않으며, 중요한 상황은 반드시 영상으로 확인하세요.</p>
  `;
}

function stat(label: string, value: string): string {
  return `<div class="stat"><span class="stat-value">${value}</span><span class="stat-label">${label}</span></div>`;
}

function statTable(stats: PatternStat[]): string {
  const rows = stats
    .map(
      (s) => `<tr>
        <th scope="row"><span class="sev sev-${s.pattern.severity}">${SEVERITY_LABEL[s.pattern.severity]}</span> ${esc(s.pattern.name)}</th>
        <td>${s.count}</td>
        <td>${s.perHour.toFixed(2)}</td>
        <td>${s.peakHour === null ? '-' : `${s.peakHour}시`}</td>
        <td>${s.trendPct === null ? '-' : `${s.trendPct > 0 ? '▲' : s.trendPct < 0 ? '▼' : ''}${Math.abs(s.trendPct)}%`}</td>
      </tr>`,
    )
    .join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th scope="col">패턴</th><th scope="col">건수</th><th scope="col">시간당</th><th scope="col">많은 시간</th><th scope="col">2주 추세</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function defBlock(p: PatternDefinition): string {
  return `<details>
    <summary><span class="sev sev-${p.severity}">${SEVERITY_LABEL[p.severity]}</span> ${esc(p.name)}</summary>
    <dl>
      <dt>정의</dt><dd>${esc(p.description)}</dd>
      <dt>사용 신호</dt><dd>${esc(p.signals.join(', '))}</dd>
      <dt>근거</dt><dd>${esc(p.rationale)}</dd>
      <dt>한계</dt><dd>${esc(p.limitations)}</dd>
      <dt>권장 대응</dt><dd>${esc(p.guidance)}</dd>
    </dl>
  </details>`;
}
