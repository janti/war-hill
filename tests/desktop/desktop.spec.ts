import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron, expect, test } from '@playwright/test';

/* Runs the packaged game: npm run desktop:build first. */
const exe = path.resolve('release/win-unpacked/War Hill.exe');

test('packaged game starts, plays and keeps its save after a restart', async () => {
  const env = { ...process.env, WARHILL_DATA: mkdtempSync(path.join(tmpdir(), 'warhill-')) } as Record<string, string>;
  const errors: string[] = [], outside: string[] = [];
  const start = async () => {
    const app = await _electron.launch({ executablePath: exe, env }), page = await app.firstWindow();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(app|data|blob):/.test(r.url())) outside.push(r.url()); });
    await expect(page.locator('[data-a=enlist]')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'test-results/desktop-title.png' });
    await page.click('[data-a=enlist]');
    return { app, page };
  };
  const a = await start();
  await a.page.click('[data-a=new]');
  await a.page.click('[data-v=standard]');
  await a.page.click('[data-a=recruit]');
  await expect(a.page.locator('[data-recruits]')).toHaveText('98');
  await expect(a.page.locator('#menu [data-a=askquit]')).toBeVisible();
  expect(await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen())).toBe(true);
  await a.page.waitForTimeout(1200);
  await a.page.screenshot({ path: 'test-results/desktop-hill.png' });
  await a.page.click('[data-a=brief]');
  await a.page.click('[data-a=launch]');
  await expect(a.page.locator('#hud .card')).toHaveCount(2);
  await a.page.waitForTimeout(1000);
  await a.page.screenshot({ path: 'test-results/desktop-mission.png' });
  await a.page.keyboard.press('Escape');
  await a.page.click('[data-panel=pause] [data-a=askquit]');
  await expect(a.page.locator('[data-panel=quit]')).toBeVisible();
  await a.page.click('[data-panel=quit] [data-a=close]');
  await expect(a.page.locator('[data-panel=pause]')).toBeVisible();
  await a.app.close();

  const b = await start();
  await expect(b.page.locator('[data-recruits]')).toHaveText('98');
  await expect(b.page.locator('[data-a=continue]')).toBeVisible();
  const closed = b.app.waitForEvent('close');
  await b.page.click('#quitx');
  await b.page.click('[data-panel=quit] [data-a=quit]').catch(() => undefined); // the window may vanish before the click resolves
  await closed;
  expect([errors, outside]).toEqual([[], []]);
});
