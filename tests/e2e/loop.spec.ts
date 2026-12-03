import { expect, test, type Page } from '@playwright/test';

/* Deterministic fixtures go through the dev-only __wh handle; the assertions read real game state and DOM. */
const wh = <T>(page: Page, f: string): Promise<T> => page.evaluate((s) => new Function('wh', 'w', `return (${s})`)((window as any).__wh, (window as any).__wh.mission?.world), f) as Promise<T>;
const saved = (page: Page): Promise<any> => page.evaluate(() => JSON.parse(localStorage.getItem('warhill.save')!).campaign);
const killFoes = 'w.units.filter(u => u.team === 1).forEach(u => w.kill(u, w.players()[0].id, 0))';

async function begin(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#hill');
  await page.click('[data-a=new]');
  await page.click('[data-v=standard]');
  await page.click('[data-a=recruit]');
  await page.click('[data-a=brief]');
  await page.click('[data-a=launch]');
  await expect(page.locator('#hud .card')).toHaveCount(2);
  return errors;
}

test('casualty, promotion, grave, replacement, refresh, next mission', async ({ page }) => {
  const errors = await begin(page);
  await wh(page, 'w.kill(w.players()[1], 0, 0)');
  await expect(page.locator('#hud .card.dead')).toHaveCount(1);
  await wh(page, killFoes);
  await expect(page.locator('[data-panel=debrief] h2')).toHaveText('Mission Complete', { timeout: 10000 });
  await expect(page.locator('.promo')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/debrief.png' });
  await page.click('[data-a=tohill]');
  await page.waitForTimeout(1600);
  expect(await wh(page, 'wh.hill.queueInfo')).toEqual({ visible: 36, graves: 1, total: 98 });
  const dead = (await saved(page)).soldiers.find((s: any) => s.status === 'dead');
  const at = await page.evaluate(() => { const s = (window as any).__wh.hill, g = [...s.graves.values()][0], c = s.cameras.main; return { x: (g.x - c.worldView.x) * c.zoom, y: (g.y - 6 - c.worldView.y) * c.zoom }; });
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#grave h3')).toHaveText(dead.name);
  await expect(page.locator('#grave q')).toHaveText(dead.death.epitaph);
  await page.screenshot({ path: 'test-results/grave.png' });
  await page.click('[data-a=recruit]'); // one casualty, one replacement
  await expect(page.locator('[data-recruits]')).toHaveText('97');
  const before = await saved(page);
  await page.reload();
  await expect(page.locator('[data-recruits]')).toHaveText('97');
  expect(await saved(page)).toEqual(before);
  await page.waitForFunction(() => (window as any).__wh.hill.queueInfo?.graves === 1);
  await page.click('[data-a=brief]');
  await expect(page.locator('[data-panel=briefing] h2')).toHaveText('Return to Sender');
  await page.click('[data-a=launch]');
  await expect(page.locator('#hud .card')).toHaveCount(2);
  // Destroy a crate with the mouse: both buttons fire the rocket launcher.
  await wh(page, '(() => { const h = w.map.props.find(p => p.tag === "crate"); w.units.filter(u => u.team === 1).forEach(u => { u.alive = false; }); w.players().forEach((u, i) => { u.x = h.x - 130; u.y = h.y + i * 14; }); h.hp = 20; h.spawns = 0; })()');
  await page.mouse.move(640, 360);
  await page.waitForTimeout(1500);
  const aim = await page.evaluate(() => { const s = (window as any).__wh.mission, h = s.world.map.props.find((p: any) => p.tag === 'crate'), c = s.cameras.main; return { x: (h.x - c.worldView.x) * c.zoom, y: (h.y - c.worldView.y) * c.zoom }; });
  await page.mouse.move(aim.x, aim.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.down({ button: 'left' });
  await page.waitForTimeout(150);
  await page.mouse.up({ button: 'left' });
  await page.mouse.up({ button: 'right' });
  expect(await wh(page, 'w.players().filter(u => u.goal).length')).toBe(0); // no accidental move order
  await expect.poll(() => wh(page, 'w.objective.left')).toBe(2);
  expect(errors).toEqual([]);
});

test('refresh during a mission keeps the dead dead and restarts with survivors', async ({ page }) => {
  await begin(page);
  await wh(page, 'w.kill(w.players()[0], 0, 0)');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('warhill.save')!).campaign.soldiers.some((s: any) => s.status === 'dead'));
  const a = await saved(page);
  await page.reload();
  await page.click('[data-a=continue]');
  await expect(page.locator('[data-panel=briefing] .warn')).toBeVisible();
  await page.click('[data-a=launch]');
  await expect(page.locator('#hud .card')).toHaveCount(1);
  expect(await saved(page)).toEqual({ ...a, active: { ...a.active, participants: [a.active.participants[1]] } });
  await wh(page, 'w.kill(w.players()[0], 0, 0)');
  await expect(page.locator('[data-panel=debrief] h2')).toHaveText('Mission Failed', { timeout: 10000 });
  const c = await saved(page);
  expect([c.mission, c.recruits, c.soldiers.filter((s: any) => s.status === 'dead').length]).toEqual([0, 98, 2]);
});

test('enemies shout when they die and their bodies hop when shot', async ({ page }) => {
  const errors = await begin(page);
  await page.waitForFunction(() => (window as any).__wh.audio.state === 'running');
  await wh(page, '(() => { const p = w.players()[0], e = w.units.filter(u => u.team === 1)[0]; w.units.filter(u => u.team === 1 && u !== e).forEach(u => { u.x = 20; u.y = 20; }); e.x = p.x + 70; e.y = p.y; w.kill(e, p.id, 0); window.__body = e.id; })()');
  await expect.poll(() => wh<number>(page, 'wh.audio.shouts')).toBeGreaterThan(0);
  await page.waitForTimeout(1200);
  // The camera drifts with the mouse, so keep the cursor on the body like a player would.
  const aim = async (): Promise<void> => { const at = await wh<{ x: number; y: number }>(page, '(() => { const c = wh.mission.cameras.main, e = w.unit(window.__body); return { x: (e.x - c.worldView.x) * c.zoom, y: (e.y - c.worldView.y) * c.zoom }; })()');
  await page.mouse.move(at.x, at.y); };
  await aim();
  await page.mouse.down({ button: 'right' });
  await expect.poll(() => wh<number>(page, 'wh.mission.views.get(window.__body).hop'), { intervals: [20] }).toBeGreaterThan(0.2);
  await expect.poll(async () => { await aim(); return wh<string>(page, 'wh.mission.views.get(window.__body).body.frame.name'); }, { timeout: 20000, intervals: [100] }).toBe('bones');
  await page.mouse.up({ button: 'right' });
  expect(await wh<number>(page, 'w.complaints')).toBe(1);
  expect(errors).toEqual([]);
});

test('title screen: the photo shrinks, the song plays and fades out', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#title .ribbon')).toHaveText('Welcome to the Rank and File');
  await page.mouse.click(640, 400);
  const song = (): Promise<{ time: number; playing: boolean }> => wh(page, 'wh.audio.trackInfo');
  await expect.poll(async () => (await song()).time, { timeout: 15000 }).toBeGreaterThan(0.5);
  await wh(page, 'wh.title.shoot()');
  expect(await wh(page, 'wh.title.left')).toBeLessThan(10);
  for (let i = 0; i < 12; i++) await wh(page, 'wh.title.shoot()');
  expect(await wh<number>(page, 'wh.title.left')).toBeGreaterThan(5); // fresh faces
  await page.keyboard.press('Enter');
  await expect(page.locator('#menu [data-a=new]')).toBeVisible();
  await expect.poll(async () => (await song()).playing).toBe(false);
  await expect.poll(() => wh(page, 'wh.audio.song')).toBe('hill');
  expect(errors).toEqual([]);
});

test('save slots, export and import', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#hill');
  await page.click('[data-a=new]');
  await page.click('[data-v=standard]');
  await page.click('[data-a=recruit]');
  await page.click('[data-a=slots]');
  const down = page.waitForEvent('download');
  await page.click('[data-slot="1"] [data-a=export]');
  const file = test.info().outputPath('campaign.json');
  await (await down).saveAs(file);
  await page.click('[data-slot="2"] [data-a=newin]');
  await page.click('[data-v=grinder]');
  await expect(page.locator('[data-recruits]')).toHaveText('60');
  await page.reload();
  await expect(page.locator('[data-recruits]')).toHaveText('60'); // remembers the slot
  const load = async (n: number, path: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> => {
    await page.click('#menu [data-a=slots]');
    const chooser = page.waitForEvent('filechooser');
    await page.click(`[data-slot="${n}"] [data-a=import]`);
    await (await chooser).setFiles(path as string);
  };
  await load(3, file); // empty slot: no question asked
  await expect(page.locator('[data-recruits]')).toHaveText('98');
  await load(2, { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nonsense') });
  await expect(page.locator('[data-panel=badimport]')).toBeVisible();
  await page.click('[data-panel=badimport] [data-a=slots]');
  await expect(page.locator('[data-slot="2"]')).toContainText('Meat Grinder');
  await page.screenshot({ path: 'test-results/slots.png' });
  await page.click('[data-a=close]');
  await load(2, file);
  await expect(page.locator('[data-panel=confirmimport]')).toBeVisible();
  await page.click('[data-panel=confirmimport] [data-a=slots]');
  await page.click('[data-slot="2"] [data-a=load]');
  await expect(page.locator('[data-recruits]')).toHaveText('60'); // cancelled, untouched
  expect(errors).toEqual([]);
});

test('the camera follows the squad again after looking around', async ({ page }) => {
  await begin(page);
  await wh(page, 'w.units.filter(u => u.team === 1).forEach(u => { u.ai.thinkAt = 1e9; })');
  // At the map edge the first key press must move the view at once.
  await page.mouse.move(5, 700);
  await page.waitForTimeout(1200);
  const left = await wh<number>(page, 'wh.mission.cameras.main.worldView.x');
  await page.keyboard.down('d');
  await page.waitForTimeout(300);
  await page.keyboard.up('d');
  expect(await wh<number>(page, 'wh.mission.cameras.main.worldView.x')).toBeGreaterThan(left + 30);
  await page.keyboard.down('w');
  await page.waitForTimeout(250);
  await page.keyboard.up('w');
  expect(await wh(page, 'wh.mission.free')).toBe(true);
  await expect(page.locator('#hud [data-k=hint]')).toHaveText('Space: back to the squad');
  const start = await wh<number>(page, 'w.players()[0].x');
  for (let i = 0; i < 6; i++) { await page.mouse.click(1190, 330); await page.waitForTimeout(1300); }
  expect(await wh<number>(page, 'w.players()[0].x')).toBeGreaterThan(start + 200);
  expect(await wh(page, 'wh.mission.free')).toBe(false);
  expect(await wh(page, '(() => { const v = wh.mission.cameras.main.worldView, u = w.players()[0]; return u.x > v.x + 20 && u.x < v.right - 20 && u.y > v.y && u.y < v.bottom; })()')).toBe(true);
});

test('dynamic light covers the whole view, shines at night and can be switched off', async ({ page }) => {
  const errors = await begin(page);
  const sample = (): Promise<{ size: boolean; squad: number; dark: number }> => page.evaluate(async () => {
    const m = (window as any).__wh.mission, l = m.lighting, u = m.world.players()[0], map = l.map;
    const px = (x: number, y: number): Promise<number> => new Promise((r) => map.snapshotPixel(Math.round(x), Math.round(y), (c: any) => r(c.red + c.green + c.blue)));
    const lx = (u.x - map.x) / 2, ly = (u.y - map.y) / 2;
    return { size: map.displayWidth >= m.cameras.main.worldView.width, squad: await px(lx, ly), dark: await px(map.width - 6, map.height - 6) };
  });
  expect((await sample()).size).toBe(true);
  await page.evaluate(() => { const a = (window as any).__wh.app; a.campaign.active = null; a.campaign.mission = 20; a.act('tohill', ''); });
  await page.click('[data-a=recruit]');
  await page.click('[data-a=brief]');
  await page.click('[data-a=launch]');
  await page.waitForTimeout(1200);
  const night = await sample();
  expect(night.dark).toBeGreaterThan(200); // never pitch black
  expect(night.squad).toBeGreaterThan(night.dark + 80); // the lantern
  await page.keyboard.press('Escape');
  await page.click('[data-a=settings]');
  await page.uncheck('[data-s=modern]');
  await expect.poll(() => wh(page, 'wh.mission.lighting.map.visible')).toBe(false);
  expect(errors).toEqual([]);
});

test('X and G are separate weapons', async ({ page }) => {
  await begin(page);
  await wh(page, '(() => { w.specials.rocket = 1; w.specials.grenade = 2; w.special = "rocket"; w.units.filter(u => u.team === 1).forEach(u => { u.x = 20; u.y = 20; }); })()');
  const left = (): Promise<number[]> => wh(page, '[w.specials.rocket, w.specials.grenade]');
  await page.mouse.move(900, 200);
  await page.keyboard.press('g');
  await expect.poll(left).toEqual([1, 1]);
  await page.keyboard.press('x');
  await expect.poll(left).toEqual([0, 1]);
  await page.keyboard.press('x'); // pressed during the reload; empty: says so and leaves the grenades alone
  await expect(page.locator('#hud .toast')).toHaveText('Rocket launcher: none left');
  expect(await left()).toEqual([0, 1]);
});

test('pause, audio unlock and music', async ({ page }) => {
  await begin(page);
  await expect.poll(() => page.evaluate(() => [(window as any).__wh.audio.state, (window as any).__wh.audio.song])).toEqual(['running', 'battle']);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-panel=pause]')).toBeVisible();
  const t = await wh<number>(page, 'w.time');
  await page.waitForTimeout(400);
  expect(await wh<number>(page, 'w.time')).toBe(t);
  await page.click('[data-a=settings]');
  await page.click('[data-a=close]');
  await page.click('[data-a=resume]');
  await expect.poll(() => wh<number>(page, 'w.time')).toBeGreaterThan(t);
});
