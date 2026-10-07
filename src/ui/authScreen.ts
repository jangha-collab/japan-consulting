import {
  authErrorMessage,
  fetchMemberCount,
  formatMemberCount,
  lastEmail,
  maskEmail,
  resetPasswordWithCode,
  sendPasswordResetCode,
  signIn,
  signInWithKakao,
  signUp,
} from '../auth/auth';
import { saveSettings } from '../storage/settings';
import { el, esc, toast } from '../util';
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
      <div id="socialBlock">
        <button type="button" class="kakao-btn" id="kakao">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#000" d="M12 3C6.48 3 2 6.48 2 10.78c0 2.76 1.84 5.18 4.6 6.56l-.94 3.44c-.08.3.26.54.52.37l4.07-2.69c.57.07 1.15.11 1.75.11 5.52 0 10-3.48 10-7.79S17.52 3 12 3z"/></svg>
          <span>카카오 로그인</span>
        </button>
        <p class="error center" id="kakaoError" role="alert" hidden></p>
        <p class="muted small center">카카오로 시작하면 아래 이용 안내와 개인정보 처리에 동의한 것으로 봅니다.</p>
        <p class="divider"><span>또는 이메일로</span></p>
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
        <button type="button" class="link small" id="forgot">아이디·비밀번호 찾기</button>
      </form>

      <div id="findView" hidden>
        <section class="card">
          <h2>아이디 찾기</h2>
          <p>케어캠 아이디는 <b>가입할 때 입력한 이메일 주소</b>입니다.</p>
          <p id="lastIdHint" class="hint-box" hidden></p>
          <p class="small"><b>카카오로 가입했다면</b> 로그인 화면의 <b>카카오 로그인</b> 버튼을 누르면 됩니다(아이디·비밀번호 필요 없음).</p>
          <p class="muted small">기억나지 않으면 메일함에서 <b>"케어캠"</b> 또는 <b>"Supabase"</b>로 검색해 가입 인증 메일을 받은 주소를 확인하세요.</p>
        </section>
        <form class="card" id="resetForm" novalidate>
          <h2>비밀번호 재설정</h2>
          <div id="resetStep1">
            <label class="field">가입한 이메일
              <input type="email" id="resetEmail" autocomplete="email" inputmode="email">
            </label>
            <button type="button" class="primary" id="sendCode">인증번호 받기</button>
          </div>
          <div id="resetStep2" hidden>
            <p class="small"><b id="sentTo"></b>(으)로 보낸 메일의 <b>인증번호</b>를 입력하고 새 비밀번호를 정하세요.</p>
            <label class="field">인증번호
              <input type="text" id="resetCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10">
            </label>
            <label class="field">새 비밀번호 <small class="muted">8자 이상</small>
              <input type="password" id="newPassword" autocomplete="new-password" minlength="8">
            </label>
            <label class="field">새 비밀번호 확인
              <input type="password" id="newPassword2" autocomplete="new-password" minlength="8">
            </label>
            <button type="submit" class="primary" id="resetSubmit">비밀번호 변경</button>
            <button type="button" class="link small" id="resendCode">인증번호 다시 받기</button>
          </div>
          <p class="error" id="resetError" role="alert" hidden></p>
        </form>
        <button type="button" class="link small" id="backToLogin">← 로그인으로 돌아가기</button>
      </div>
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

  // ----- 카카오 간편 로그인 -----
  el(root, '#kakao').addEventListener('click', async () => {
    const btn = el<HTMLButtonElement>(root, '#kakao');
    const label = el(btn, 'span');
    const kakaoErr = el(root, '#kakaoError');
    kakaoErr.hidden = true;
    btn.disabled = true;
    label.textContent = '카카오에 연결하는 중…';
    try {
      await saveSettings({ noticeAccepted: true });
      await signInWithKakao();
    } catch (ex) {
      // 버튼 바로 아래와 화면 하단 알림 두 곳에 보여 놓치지 않게 한다.
      const msg = authErrorMessage(ex);
      kakaoErr.textContent = msg;
      kakaoErr.hidden = false;
      toast(msg);
    } finally {
      btn.disabled = false;
      label.textContent = '카카오 로그인';
    }
  });

  // ----- 아이디·비밀번호 찾기 -----
  const resetErr = el(root, '#resetError');
  const showResetError = (msg: string, info = false) => {
    resetErr.textContent = msg;
    resetErr.classList.toggle('info', info);
    resetErr.hidden = false;
  };
  const showFind = (on: boolean) => {
    el(root, '#findView').hidden = !on;
    el(root, '#form').hidden = on;
    el(root, '.segmented').hidden = on;
    el(root, '#socialBlock').hidden = on;
    resetErr.hidden = true;
    if (on) {
      const last = lastEmail();
      const hint = el(root, '#lastIdHint');
      hint.hidden = !last;
      if (last) hint.innerHTML = `이 휴대폰에서 마지막으로 로그인한 아이디: <b>${esc(maskEmail(last))}</b>`;
      const typed = el<HTMLInputElement>(root, '#email').value.trim();
      el<HTMLInputElement>(root, '#resetEmail').value = typed || last || '';
    }
  };
  el(root, '#forgot').addEventListener('click', () => showFind(true));
  el(root, '#backToLogin').addEventListener('click', () => {
    showFind(false);
    setMode('login');
  });

  let resetEmail = '';
  const sendCode = async () => {
    const email = el<HTMLInputElement>(root, '#resetEmail').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showResetError('가입한 이메일 주소를 입력해 주세요.');
    const btn = el<HTMLButtonElement>(root, '#sendCode');
    btn.disabled = true;
    try {
      await sendPasswordResetCode(email);
      resetEmail = email;
      el(root, '#sentTo').textContent = email;
      el(root, '#resetStep1').hidden = true;
      el(root, '#resetStep2').hidden = false;
      showResetError('인증번호를 보냈습니다. 메일이 안 보이면 스팸함도 확인해 주세요.', true);
      el<HTMLInputElement>(root, '#resetCode').focus();
    } catch (ex) {
      showResetError(authErrorMessage(ex));
    } finally {
      btn.disabled = false;
    }
  };
  el(root, '#sendCode').addEventListener('click', () => void sendCode());
  el(root, '#resendCode').addEventListener('click', () => {
    el(root, '#resetStep1').hidden = false;
    el(root, '#resetStep2').hidden = true;
    void sendCode();
  });

  el(root, '#resetForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = el<HTMLInputElement>(root, '#resetCode').value.replace(/\s/g, '');
    const pw = el<HTMLInputElement>(root, '#newPassword').value;
    if (!/^\d{6,10}$/.test(code)) return showResetError('메일로 받은 숫자 인증번호를 입력해 주세요.');
    if (pw.length < 8) return showResetError('새 비밀번호는 8자 이상으로 입력해 주세요.');
    if (pw !== el<HTMLInputElement>(root, '#newPassword2').value) return showResetError('새 비밀번호가 서로 다릅니다.');
    const btn = el<HTMLButtonElement>(root, '#resetSubmit');
    btn.disabled = true;
    try {
      await resetPasswordWithCode(resetEmail, code, pw);
      toast('비밀번호를 바꿨습니다. 로그인되었습니다.');
      // 새 비밀번호로 로그인된 상태이므로 다시 열면 바로 앱이 시작된다.
      setTimeout(() => location.reload(), 800);
    } catch (ex) {
      showResetError(authErrorMessage(ex));
      btn.disabled = false;
    }
  });

  void fetchMemberCount().then((n) => {
    el(root, '#authCount').textContent = n === null ? '' : `현재 ${formatMemberCount(n)}이 함께하고 있어요`;
  });
}
