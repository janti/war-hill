import { expect, test } from '@playwright/test';

test('new campaign, recruit, enter mission, move and fire', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#hill');
  await page.click('[data-a=new]');
  await page.click('[data-v=standard]');
  await expect(page.locator('[data-recruits]')).toHaveText('100');
  await page.click('[data-a=recruit]');
  await expect(page.locator('[data-recruits]')).toHaveText('98');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/hill.png' });
  await page.click('[data-a=brief]');
  await page.click('[data-a=launch]');
  await expect(page.locator('#hud .card')).toHaveCount(2);
  const x = (): Promise<number> => page.evaluate(() => (window as any).__wh.mission.world.players()[0].x);
  await page.waitForTimeout(500);
  const before = await x();
  await page.mouse.click(900, 300);
  await page.waitForTimeout(1500);
  expect(Math.abs((await x()) - before)).toBeGreaterThan(20);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/mission.png' });
  await page.mouse.up({ button: 'right' });
  expect(await page.evaluate(() => (window as any).__wh.mission.world.shotsFired)).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});
