import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { isNativeApp } from '../native/platform';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Supabase 설정이 없으면 null → 회원가입 없이 기기 단독 모드(개발용) */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

export const authEnabled = supabase !== null;

const COUNT_CACHE_KEY = 'carecam.memberCount';

/** 인증 메일 링크가 열릴 웹 주소. 앱 안의 주소(https://localhost)는 메일에서 열 수 없으므로 웹 주소를 쓴다. */
function redirectUrl(): string | undefined {
  const web = import.meta.env.VITE_PUBLIC_WEB_URL as string | undefined;
  if (isNativeApp()) return web || undefined;
  return location.origin + location.pathname;
}

/** 실제 가입자 수(이메일 인증 완료). 오프라인이면 마지막으로 받은 값을 사용한다. */
export async function fetchMemberCount(): Promise<number | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('member_count');
    if (error) throw error;
    const n = Number(data);
    try {
      localStorage.setItem(COUNT_CACHE_KEY, String(n));
    } catch {
      /* 저장 불가 무시 */
    }
    return n;
  } catch {
    try {
      const cached = localStorage.getItem(COUNT_CACHE_KEY);
      return cached === null ? null : Number(cached);
    } catch {
      return null;
    }
  }
}

export function formatMemberCount(n: number): string {
  return `가입 요양보호사 ${n.toLocaleString('ko-KR')}명`;
}

/** 로그인 상태는 기기에 저장되어 오프라인에서도 유지된다. */
export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(cb: (session: Session | null) => void): void {
  supabase?.auth.onAuthStateChange((_event, session) => cb(session));
}

export async function signUp(email: string, password: string): Promise<{ needsConfirm: boolean }> {
  const { data, error } = await supabase!.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: redirectUrl() },
  });
  if (error) throw error;
  return { needsConfirm: !data.session };
}

/**
 * 카카오에 요청하는 동의항목. 카카오계정(이메일)은 비즈 앱에서만 설정할 수 있어 요청하지 않는다
 * (설정 안 된 항목을 요청하면 카카오가 KOE205 로 막음). Supabase 의 "Allow users without an email" 과 함께 쓴다.
 */
export const KAKAO_SCOPES = 'profile_nickname profile_image';

/** 앱(안드로이드·아이폰)에서 카카오 로그인 후 돌아올 주소. AndroidManifest·Info.plist 에 등록되어 있다. */
export const APP_AUTH_CALLBACK = 'com.mclavis.carecam://login-callback';

/**
 * 카카오 간편 로그인(Supabase Kakao provider).
 * - 웹: 카카오 로그인 페이지로 이동했다가 돌아오면 Supabase 가 주소의 토큰으로 자동 로그인한다.
 * - 앱: 시스템 브라우저로 카카오 로그인 → 앱으로 돌아오는 링크(appUrlOpen)에서 토큰을 받아 로그인한다.
 */
export async function signInWithKakao(): Promise<void> {
  // Supabase 에서 카카오가 꺼져 있으면 영어 오류 페이지로 이동하지 않고 앱 안에서 안내한다.
  if (!(await kakaoEnabled())) throw new Error('provider is not enabled');
  if (!isNativeApp()) {
    const { error } = await supabase!.auth.signInWithOAuth({
      provider: 'kakao',
      options: { redirectTo: location.origin + location.pathname, scopes: KAKAO_SCOPES },
    });
    if (error) throw error;
    return;
  }
  const { data, error } = await supabase!.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo: APP_AUTH_CALLBACK, skipBrowserRedirect: true, scopes: KAKAO_SCOPES },
  });
  if (error) throw error;
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url: data.url, presentationStyle: 'popover' });
}

/** Supabase 공개 설정에서 카카오 로그인이 켜져 있는지 확인한다. 확인할 수 없으면 시도는 허용한다. */
export async function kakaoEnabled(): Promise<boolean> {
  if (!url || !anonKey) return false;
  // 응답이 늦으면(약한 신호 등) 5초 뒤 확인을 포기하고 로그인을 시도한다.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey }, signal: ctrl.signal });
    if (!res.ok) return true;
    const body = (await res.json()) as { external?: Record<string, boolean> };
    return body.external?.kakao !== false;
  } catch {
    return true;
  } finally {
    clearTimeout(timer);
  }
}

/** 로그인 후 돌아온 주소(#access_token=…&refresh_token=… 또는 ?error_description=…)를 해석한다. */
export function parseAuthCallback(link: string): { accessToken: string; refreshToken: string } | { error: string } | null {
  const [beforeHash, fragment = ''] = link.split('#', 2);
  const query = beforeHash.includes('?') ? beforeHash.slice(beforeHash.indexOf('?') + 1) : '';
  const params = new URLSearchParams([fragment, query].filter(Boolean).join('&'));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { accessToken, refreshToken };
  const err = params.get('error_description') ?? params.get('error');
  return err ? { error: err } : null;
}

/** 앱으로 돌아온 카카오 로그인 링크를 처리한다. */
export async function completeAppAuthCallback(link: string): Promise<void> {
  if (!link.startsWith(APP_AUTH_CALLBACK)) return;
  const { Browser } = await import('@capacitor/browser');
  await Browser.close().catch(() => {});
  const result = parseAuthCallback(link);
  if (!result) return;
  if ('error' in result) throw new Error(result.error);
  const { error } = await supabase!.auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken });
  if (error) throw error;
}

/** 화면에 보여줄 계정 이름: 이메일이 없으면(카카오 이메일 미동의) "카카오 계정" */
export function accountLabel(session: Session): string {
  const provider = session.user.app_metadata?.provider;
  if (session.user.email) return provider === 'kakao' ? `${session.user.email} (카카오)` : session.user.email;
  return provider === 'kakao' ? '카카오 계정' : '로그인됨';
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/**
 * 비밀번호 재설정 1단계: 이메일로 인증번호(재설정 메일)를 보낸다.
 * 메일 템플릿에 {{ .Token }} 을 넣어 두면 앱 안에서 인증번호로 재설정할 수 있다
 * (supabase/email-templates/reset-password.html).
 */
export async function sendPasswordResetCode(email: string): Promise<void> {
  const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
  if (error) throw error;
}

let recovering = false;

/** 비밀번호 재설정 중(인증번호 확인 후 새 비밀번호 저장 전)에는 로그인 화면을 유지한다. */
export function isRecoveringPassword(): boolean {
  return recovering;
}

/** 비밀번호 재설정 2단계: 메일의 인증번호를 확인하고 새 비밀번호로 바꾼다. */
export async function resetPasswordWithCode(email: string, code: string, newPassword: string): Promise<void> {
  recovering = true;
  try {
    const { error } = await supabase!.auth.verifyOtp({ email, token: code, type: 'recovery' });
    if (error) throw error;
    const { error: updateError } = await supabase!.auth.updateUser({ password: newPassword });
    if (updateError) throw updateError;
  } catch (err) {
    // 인증번호는 맞았지만 비밀번호 저장에 실패한 경우, 반쯤 로그인된 상태를 남기지 않는다.
    await supabase!.auth.signOut().catch(() => {});
    throw err;
  } finally {
    recovering = false;
  }
}

const LAST_EMAIL_KEY = 'carecam.lastEmail';

/** 아이디 찾기용: 이 기기에서 마지막으로 로그인한 이메일을 기억한다(기기 안에만 저장). */
export function rememberLastEmail(email: string | undefined): void {
  if (!email) return;
  try {
    localStorage.setItem(LAST_EMAIL_KEY, email);
  } catch {
    /* 저장 불가 무시 */
  }
}

export function lastEmail(): string | null {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY);
  } catch {
    return null;
  }
}

/** 화면에 보여줄 때 일부를 가린다: carecam@mclavis.com → ca*****@mclavis.com */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  const keep = Math.min(2, Math.max(1, local.length - 1));
  return `${local.slice(0, keep)}${'*'.repeat(Math.max(1, local.length - keep))}@${domain}`;
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase!.rpc('delete_my_account');
  if (error) throw error;
  await supabase!.auth.signOut();
}

/** Supabase 오류 메시지를 한국어로 */
export function authErrorMessage(err: unknown): string {
  const msg = String((err as { message?: string })?.message ?? err);
  if (/Invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 올바르지 않습니다.';
  if (/Email not confirmed/i.test(msg)) return '이메일 인증이 아직 완료되지 않았습니다. 메일함을 확인해 주세요.';
  if (/already registered|already been registered/i.test(msg)) return '이미 가입된 이메일입니다. 로그인해 주세요.';
  if (/Password should be/i.test(msg)) return '비밀번호는 8자 이상으로 입력해 주세요.';
  if (/expired|invalid.*(otp|token)|token.*(expired|invalid)/i.test(msg)) return '인증번호가 틀렸거나 만료되었습니다. 메일을 다시 받아 주세요.';
  if (/same.*password|different from the old/i.test(msg)) return '이전과 다른 비밀번호를 입력해 주세요.';
  if (/provider is not enabled|Unsupported provider/i.test(msg))
    return '카카오 로그인이 아직 준비되지 않았습니다(관리자 설정 필요). 지금은 이메일로 가입·로그인해 주세요.';
  if (/access_denied|cancel/i.test(msg)) return '카카오 로그인을 취소했습니다.';
  if (/rate limit|security purposes/i.test(msg)) return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
  if (/fetch|network/i.test(msg)) return '인터넷 연결을 확인해 주세요. (회원가입·로그인에만 인터넷이 필요합니다)';
  return '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
