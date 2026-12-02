// node scripts/tour.ts [m1 m7 ...] - screenshots of missions in action plus script time per frame, into test-results/.
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { MISSIONS } from '../src/game/data/missions.ts';

const only = process.argv.slice(2), server = await createServer({ server: { port: 5198 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
await page.goto('http://localhost:5198/#hill');
await page.click('[data-a=new]');
await page.click('[data-v=standard]');
for (const [i, m] of MISSIONS.entries()) {
  if (only.length && !only.includes(m.id)) continue;
  const bake = await page.evaluate(async (index) => {
    const { app, game } = (window as any).__wh;
    app.campaign.active = null; app.campaign.mission = index;
    app.act('tohill', '');
    await new Promise((r) => setTimeout(r, 400));
    app.act('recruit', ''); app.act('brief', '');
    const t = performance.now();
    app.act('launch', '');
    while (!game.scene.isActive('mission')) await new Promise((r) => setTimeout(r, 5));
    const ms = performance.now() - t, w = (window as any).__wh.mission.world;
    // Drop the squad beside the action, tough enough to pose for the picture.
    const t0 = w.units.find((u: any) => u.team === 1 && u.def.veh) ?? w.units.find((u: any) => u.team === 1) ?? w.players()[0], [x, y] = w.freeSpot(t0.x - 130, t0.y + 60);
    w.players().forEach((u: any, k: number) => { [u.x, u.y] = w.freeSpot(x + (k % 3) * 18, y + Math.floor(k / 3) * 18); u.hp = u.maxHp = 5000; });
    return ms;
  }, i);
  await page.mouse.move(800, 280);
  await page.waitForTimeout(700);
  await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(1500);
  await page.keyboard.press('x');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `test-results/tour-${m.id}.png` });
  const r = await page.evaluate(() => { const s = (window as any).__wh.mission; return [s.frameMs, s.world.units.length, s.game.loop.actualFps] as number[]; });
  await page.mouse.up({ button: 'right' });
  console.log(`${m.id} load ${bake.toFixed(0)}ms  script ${r[0]!.toFixed(2)}ms/frame  units ${r[1]}  fps(headless) ${r[2]!.toFixed(0)}`);
}
await browser.close();
await server.close();
process.exit(0);
