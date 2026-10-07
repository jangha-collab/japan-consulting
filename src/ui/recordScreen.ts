import { getPattern } from '../patterns';
import { supportsBackgroundRecording } from '../native/platform';
import { NativeSessionRecorder } from '../recorder/nativeRecorder';
import { SessionRecorder, type Recorder, type RecorderStatus } from '../recorder/sessionRecorder';
import { selectExpiringSoon } from '../storage/retention';
import { loadSettings } from '../storage/settings';
import { listSegments } from '../storage/videoStore';
import { SEVERITY_LABEL, el, esc, fmtBytes, fmtDuration, fmtTime, toast } from '../util';

export interface RecordScreen {
  recorder: Recorder;
  refresh(): Promise<void>;
}

const HINT_WEB =
  '휴대폰을 가슴 주머니나 목걸이형 거치대에 <b>렌즈가 바깥을 향하게</b> 고정하세요. 녹화 중에는 화면이 꺼지지 않게 유지됩니다(화면을 잠그면 녹화가 멈춥니다).';
const HINT_BACKGROUND =
  '휴대폰을 가슴 주머니나 목걸이형 거치대에 <b>렌즈가 바깥을 향하게</b> 고정하세요. <b>녹화 중에는 화면을 꺼도 계속 녹화</b>되며, 알림창에 "케어캠 녹화 중"이 표시됩니다.';

export function mountRecordScreen(root: HTMLElement, onStopped: () => void): RecordScreen {
  const background = supportsBackgroundRecording();
  root.innerHTML = `
    <div class="banner warn" id="expiring" hidden></div>
    <div class="preview-wrap">
      <video id="preview" playsinline muted autoplay></video>
      <div class="preview-empty" id="previewEmpty">${background ? '화면을 꺼도 녹화되는 모드' : '카메라 미리보기'}<br><small>근무 시작을 누르면 녹화가 시작됩니다</small></div>
      <div class="preview-empty" id="bgRecording" hidden>백그라운드 녹화 진행 중<br><small>화면을 꺼도 녹화가 계속됩니다</small></div>
      <span class="rec-badge" id="recBadge" hidden>● 녹화 중</span>
    </div>
    <p class="elapsed" id="elapsed" aria-live="polite">00:00:00</p>
    <button class="big-btn" id="toggle" type="button" aria-pressed="false">
      <span class="big-btn-icon" aria-hidden="true"></span>
      <span class="big-btn-label">근무 시작</span>
    </button>
    <div class="chips" id="sensors"></div>
    <p class="hint" id="hint">${background ? HINT_BACKGROUND : HINT_WEB}</p>
    <section class="card">
      <h2>이번 근무에서 감지된 상황</h2>
      <ul class="event-list" id="liveEvents"><li class="muted">아직 없습니다.</li></ul>
    </section>
    <p class="storage muted" id="storage"></p>
  `;
  const preview = el<HTMLVideoElement>(root, '#preview');
  const btn = el<HTMLButtonElement>(root, '#toggle');
  const elapsed = el(root, '#elapsed');
  let timer: number | undefined;
  let busy = false;

  const render = (s: RecorderStatus) => {
    btn.classList.toggle('recording', s.recording);
    btn.setAttribute('aria-pressed', String(s.recording));
    el(btn, '.big-btn-label').textContent = s.recording ? '근무 종료' : '근무 시작';
    el(root, '#recBadge').hidden = !s.recording;
    el(root, '#previewEmpty').hidden = s.recording;
    el(root, '#bgRecording').hidden = !(s.recording && s.background);
    document.body.classList.toggle('is-recording', s.recording);
    el(root, '#sensors').innerHTML = s.recording
      ? (s.background
          ? [chip('영상 녹화', true), chip('소리', !!s.audio), chip('몸 움직임 센서', s.motion), chip('화면 꺼짐 녹화', true)]
          : [
              chip('영상 녹화', true),
              chip('소리', !!s.audio),
              chip('몸 움직임 센서', s.motion),
              chip('AI 자세 분석', s.aiVideo, '불러오는 중'),
              chip('AI 소리 분석', s.aiAudio, '불러오는 중'),
            ]
        ).join('')
      : '';
    const list = el(root, '#liveEvents');
    const events = s.events.filter((e) => e.severity !== 'info');
    list.innerHTML = events.length
      ? events
          .slice()
          .reverse()
          .map(
            (e) =>
              `<li><span class="sev sev-${e.severity}">${SEVERITY_LABEL[e.severity]}</span> <b>${esc(getPattern(e.patternId)?.name ?? e.patternId)}</b> <span class="muted">${fmtTime(e.t)}${e.note ? ' · ' + esc(e.note) : ''}</span></li>`,
          )
          .join('')
      : '<li class="muted">아직 없습니다.</li>';
  };

  let wasRecording = false;
  const onStatus = (s: RecorderStatus) => {
    render(s);
    if (s.recording && !wasRecording) startElapsed(s.startedAt ?? Date.now());
    if (!s.recording && wasRecording) {
      clearInterval(timer);
      if (s.interrupted) toast('카메라가 중단되어 녹화를 저장하고 종료했습니다. 다시 시작해 주세요.');
      onStopped();
    }
    wasRecording = s.recording;
  };
  const recorder: Recorder = background ? new NativeSessionRecorder(onStatus) : new SessionRecorder(onStatus);

  function startElapsed(start: number): void {
    clearInterval(timer);
    elapsed.textContent = fmtDuration(Date.now() - start);
    timer = window.setInterval(() => (elapsed.textContent = fmtDuration(Date.now() - start)), 500);
  }

  btn.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    btn.disabled = true;
    try {
      if (recorder.status.recording) {
        el(btn, '.big-btn-label').textContent = '저장 중…';
        await recorder.stop();
        toast('근무 녹화를 저장했습니다.');
      } else {
        const settings = await loadSettings();
        if (!settings.noticeAccepted) {
          location.hash = '#/settings';
          toast('먼저 이용 안내를 확인해 주세요.');
          return;
        }
        await navigator.storage?.persist?.().catch(() => false);
        await recorder.start(settings, preview);
      }
    } catch (err) {
      console.error(err);
      toast(cameraError(err));
      el(btn, '.big-btn-label').textContent = '근무 시작';
    } finally {
      busy = false;
      btn.disabled = false;
    }
  });

  async function refresh(): Promise<void> {
    const [settings, segments] = await Promise.all([loadSettings(), listSegments()]);
    const soon = selectExpiringSoon(segments, settings.retentionDays, Date.now());
    const banner = el(root, '#expiring');
    banner.hidden = soon.length === 0;
    banner.innerHTML = `24시간 안에 영상 <b>${soon.length}개</b>가 자동삭제됩니다. 필요한 영상은 <a href="#/library">기록</a>에서 <b>보호</b>하거나 저장하세요.`;
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    const used = segments.reduce((a, s) => a + s.size, 0);
    el(root, '#storage').textContent =
      `저장된 영상 ${segments.length}개 · ${fmtBytes(used)}` +
      (est?.quota ? ` · 남은 공간 약 ${fmtBytes(Math.max(0, est.quota - (est.usage ?? 0)))}` : '') +
      ` · 영상 보관 ${settings.retentionDays}일`;
    if (!recorder.status.recording) elapsed.textContent = '00:00:00';
  }

  render(recorder.status);
  void recorder.restore?.().catch(() => {});
  return { recorder, refresh };
}

function chip(label: string, on: boolean, pending = '꺼짐'): string {
  return `<span class="chip ${on ? 'on' : ''}">${on ? '✓' : '·'} ${label}${on ? '' : ` (${pending})`}</span>`;
}

function cameraError(err: unknown): string {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError') return '카메라/마이크 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요.';
  if (name === 'NotFoundError') return '사용할 수 있는 카메라를 찾지 못했습니다.';
  if (name === 'NotReadableError') return '다른 앱이 카메라를 사용 중입니다.';
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return '카메라는 https 주소에서만 사용할 수 있습니다.';
  return '녹화를 시작하지 못했습니다. 다시 시도해 주세요.';
}
