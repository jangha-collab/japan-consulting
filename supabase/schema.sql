-- 케어캠 회원 기능용 Supabase 설정 (SQL Editor 에서 한 번 실행)
-- 서버에는 로그인 계정(이메일 또는 카카오 계정)만 저장되며, 영상·분석 기록은 절대 저장하지 않습니다.
-- 카카오 로그인을 추가한 뒤에는 이 파일을 다시 실행해 주세요(가입자 수에 카카오 가입자 포함).

-- 1) 가입자 수 — 로그인 전 화면에서도 볼 수 있도록 anon 에 공개
--    이메일 가입자는 인증을 마친 회원만, 카카오 가입자는 모두 센다.
create or replace function public.member_count()
returns bigint
language sql
security definer
set search_path = ''
stable
as $$
  select count(*) from auth.users
  where deleted_at is null
    and (email_confirmed_at is not null or coalesce(raw_app_meta_data->>'provider', 'email') <> 'email');
$$;

revoke all on function public.member_count() from public;
grant execute on function public.member_count() to anon, authenticated;

-- 2) 회원 탈퇴: 본인 계정만 삭제
create or replace function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
