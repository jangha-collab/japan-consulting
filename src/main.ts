import './styles.css';
import {
  accountLabel,
  authEnabled,
  authErrorMessage,
  completeAppAuthCallback,
  fetchMemberCount,
  formatMemberCount,
  getSession,
  isRecoveringPassword,
  onAuthChange,
  rememberLastEmail,
} from './auth/auth';
import { App } from '@capacitor/app';
import { runRetention } from './storage/retention';
import { loadSettings } from './storage/settings';
import { recoverUnfinished } from './storage/videoStore';
import { installBackButton } from './native/backButton';
import { isNativeApp, supportsBackgroundRecording } from './native/platform';
import { mountAuthScreen } from './ui/authScreen';
import { mountFontSizeControl } from './ui/fontSize';
import { mountLibraryScreen } from './ui/libraryScreen';
import { mountRecordScreen } from './ui/recordScreen';
import { mountReportScreen } from './ui/reportScreen';
import { mountSettingsScreen } from './ui/settingsScreen';
import { toast } from './util';

const TABS = [
  { route: '', label: '녹화', icon: '●' },
  { route: 'library', label: '기록', icon: '▤' },
  { route: 'report', label: '분석', icon: '▥' },
  { route: 'settings', label: '설정', icon: '⚙' },
] as const;
type Route = (typeof TABS)[number]['route'];

const app = document.getElementById('app')!;
let booted = false;

/** 실제 가입자 수를 상단에 표시(임의로 부풀리지 않는다). */
async function showMemberCount(): Promise<void> {
  const n = await fetchMemberCount();
  const badge = app.querySelector<HTMLElement>('#memberBadge');
  if (!badge || n === null) return;
  badge.textContent = formatMemberCount(n);
  badge.hidden = false;
}

function bootApp(account?: string, email?: string): void {
  if (booted) return;
  booted = true;
  rememberLastEmail(email);
  document.body.classList.remove('no-tabs');
  app.innerHTML = `
    <header class="top"><h1>케어캠</h1><span class="sub">요양보호사 보호용 바디캠</span><span class="member-badge" id="memberBadge" hidden></span></header>
    <main>
      ${TABS.map((t) => `<section class="screen" data-route="${t.route}" aria-label="${t.label}" hidden></section>`).join('')}
    </main>
    <nav class="tabs">${TABS.map((t) => `<a href="#/${t.route}" data-route="${t.route}"><span aria-hidden="true">${t.icon}</span>${t.label}</a>`).join('')}</nav>
  `;
  const screenEl = (r: Route) => app.querySelector<HTMLElement>(`.screen[data-route="${r}"]`)!;

  // 녹화 화면은 녹화 중 다른 탭으로 가도 카메라 미리보기가 유지되도록 숨기기만 한다.
  const record = mountRecordScreen(screenEl(''), () => void housekeeping());
  const library = mountLibraryScreen(screenEl('library'), (id) => record.recorder.activeSegmentId === id);
  const report = mountReportScreen(screenEl('report'));
  const settings = mountSettingsScreen(screenEl('settings'), () => void record.refresh(), () => record.recorder.status.recording, account);
  const refreshers: Record<Route, () => Promise<void>> = {
    '': record.refresh,
    library: library.refresh,
    report: report.refresh,
    settings: settings.refresh,
  };

  function currentRoute(): Route {
    const r = location.hash.replace(/^#\/?/, '');
    return (TABS.some((t) => t.route === r) ? r : '') as Route;
  }

  function show(): void {
    const route = currentRoute();
    for (const t of TABS) {
      screenEl(t.route).hidden = t.route !== route;
      app.querySelector(`.tabs a[data-route="${t.route}"]`)!.toggleAttribute('aria-current', t.route === route);
    }
    void refreshers[route]();
  }

  /** 강제 종료된 녹화 복구 + 자동삭제 */
  async function housekeeping(): Promise<void> {
    try {
      // 녹화 중에는 진행 중인 파일과 겹치지 않도록 복구를 건너뛴다.
      if (!record.recorder.status.recording) await recoverUnfinished();
      const { retentionDays } = await loadSettings();
      const r = await runRetention(retentionDays);
      if (r.deletedSegments) toast(`보관 기간(${retentionDays}일)이 지난 영상 ${r.deletedSegments}개를 자동삭제했습니다.`);
    } catch (err) {
      console.error(err);
    }
    void refreshers[currentRoute()]();
  }

  window.addEventListener('hashchange', show);
  if (supportsBackgroundRecording()) installBackButton(() => record.recorder.status.recording);
  window.addEventListener('beforeunload', (e) => {
    if (record.recorder.status.recording) e.preventDefault();
  });

  (async () => {
    const s = await loadSettings();
    if (!s.noticeAccepted && currentRoute() === '') location.hash = '#/settings';
    show();
    await housekeeping();
    setInterval(() => void housekeeping(), 60 * 60_000);
  })();

  void showMemberCount();
  setInterval(() => void showMemberCount(), 30 * 60_000);
}

mountFontSizeControl();

(async () => {
  if (!authEnabled) {
    // Supabase 미설정: 회원가입 없이 기기 단독 모드(개발·자체 배포용)
    bootApp();
    return;
  }
  // 앱: 카카오 로그인 후 브라우저에서 앱으로 돌아오는 링크 처리
  if (isNativeApp()) {
    void App.addListener('appUrlOpen', ({ url }) => {
      completeAppAuthCallback(url).catch((err) => toast(authErrorMessage(err)));
    });
  }
  const session = await getSession();
  if (session) bootApp(accountLabel(session), session.user.email);
  else {
    document.body.classList.add('no-tabs');
    mountAuthScreen(app);
  }
  onAuthChange((s) => {
    // 비밀번호 재설정 중에는 새 비밀번호를 저장한 뒤 authScreen 이 앱을 연다.
    if (s && !booted && !isRecoveringPassword()) bootApp(accountLabel(s), s.user.email);
    if (!s && booted) location.reload();
  });
})();

// 설치형 앱은 파일이 앱 안에 들어 있어 서비스워커가 필요 없다.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeApp()) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
