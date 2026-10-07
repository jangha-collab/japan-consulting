import { authErrorMessage, fetchMemberCount, formatMemberCount, resetPassword, signIn, signUp } from '../auth/auth';
import { saveSettings } from '../storage/settings';
import { el, toast } from '../util';
import { NOTICE_HTML } from './settingsScreen';

/** 회원가입·로그인 화면. 가입자 수를 맨 위에 보여준다. */
export function mountAuthScreen(root: HTMLElement): void {
  root.innerHTML = `
    <div class="auth">
      <div class="auth-hero">
        <svg viewBox="0 0 512 512" width="64" height="64" aria-hidden="true"><rect width="512" height="512" rx="96" fill="#0f766e"/><path d="M256 92l136 52v100c0 92-58 160-136 184-78-24-136-92-136-184V144z" fill="#ecfdf5"/><circle cx="256" cy="260" r="58" fill="#0f766e"/><circle cx="256" cy="260" r="26" fill="#dc2626"/></svg>
        <h1>케어캠</h1>
        <p>요양보호사가 스스로를 지키는 무료 바디캠</p>
        <p class="member-count" id="authCount" aria-live="polite">가입자 수 확인 중…</p>
      </div>
      <div class="segmented" role="tablist">
        <button type="button" role="tab" id="tabSignup" aria-selected="true">회원가입</button>
        <button type="button" role="tab" id="tabLogin" aria-selected="false">로그인</button>
      </div>
      <form class="card" id="form" novalidate>
        <label class="field">이메일
          <input type="email" id="email" autocomplete="email" required inputmode="email">
        </label>
        <label class="field">비밀번호 <small class="muted" id="pwHint">8자 이상</small>
          <input type="password" id="password" autocomplete="new-password" minlength="8" required>
        </label>
        <div id="signupOnly">
          <label class="field">비밀번호 확인
            <input type="password" id="password2" autocomplete="new-password" minlength="8">
          </label>
          <details class="terms">
            <summary>이용 안내 및 개인정보 처리 보기</summary>
            <p><b>수집 항목:</b> 이메일 주소(로그인용) 1가지. <b>보관:</b> 회원 탈퇴 시 즉시 삭제.</p>
            <p>영상·소리·분석 기록은 서버로 보내지 않고 이 휴대폰에만 저장됩니다.</p>
            ${NOTICE_HTML}
          </details>
          <label class="switch"><input type="checkbox" id="agree"> 이용 안내와 개인정보 처리(이메일 수집)에 동의합니다</label>
        </div>
        <p class="error" id="error" role="alert" hidden></p>
        <button type="submit" class="primary" id="submit">무료로 가입하기</button>
        <button type="button" class="link small" id="forgot" hidden>비밀번호를 잊으셨나요?</button>
      </form>
      <p class="muted center small">회원가입·로그인에만 인터넷이 필요합니다. 한 번 로그인하면 인터넷 없이도 녹화할 수 있습니다.</p>
    </div>
  `;
  let mode: 'signup' | 'login' = 'signup';
  const err = el(root, '#error');
  const submit = el<HTMLButtonElement>(root, '#submit');

  const setMode = (m: typeof mode) => {
    mode = m;
    el(root, '#tabSignup').setAttribute('aria-selected', String(m === 'signup'));
    el(root, '#tabLogin').setAttribute('aria-selected', String(m === 'login'));
    el(root, '#signupOnly').hidden = m === 'login';
    el(root, '#forgot').hidden = m === 'signup';
    el(root, '#pwHint').hidden = m === 'login';
    el<HTMLInputElement>(root, '#password').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    submit.textContent = m === 'signup' ? '무료로 가입하기' : '로그인';
    err.hidden = true;
  };
  el(root, '#tabSignup').addEventListener('click', () => setMode('signup'));
  el(root, '#tabLogin').addEventListener('click', () => setMode('login'));

  const showError = (msg: string) => {
    err.textContent = msg;
    err.hidden = false;
  };

  el(root, '#form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = el<HTMLInputElement>(root, '#email').value.trim();
    const pw = el<HTMLInputElement>(root, '#password').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showError('이메일 주소를 확인해 주세요.');
    if (pw.length < 8) return showError('비밀번호는 8자 이상으로 입력해 주세요.');
    if (mode === 'signup') {
      if (pw !== el<HTMLInputElement>(root, '#password2').value) return showError('비밀번호가 서로 다릅니다.');
      if (!el<HTMLInputElement>(root, '#agree').checked) return showError('이용 안내와 개인정보 처리에 동의해 주세요.');
    }
    err.hidden = true;
    submit.disabled = true;
    try {
      if (mode === 'signup') {
        await saveSettings({ noticeAccepted: true });
        const { needsConfirm } = await signUp(email, pw);
        if (needsConfirm) {
          setMode('login');
          showError('인증 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.');
          err.classList.add('info');
        }
      } else {
        await signIn(email, pw);
      }
      // 로그인 성공 시 onAuthChange 가 앱을 연다.
    } catch (ex) {
      err.classList.remove('info');
      showError(authErrorMessage(ex));
    } finally {
      submit.disabled = false;
    }
  });

  el(root, '#forgot').addEventListener('click', async () => {
    const email = el<HTMLInputElement>(root, '#email').value.trim();
    if (!email) return showError('이메일을 먼저 입력해 주세요.');
    try {
      await resetPassword(email);
      toast('비밀번호 재설정 메일을 보냈습니다.');
    } catch (ex) {
      showError(authErrorMessage(ex));
    }
  });

  void fetchMemberCount().then((n) => {
    el(root, '#authCount').textContent = n === null ? '' : `현재 ${formatMemberCount(n)}이 함께하고 있어요`;
  });
}
