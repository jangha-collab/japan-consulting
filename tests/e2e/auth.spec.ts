import { expect, test, type Page } from '@playwright/test';

function fakeSession(email: string) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: 'header.' + Buffer.from(JSON.stringify({ sub: 'u1', exp: now + 3600 })).toString('base64url') + '.sig',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: 'refresh',
    user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
}

async function mockSupabase(page: Page, count: number) {
  await page.route('https://fake-project.supabase.co/rest/v1/rpc/member_count', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: String(count) }),
  );
  await page.route('https://fake-project.supabase.co/auth/v1/signup**', async (r) => {
    const body = r.request().postDataJSON();
    const now = Math.floor(Date.now() / 1000);
    await r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: 'header.' + Buffer.from(JSON.stringify({ sub: 'u1', exp: now + 3600 })).toString('base64url') + '.sig',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'refresh',
        user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: body.email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
      }),
    });
  });
}

test('회원가입 화면에 가입자 수 표시 → 가입 후 앱 상단에도 표시', async ({ page }) => {
  await mockSupabase(page, 1234);
  await page.goto('/');
  await expect(page.getByText('현재 가입 요양보호사 1,234명이 함께하고 있어요')).toBeVisible();
  await page.screenshot({ path: 'test-results/signup.png', fullPage: true });

  await page.getByRole('textbox', { name: '이메일' }).fill('carer@example.com');
  await page.locator('#password').fill('password123');
  await page.getByLabel('비밀번호 확인', { exact: true }).fill('password123');
  await page.getByRole('button', { name: '무료로 가입하기' }).click();
  await expect(page.getByText('동의해 주세요')).toBeVisible();
  await page.getByLabel(/이용 안내와 개인정보 처리/).check();
  await page.getByRole('button', { name: '무료로 가입하기' }).click();

  await expect(page.locator('#memberBadge')).toHaveText('가입 요양보호사 1,234명');
  // 가입 시 동의했으므로 바로 녹화 화면
  await expect(page.getByRole('button', { name: /근무 시작/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/after-signup.png' });

  await page.getByRole('link', { name: /설정/ }).click();
  await expect(page.getByText('carer@example.com')).toBeVisible();
});

test('아이디·비밀번호 찾기: 인증번호로 비밀번호를 바꾸면 바로 앱이 열린다', async ({ page }) => {
  await mockSupabase(page, 7);
  const calls: string[] = [];
  await page.route('https://fake-project.supabase.co/auth/v1/recover**', async (r) => {
    calls.push('recover:' + r.request().postDataJSON().email);
    await r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('https://fake-project.supabase.co/auth/v1/verify**', async (r) => {
    const body = r.request().postDataJSON();
    calls.push(`verify:${body.type}:${body.token}`);
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession(body.email)) });
  });
  await page.route('https://fake-project.supabase.co/auth/v1/user**', async (r) => {
    if (r.request().method() === 'PUT') calls.push('update:' + r.request().postDataJSON().password);
    await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeSession('carer@example.com').user) });
  });

  await page.goto('/');
  await page.getByRole('button', { name: '아이디·비밀번호 찾기' }).click();
  await expect(page.getByText('가입할 때 입력한 이메일 주소')).toBeVisible();
  await page.getByLabel('가입한 이메일').fill('carer@example.com');
  await page.getByRole('button', { name: '인증번호 받기' }).click();
  await expect(page.getByText('인증번호를 보냈습니다')).toBeVisible();
  await page.getByLabel('인증번호').fill('123456');
  await page.locator('#newPassword').fill('newpass123');
  await page.getByLabel('새 비밀번호 확인').fill('newpass123');
  await page.screenshot({ path: 'test-results/reset-password.png', fullPage: true });
  await page.getByRole('button', { name: '비밀번호 변경' }).click();

  // 새 기기에서는 먼저 이용 안내(설정)가 열리고, 로그인된 계정이 보인다
  await expect(page.locator('#memberBadge')).toHaveText('가입 요양보호사 7명', { timeout: 10_000 });
  await expect(page.getByText('carer@example.com')).toBeVisible();
  expect(calls).toEqual(['recover:carer@example.com', 'verify:recovery:123456', 'update:newpass123']);

  // 로그아웃 후 아이디 찾기에 마지막 아이디가 가려진 채 표시된다
  await page.evaluate(() => localStorage.removeItem(Object.keys(localStorage).find((k) => k.startsWith('sb-'))!));
  await page.reload();
  await page.getByRole('button', { name: '아이디·비밀번호 찾기' }).click();
  await expect(page.getByText('ca***@example.com')).toBeVisible();
});

test('카카오 로그인: 카카오 인증 페이지로 이동했다가 돌아오면 로그인된다', async ({ page }) => {
  await mockSupabase(page, 3);
  await page.route('https://fake-project.supabase.co/auth/v1/settings**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ external: { kakao: true, email: true } }) }),
  );
  let authorizeUrl = '';
  await page.route('https://fake-project.supabase.co/auth/v1/authorize**', async (r) => {
    authorizeUrl = r.request().url();
    await r.fulfill({ status: 200, contentType: 'text/html', body: '<p>kakao</p>' });
  });
  await page.route('https://fake-project.supabase.co/auth/v1/user**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...fakeSession('').user, email: undefined, app_metadata: { provider: 'kakao' } }) }),
  );

  await page.goto('/');
  await page.screenshot({ path: 'test-results/kakao-button.png', fullPage: true });
  await page.getByRole('button', { name: '카카오 로그인' }).click();
  await page.waitForURL(/fake-project\.supabase\.co/);
  expect(authorizeUrl).toContain('provider=kakao');
  // 비즈 앱이 아니어도 되도록 이메일(account_email)은 요청하지 않는다
  expect(new URL(authorizeUrl).searchParams.get('scopes')).toBe('profile_nickname profile_image');
  expect(decodeURIComponent(authorizeUrl)).toContain('redirect_to=http://localhost:5174/');

  // 카카오 → Supabase 가 토큰을 붙여 앱 주소로 돌려보낸 상황
  const s = fakeSession('');
  await page.goto(`/#access_token=${s.access_token}&refresh_token=r1&expires_in=3600&expires_at=${s.expires_at}&token_type=bearer&type=signup`);
  await expect(page.locator('#memberBadge')).toHaveText('가입 요양보호사 3명', { timeout: 10_000 });
  await expect(page.getByRole('button', { name: /근무 시작/ })).toBeVisible();
  await page.getByRole('link', { name: /설정/ }).click();
  await expect(page.getByText('카카오 계정')).toBeVisible();
});

test('카카오 로그인: Supabase 에서 꺼져 있으면 오류 페이지로 가지 않고 한글로 안내한다', async ({ page }) => {
  await mockSupabase(page, 3);
  await page.route('https://fake-project.supabase.co/auth/v1/settings**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ external: { kakao: false, email: true } }) }),
  );
  let authorizeCalled = false;
  await page.route('https://fake-project.supabase.co/auth/v1/authorize**', async (r) => {
    authorizeCalled = true;
    await r.fulfill({ status: 400, body: '{}' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '카카오 로그인' }).click();
  await expect(page.locator('#kakaoError')).toContainText('카카오 로그인이 아직 준비되지 않았습니다');
  await expect(page.locator('.toast')).toContainText('카카오 로그인이 아직 준비되지 않았습니다');
  expect(page.url()).toContain('localhost:5174');
  expect(authorizeCalled).toBe(false);
});
