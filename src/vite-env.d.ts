/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** 인증 메일 링크용 웹 배포 주소(앱 빌드에서 사용) */
  readonly VITE_PUBLIC_WEB_URL?: string;
}
