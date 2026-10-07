import { authEnabled, authErrorMessage, deleteAccount, signOut } from '../auth/auth';
import { supportsBackgroundRecording } from '../native/platform';
import { getDB } from '../storage/db';
import { runRetention } from '../storage/retention';
import { ANALYSIS_RETENTION_DAYS, QUALITY_PRESETS, loadSettings, saveSettings, type Quality } from '../storage/settings';
import { el, esc, fmtBytes, toast } from '../util';

export const NOTICE_HTML = `
  <ul class="notice">
    <li><b>모든 영상과 분석 결과는 이 휴대폰 안에만 저장</b>됩니다. 서버로 전송되지 않으며 개발자도 볼 수 없습니다. (AI 분석 프로그램 파일만 처음 한 번 내려받습니다.)</li>
    <li>입소자의 모습은 <b>개인정보(건강 관련 민감정보 포함)</b>입니다. 녹화 사실을 시설과 입소자·보호자에게 알리고 동의를 받는 것을 권장합니다. 녹화 중에는 화면에 녹화 표시가 나타납니다.</li>
    <li><b>통신비밀보호법</b>상 내가 참여한 대화의 녹음은 가능하지만, <b>내가 참여하지 않은 다른 사람들 사이의 대화를 녹음하는 것은 금지</b>됩니다. 자리를 비울 때는 녹화를 종료하세요.</li>
    <li>영상은 나를 보호하기 위한 <b>증거 목적으로만</b> 사용하고, 인터넷·SNS에 올리지 마세요.</li>
    <li>행동 패턴 분석은 센서·AI의 자동 추정으로 <b>참고용</b>이며, 의학적 진단이나 법적 판단이 아닙니다.</li>
  </ul>`;

export function mountSettingsScreen(root: HTMLElement, onChanged: () => void, isRecording: () => boolean, email?: string) {
  root.innerHTML = `
    <section class="card" id="accountCard" ${authEnabled ? '' : 'hidden'}>
      <h2>내 계정</h2>
      <p>${esc(email ?? '')}</p>
      <div class="row">
        <button type="button" id="logout">로그아웃</button>
        <button type="button" class="danger" id="deleteAccount">회원 탈퇴</button>
      </div>
      <p class="muted small">서버에는 이메일만 저장됩니다. 탈퇴해도 이 휴대폰의 영상은 그대로 남으며, 아래 '모든 영상·기록 삭제'로 지울 수 있습니다.</p>
    </section>
    <section class="card" id="noticeCard">
      <h2>이용 안내 (꼭 읽어 주세요)</h2>
      ${NOTICE_HTML}
      <button type="button" class="primary" id="accept">확인했습니다</button>
      <p class="muted" id="accepted" hidden>✓ 안내를 확인했습니다.</p>
    </section>
    <section class="card">
      <h2>영상 자동삭제</h2>
      <label class="field">영상 보관 기간
        <select id="retention">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<option value="${d}">${d}일</option>`).join('')}</select>
      </label>
      <p class="muted">보관 기간이 지난 영상은 자동으로 삭제됩니다. <b>🔒 보호</b> 표시한 영상은 삭제되지 않습니다. 분석 기록(영상 제외)은 ${ANALYSIS_RETENTION_DAYS}일간 보관되어 월간 분석에 사용됩니다.</p>
      <button type="button" id="runNow">지금 정리하기</button>
    </section>
    <section class="card">
      <h2>녹화 설정</h2>
      <label class="field">화질
        <select id="quality">${(Object.keys(QUALITY_PRESETS) as Quality[]).map((q) => `<option value="${q}">${QUALITY_PRESETS[q].label}</option>`).join('')}</select>
      </label>
      <label class="switch"><input type="checkbox" id="audio"> 소리 함께 녹음</label>
      <label class="switch"><input type="checkbox" id="ai"> AI 행동 분석 사용 (자세·소리 분류, 배터리 사용 증가)</label>
      ${
        supportsBackgroundRecording()
          ? `<p class="muted small">이 앱은 <b>화면을 꺼도 녹화</b>됩니다. 화면이 꺼진 동안에는 몸 움직임(충격·넘어짐·허리 숙임·휴식) 분석만 하고, AI 자세·소리 분석은 하지 않습니다.<br>
             녹화가 중간에 멈춘다면 휴대폰 <b>설정 → 애플리케이션 → 케어캠 → 배터리 → 제한 없음</b>으로 바꿔 주세요.</p>`
          : ''
      }
    </section>
    <section class="card">
      <h2>저장 공간</h2>
      <p id="usage" class="muted">확인 중…</p>
      <button type="button" class="danger" id="wipe">모든 영상·기록 삭제</button>
    </section>
  `;

  async function refresh(): Promise<void> {
    const s = await loadSettings();
    el<HTMLSelectElement>(root, '#retention').value = String(s.retentionDays);
    el<HTMLSelectElement>(root, '#quality').value = s.quality;
    el<HTMLInputElement>(root, '#audio').checked = s.recordAudio;
    el<HTMLInputElement>(root, '#ai').checked = s.aiAnalysis;
    el(root, '#accept').hidden = s.noticeAccepted;
    el(root, '#accepted').hidden = !s.noticeAccepted;
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    const persisted = await navigator.storage?.persisted?.().catch(() => false);
    el(root, '#usage').textContent = est
      ? `사용 중 ${fmtBytes(est.usage ?? 0)} / 사용 가능 ${fmtBytes(est.quota ?? 0)}${persisted ? ' · 영구 저장 허용됨' : ''}`
      : '저장 공간 정보를 확인할 수 없습니다.';
  }

  const save = async (patch: Parameters<typeof saveSettings>[0]) => {
    await saveSettings(patch);
    onChanged();
    await refresh();
  };

  el(root, '#accept').addEventListener('click', async () => {
    await save({ noticeAccepted: true });
    await navigator.storage?.persist?.().catch(() => false);
    toast('이제 녹화 탭에서 근무를 시작할 수 있습니다.');
  });
  el(root, '#retention').addEventListener('change', async (e) => {
    const days = Number((e.target as HTMLSelectElement).value);
    await save({ retentionDays: days });
    const r = await runRetention(days);
    toast(`보관 기간 ${days}일로 변경${r.deletedSegments ? ` · 영상 ${r.deletedSegments}개 삭제` : ''}`);
  });
  el(root, '#quality').addEventListener('change', (e) => void save({ quality: (e.target as HTMLSelectElement).value as Quality }));
  el(root, '#audio').addEventListener('change', (e) => void save({ recordAudio: (e.target as HTMLInputElement).checked }));
  el(root, '#ai').addEventListener('change', (e) => void save({ aiAnalysis: (e.target as HTMLInputElement).checked }));
  el(root, '#runNow').addEventListener('click', async () => {
    const r = await runRetention((await loadSettings()).retentionDays);
    toast(`정리 완료: 영상 ${r.deletedSegments}개 (${fmtBytes(r.freedBytes)}) 삭제`);
    onChanged();
    await refresh();
  });
  el(root, '#wipe').addEventListener('click', async () => {
    if (isRecording()) return toast('녹화를 종료한 뒤 삭제할 수 있습니다.');
    if (!confirm('모든 영상과 분석 기록을 삭제합니다. 보호된 영상도 삭제됩니다. 계속할까요?')) return;
    const db = await getDB();
    for (const store of ['sessions', 'segments', 'blobs', 'chunks', 'events', 'minutes'] as const) await db.clear(store);
    toast('모두 삭제했습니다.');
    onChanged();
    await refresh();
  });

  el(root, '#logout').addEventListener('click', async () => {
    if (isRecording()) return toast('녹화를 종료한 뒤 로그아웃할 수 있습니다.');
    await signOut();
  });
  el(root, '#deleteAccount').addEventListener('click', async () => {
    if (isRecording()) return toast('녹화를 종료한 뒤 탈퇴할 수 있습니다.');
    if (!confirm('회원 탈퇴하면 계정(이메일)이 즉시 삭제됩니다. 계속할까요?')) return;
    try {
      await deleteAccount();
    } catch (ex) {
      toast(authErrorMessage(ex));
    }
  });

  return { refresh };
}
