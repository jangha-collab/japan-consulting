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

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function resetPassword(email: string): Promise<void> {
  const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
  if (error) throw error;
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
  if (/rate limit/i.test(msg)) return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
  if (/fetch|network/i.test(msg)) return '인터넷 연결을 확인해 주세요. (회원가입·로그인에만 인터넷이 필요합니다)';
  return '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}
