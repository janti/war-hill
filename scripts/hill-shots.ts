// node scripts/hill-shots.ts - screenshots of graves, memorial and barracks with made-up soldiers, into test-results/.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5198 }, logLevel: 'error' });
await server.listen();
mkdirSync('test-results', { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
await page.goto('http://localhost:5198/#hill');
for (const a of ['[data-a=new]', '[data-v=standard]', '[data-a=recruit]']) await page.click(a);
const fill = async (n: number): Promise<void> => {
  await page.evaluate((n) => {
    const { app, hill } = (window as any).__wh, c = app.campaign, xp = [0, 30, 90, 170, 280, 420, 600, 820, 1080, 1400], sv = [0, 1, 2, 3, 5, 7, 10, 12, 14, 18];
    c.soldiers = c.soldiers.filter((x: any) => x.status === 'active');
    for (let i = 0; i < n; i++) {
      const k = n < 20 ? i % 10 : Math.floor(((i * 37) % 100) ** 2 / 1000);
      c.soldiers.push({ id: 1000 + n * 200 + i, name: `Biscuit Plum ${i}`, xp: xp[k], weapon: 'smg', personality: 0, attempted: sv[k], survived: sv[k], kills: k * 3, status: 'dead', death: { missionId: 'm1', missionName: 'Big Trouble', epitaph: 'Left the kettle on.', order: i } });
    }
    hill.syncGraves(true); app.hillMenu();
  }, n);
  await page.waitForTimeout(300);
};
const shot = (n: number): Promise<Buffer> => page.screenshot({ path: `test-results/hill${n}.png` });
await fill(10);
await page.evaluate(() => (window as any).__wh.app.showGrave(1000 + 2000 + 8));
await shot(1);
await page.evaluate(() => (window as any).__wh.app.closeGrave());
const at = await page.evaluate(() => { const s = (window as any).__wh.hill, g = [...s.graves.values()][3] as any, c = s.cameras.main; return [(g.x - c.worldView.x) * c.zoom, (g.y - 5 - c.worldView.y) * c.zoom]; });
await fill(70);
await page.mouse.move(at[0]!, at[1]!);
await page.waitForTimeout(200);
await shot(2);
await fill(10);
await page.click('[data-a=memorial]');
await shot(3);
await page.click('[data-a=close]');
await page.click('[data-a=barracks]');
await shot(4);
await page.goto('about:blank');
await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr">${[1, 2, 3, 4].map((i) => `<img style="width:800px" src="data:image/png;base64,${readFileSync(`test-results/hill${i}.png`).toString('base64')}">`).join('')}`);
await page.screenshot({ path: 'test-results/hill-sheet.png' });
await browser.close();
process.exit(0);
