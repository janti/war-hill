import { rankBonus } from '../data/ranks.ts';
import { pitDepth } from './map.ts';
import { TILE } from './nav.ts';
import { WEAPONS } from '../data/weapons.ts';
import { STEP, type Unit, type World } from './world.ts';

const dist = (a: Unit, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

function nearestVisible(w: World, u: Unit, range: number): Unit | null {
  let best: Unit | null = null, bd = range;
  for (const p of w.units) {
    if (!w.hostile(u.team, p)) continue;
    const d = dist(u, p);
    // Nobody sees into or out of the bottom of a hole from further than a few steps.
    if ((w.cover(p) === 2 || w.cover(u) === 2) && d > 40) continue;
    if (d < bd && w.los(u.x, u.y, p.x, p.y)) { bd = d; best = p; }
  }
  return best;
}

/** One state machine for every enemy; UnitDef holds the differences. Decisions run about five times a second, staggered. */
export function thinkEnemy(w: World, u: Unit): void {
  const ai = u.ai!, d = u.def;
  ai.t -= STEP; ai.heavy -= STEP;
  if (w.time >= ai.thinkAt) {
    const dt = 0.2;
    ai.thinkAt = w.time + dt;
    const alerted = ai.state !== 'IDLE' && ai.state !== 'PATROL';
    const t = nearestVisible(w, u, d.sight * (alerted ? 1.3 : 1));
    if (t) {
      ai.notice += dt / (d.react * w.diff.reaction * (alerted ? 0.7 : 1) * (dist(u, t) < 90 ? 0.5 : 1));
      ai.target = t.id; ai.seen = [t.x, t.y];
    } else { ai.target = 0; ai.notice = Math.max(0, ai.notice - dt * 0.35); }

    if (t && ai.notice >= 1 && ai.state !== 'ATTACK' && ai.state !== 'REPOSITION' && ai.state !== 'RETREAT') {
      ai.state = 'ATTACK'; ai.t = w.rng.range(2, 4);
      if (!ai.route) u.path = [];
      for (const f of w.units) if (f.team === 1 && f.alive && f.ai && f !== u && dist(f, u) < (d.alarm ?? 130)) {
        f.ai.seen = [t.x, t.y];
        f.ai.notice = Math.max(f.ai.notice, 0.5);
        if (f.ai.state === 'IDLE' || (f.ai.state === 'PATROL' && !f.ai.route)) { f.ai.state = 'ALERT'; f.ai.t = 8; }
      }
      if (d.alarm) w.emit({ t: 'alarm', x: u.x, y: u.y });
    }
    if (ai.route) routeStep(w, u); else decide(w, u, t);
  }
  shoot(w, u);
}

/** Convoys never stop for a fight. */
function routeStep(w: World, u: Unit): void {
  const ai = u.ai!, g = ai.patrol[ai.leg];
  if (!g) return;
  if (Math.hypot(g[0] - u.x, g[1] - u.y) < 26) ai.leg++;
  else if (!u.path.length) w.go(u, g[0], g[1]);
}

function decide(w: World, u: Unit, t: Unit | null): void {
  const ai = u.ai!, d = u.def, range = WEAPONS[u.weapon]!.range * 0.9;
  if (d.fixed) { if (ai.state === 'ATTACK' && !t) { ai.state = 'ALERT'; ai.t = 5; } if (ai.state === 'ALERT' && ai.t <= 0) ai.state = 'IDLE'; return; }
  // Nobody fights while swimming: get out first.
  // At the bottom of a hole with a fight going on: climb to the firing step.
  if (w.cover(u) === 2 && ai.seen && !d.fixed && !u.path.length) { const s = step(w, u); if (s) { w.go(u, s[0], s[1]); return; } }
  if (w.depth(u) === 2) { if (!u.path.length) w.go(u, ...w.freeSpot(u.x, u.y)); return; }
  switch (ai.state) {
    case 'IDLE':
      if (ai.t <= 0) {
        ai.t = w.rng.range(2, 6);
        if (w.rng.chance(0.55) && !d.veh) { const [x, y] = w.freeSpot(ai.home[0] + w.rng.range(-46, 46), ai.home[1] + w.rng.range(-46, 46)); w.go(u, x, y); u.speedMul = 0.5; }
      }
      break;
    case 'PATROL': {
      u.speedMul = 0.6;
      const g = ai.patrol[ai.leg % ai.patrol.length];
      if (!g) { ai.state = 'IDLE'; break; }
      if (Math.hypot(g[0] - u.x, g[1] - u.y) < 34) ai.leg++;
      else if (!u.path.length) w.go(u, g[0] + w.rng.range(-12, 12), g[1] + w.rng.range(-12, 12));
      break;
    }
    case 'ALERT': case 'CHASE':
      u.speedMul = 1;
      if (ai.seen && !u.path.length && Math.hypot(ai.seen[0] - u.x, ai.seen[1] - u.y) > 60) w.go(u, ai.seen[0], ai.seen[1]);
      if (ai.t <= 0) {
        ai.state = ai.patrol.length ? 'PATROL' : 'IDLE'; ai.t = 2;
        if (!ai.patrol.length) w.go(u, ai.home[0], ai.home[1]);
      }
      break;
    case 'ATTACK':
      u.speedMul = 1;
      if (!t) { ai.state = 'CHASE'; ai.t = 9; break; }
      if (dist(u, t) > range) { if (!u.path.length) w.go(u, t.x, t.y); } else if (!d.veh || dist(u, t) < range * 0.6) u.path = [];
      if (!d.veh && u.hp < d.hp * 0.4 && w.rng.chance(0.06)) { ai.state = 'RETREAT'; ai.t = 2; w.flee(u, t.x, t.y); break; }
      if (ai.t <= 0) {
        ai.state = 'REPOSITION'; ai.t = w.rng.range(0.7, 1.5);
        const [x, y] = coverSpot(w, u, t);
        w.go(u, x, y);
      }
      break;
    case 'REPOSITION':
      if (ai.t <= 0 || !u.path.length) { ai.state = t ? 'ATTACK' : 'CHASE'; ai.t = t ? w.rng.range(1.8, 4) : 9; }
      break;
    case 'RETREAT':
      u.speedMul = 1.15;
      if (ai.t <= 0) { ai.state = 'CHASE'; ai.t = 9; u.speedMul = 1; }
      break;
    case 'DEAD': break;
  }
}

/** Best of a few random steps: near low cover if there is any, otherwise just somewhere else. */
/** Nearest firing step within three tiles. */
function step(w: World, u: Unit): [number, number] | null {
  const tx = Math.floor(u.x / TILE), ty = Math.floor(u.y / TILE);
  let best: [number, number] | null = null, bd = 9;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (pitDepth(w.map, tx + a, ty + b) === 1 && Math.hypot(a, b) < bd) { bd = Math.hypot(a, b); best = [(tx + a + 0.5) * TILE, (ty + b + 0.5) * TILE]; }
  return best;
}
function coverSpot(w: World, u: Unit, t: Unit): [number, number] {
  let best: [number, number] = [u.x, u.y], score = -1e9;
  for (let i = 0; i < 6; i++) {
    const a = w.rng.range(0, 6.283), r = w.rng.range(30, 75), p = w.freeSpot(u.x + Math.cos(a) * r, u.y + Math.sin(a) * r);
    const k = Math.atan2(t.y - p[1], t.x - p[0]), c = w.propAt(p[0] + Math.cos(k) * 30, p[1] + Math.sin(k) * 30);
    const hole = pitDepth(w.map, Math.floor(p[0] / TILE), Math.floor(p[1] / TILE)), s = (c?.def.shot === 1 ? 60 : 0) + (hole === 1 ? 80 : hole === 2 ? -30 : 0) - Math.abs(Math.hypot(t.x - p[0], t.y - p[1]) - 150) * 0.3 + w.rng.range(0, 20);
    if (s > score) { score = s; best = p; }
  }
  return best;
}

function shoot(w: World, u: Unit): void {
  const ai = u.ai!, d = u.def, t = w.unit(ai.target);
  if (!t || !t.alive || t.inside || !w.canUse(u, u.weapon) || ai.notice < 1 || ai.state === 'RETREAT') { ai.burst = 0; return; }
  const want = Math.atan2(t.y - u.y, t.x - u.x);
  let diff = want - u.aim;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  u.aim += Math.max(-7 * STEP, Math.min(7 * STEP, diff));
  if (Math.abs(diff) > 0.35) return;
  const gap = dist(u, t);
  if (d.heavy && ai.heavy <= 0 && gap > 70 && gap < WEAPONS[d.heavy]!.range * 0.95) {
    ai.heavy = d.heavyEvery! * w.rng.range(0.85, 1.25) * w.diff.reaction;
    w.launch(u, WEAPONS[d.heavy]!, t.x + w.rng.range(-16, 16), t.y + w.rng.range(-16, 16), 2 * w.diff.enemySpread);
    ai.pause = 0.6;
    return;
  }
  if (gap > WEAPONS[u.weapon]!.range) return;
  if (ai.burst > 0) {
    ai.burst -= STEP;
    w.fire(u, t.x, t.y, d.aim * w.diff.enemySpread);
    if (ai.burst <= 0) ai.pause = d.pause * w.rng.range(0.7, 1.4) * w.diff.reaction;
  } else if ((ai.pause -= STEP) <= 0) ai.burst = d.burst;
}

/** Soldiers without a trigger order defend themselves at short range. */
export function thinkFriend(w: World, u: Unit): void {
  if ((Math.floor(w.time * 60) + u.id * 5) % 12 === 0) u.lastHitBy = nearestVisible(w, u, WEAPONS[u.weapon]!.range * rankBonus(u.rank).range * 0.62)?.id ?? 0;
  const t = w.unit(u.lastHitBy);
  if (!t || !t.alive || t.team !== 1) return;
  u.aim = Math.atan2(t.y - u.y, t.x - u.x);
  const b = rankBonus(u.rank), beat = 0.9 * b.reaction;
  if ((w.time + u.id * 0.37) % (0.35 + beat) < 0.35) w.fire(u, t.x, t.y, 1.5 * b.spread);
}
