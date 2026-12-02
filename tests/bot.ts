import type { MissionDef } from '../src/game/data/missionTypes.ts';
import type { DifficultyId } from '../src/game/data/difficulty.ts';
import { WEAPONS } from '../src/game/data/weapons.ts';
import { TILE } from '../src/game/sim/nav.ts';
import { markers } from '../src/game/sim/objectives.ts';
import { World, type Unit } from '../src/game/sim/world.ts';

export interface BotResult { outcome: string; seconds: number; lost: number; why: string; world: World }
export const squadOf = (n: number, weapon = 'smg', rank = 1) => Array.from({ length: n }, (_, i) => ({ soldierId: i + 1, weapon, rank }));

/**
 * A mediocre player using only the public commands: walks toward the objective, stops to shoot what it sees,
 * uses explosives on buildings and armour. Proves missions can be finished, not that they are fun.
 */
export function playBot(d: MissionDef, opts: { seed?: number; weapon?: string; difficulty?: DifficultyId; limit?: number; rank?: number } = {}): BotResult {
  const w = new World(d, squadOf(d.squad, opts.weapon ?? 'smg', opts.rank ?? 1), opts.difficulty ?? 'standard', opts.seed ?? 1);
  const limit = opts.limit ?? 600;
  let next = 0, strafe = 1;
  while (w.outcome === 'playing' && w.time < limit) {
    w.step();
    if (w.time < next) continue;
    next = w.time + 0.2;
    const me = w.players();
    if (!me.length) break;
    const ids = me.map((u) => u.id), lead = me[0]!, cx = me.reduce((s, u) => s + u.x, 0) / me.length, cy = me.reduce((s, u) => s + u.y, 0) / me.length;
    const near = (a: { x: number; y: number }): number => Math.hypot(a.x - cx, a.y - cy);
    const range = WEAPONS[lead.weapon]!.range * 0.92;
    const foes = w.units.filter((u) => u.team === 1 && u.alive && near(u) < 330 && me.some((m) => w.los(m.x, m.y, u.x, u.y))).sort((a, b) => near(a) - near(b));
    const boom = (x: number, y: number): boolean => {
      const gap = near({ x, y });
      for (const k of ['rocket', 'gl', 'grenade'] as const) if (w.specials[k]! > 0 && gap > 80 && gap < WEAPONS[k]!.range * 0.9) return w.useSpecial(ids, x, y, k);
      return false;
    };
    const t: Unit | undefined = foes[0];
    const heavy = foes.find((f) => (f.def.veh?.armor ?? 0) > 0.3);
    if (heavy) boom(heavy.x, heavy.y); else if (foes.length > 2 && w.specials.grenade! > 1 && near(foes[0]!) > 90) w.useSpecial(ids, foes[0]!.x, foes[0]!.y, 'grenade');
    if (t && near(t) < range) {
      w.setFire(ids, t.x, t.y, true);
      if (Math.floor(w.time) % 2 === 0) { // keep moving sideways, like a player would
        strafe = Math.floor(w.time / 4) % 2 ? 1 : -1;
        const a = Math.atan2(t.y - cy, t.x - cx) + strafe * 1.6;
        const [x, y] = w.freeSpot(cx + Math.cos(a) * 45, cy + Math.sin(a) * 45);
        w.orderMove(ids, x, y);
      }
      continue;
    }
    w.setFire(ids, cx, cy, false);
    const hurt = me.some((u) => u.hp < 55), kit = w.pickups.filter((p) => p.alive && (p.type === 'medkit' ? hurt : p.type === 'rocket' || p.type === 'ammo' && near(p) < 200)).sort((a, b) => near(a) - near(b))[0];
    const marks = markers(w, w.objective), all = w.units.filter((u) => u.team === 1 && u.alive);
    let goal: { x: number; y: number } | undefined = marks.sort((a, b) => near(a) - near(b))[0];
    if (!goal && w.objective.def.type === 'eliminate') goal = all.sort((a, b) => near(a) - near(b))[0];
    if (w.objective.def.type === 'survive') goal = w.objective.def.protect ? { x: (d.start[0] + 0.5) * TILE, y: (d.start[1] + 0.5) * TILE } : goal;
    const prop = w.objective.def.type === 'destroy' ? w.map.props.find((p) => p.alive && p.x === goal?.x && p.y === goal?.y) : undefined;
    const armed = ['rocket', 'gl', 'grenade'].some((k) => w.specials[k]! > 0);
    if (prop && !armed && near(prop) < 135) { w.setFire(ids, prop.x, prop.y, true); continue; }
    if (prop && armed && near(prop) < 260 && !foes.length) {
      if (near(prop) < 170 && near(prop) > 95) { boom(prop.x, prop.y); continue; }
      else if (near(prop) <= 95) { const a = Math.atan2(cy - prop.y, cx - prop.x); w.orderMove(ids, prop.x + Math.cos(a) * 140, prop.y + Math.sin(a) * 140); continue; }
    }
    if (kit && near(kit) < 420 && !foes.length) goal = kit;
    if (heavy && w.specials.rocket! > 0) continue;
    if (goal && Math.round(w.time * 5) % 5 === 0) w.orderMove(ids, goal.x, goal.y);
  }
  return { outcome: w.outcome, seconds: Math.round(w.time), lost: d.squad - w.players().length, why: w.failReason, world: w };
}
