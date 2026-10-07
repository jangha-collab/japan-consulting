import { expect, test, type Page } from '@playwright/test';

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
  await page.getByLabel('비밀번호 확인').fill('password123');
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
