import { expect, test } from '@playwright/test';

test('녹화 시작 → 종료 → 기록에 저장 → 보관기간 지난 영상 자동삭제', async ({ page }) => {
  await page.goto('/');
  // 첫 실행 시 이용 안내로 이동
  await expect(page).toHaveURL(/#\/settings/);
  await page.getByRole('button', { name: '확인했습니다' }).click();

  await page.getByRole('link', { name: /녹화/ }).click();
  await page.getByRole('button', { name: /근무 시작/ }).click();
  await expect(page.getByText('● 녹화 중')).toBeVisible();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: 'test-results/recording.png' });
  await page.getByRole('button', { name: /근무 종료/ }).click();
  await expect(page.getByRole('button', { name: /근무 시작/ })).toBeVisible({ timeout: 15000 });

  await page.getByRole('link', { name: /기록/ }).click();
  await expect(page.locator('.seg')).toHaveCount(1);
  const size = await page.locator('.seg-head .muted').first().textContent();
  expect(size).not.toBe('0KB');
  await page.screenshot({ path: 'test-results/library.png', fullPage: true });

  // 영상을 8일 전으로 옮기고, 보관 1일로 설정하면 자동삭제
  await page.evaluate(async (modPath) => {
    const { getDB } = await import(/* @vite-ignore */ modPath);
    const db = await getDB();
    for (const s of await db.getAll('segments')) await db.put('segments', { ...s, start: s.start - 8 * 86_400_000 });
  }, '/src/storage/db.ts');
  await page.getByRole('link', { name: /설정/ }).click();
  await page.getByLabel('영상 보관 기간').selectOption('1');
  await page.getByRole('link', { name: /기록/ }).click();
  await expect(page.getByText('저장된 영상이 없습니다.')).toBeVisible();

  await page.getByRole('link', { name: /분석/ }).click();
  await expect(page.getByText('요양보호사 행동 패턴')).toBeVisible();
  await page.screenshot({ path: 'test-results/report.png', fullPage: true });
});
