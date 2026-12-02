// node scripts/balance.ts [runs] [missionId] - bot win rate, duration and losses per mission.
import { MISSIONS } from '../src/game/data/missions.ts';
import { playBot } from '../tests/bot.ts';

const runs = Number(process.argv[2] ?? 8), only = process.argv[3];
for (const m of MISSIONS) {
  if (only && m.id !== only) continue;
  const t0 = performance.now();
  const r = Array.from({ length: runs }, (_, i) => playBot(m, { seed: i + 1, weapon: i % 2 && m.squad > 2 ? 'rifle' : 'smg', rank: 2 }));
  const win = r.filter((x) => x.outcome === 'success'), avg = (f: (x: (typeof r)[0]) => number, l = r): string => (l.reduce((s, x) => s + f(x), 0) / (l.length || 1)).toFixed(1);
  const why = [...new Set(r.filter((x) => x.outcome !== 'success').map((x) => x.why || `timeout left ${x.world.objective.left}`))];
  console.log(`${m.id.padEnd(4)} win ${win.length}/${runs}  time ${avg((x) => x.seconds, win)}s  lost ${avg((x) => x.lost)}/${m.squad}  cpu ${((performance.now() - t0) / runs).toFixed(0)}ms  ${why.join(' | ')}`);
}
