import { expect, test } from '@playwright/test';

test('오른쪽 하단 글씨 크기 버튼으로 글씨를 키우고 줄이며, 새로고침해도 유지된다', async ({ page }) => {
  await page.goto('/');
  const rootSize = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expect(await rootSize()).toBe('16px');

  const fab = page.getByRole('button', { name: '글씨 크기 변경' });
  const box = (await fab.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x + box.width).toBeGreaterThan(vp.width - 40);
  expect(box.y + box.height).toBeGreaterThan(vp.height - 160);

  await fab.click();
  await page.getByRole('button', { name: '글씨 크게' }).click();
  await page.getByRole('button', { name: '글씨 크게' }).click();
  await expect(page.locator('#fontValue')).toHaveText('130%');
  expect(await rootSize()).toBe('20.8px');
  await page.screenshot({ path: 'test-results/font-130.png' });

  await page.reload();
  expect(await rootSize()).toBe('20.8px');
  await page.getByRole('button', { name: '글씨 크기 변경' }).click();
  for (let i = 0; i < 5; i++) {
    const down = page.getByRole('button', { name: '글씨 작게' });
    if (await down.isDisabled()) break;
    await down.click();
  }
  await expect(page.locator('#fontValue')).toHaveText('90%');
});
