import type { MissionDef } from '../data/missionTypes.ts';
import { UNITS } from '../data/units.ts';
import { WEAPONS } from '../data/weapons.ts';
import { PROPS } from '../data/props.ts';
import { footPass, T } from './map.ts';
import { World } from './world.ts';

/** Structural problems of a mission; an empty list means it can be loaded and its targets reached. */
export function validateMission(d: MissionDef): string[] {
  const e: string[] = [], inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < d.w && y < d.h;
  if (d.squad < 1 || d.squad > 5) e.push(`squad size ${d.squad}`);
  if (!d.briefing || !d.objective.text) e.push('missing text');
  for (const g of d.enemies) {
    if (!UNITS[g.type]) e.push(`enemy ${g.type}`);
    for (const [x, y] of [[g.x, g.y], ...(g.patrol ?? [])] as [number, number][]) if (!inside(x, y)) e.push(`${g.type} outside map at ${x},${y}`);
  }
  for (const p of d.props) if (!PROPS[p.type]) e.push(`prop ${p.type}`);
  for (const p of d.pickups) if (p.type.startsWith('weapon:') && WEAPONS[p.type.slice(7)]?.slot !== 'primary') e.push(`pickup ${p.type}`);
  for (const w of d.unlock ?? []) if (WEAPONS[w]?.slot !== 'primary') e.push(`unlock ${w}`);
  for (const v of d.vehicles ?? []) if (!UNITS[v.type]?.veh) e.push(`vehicle ${v.type}`);
  for (const o of [d.objective, d.optional]) {
    if (!o) continue;
    if (['capture', 'extract', 'rescue'].includes(o.type) && (!o.zone || !inside(o.zone.x, o.zone.y))) e.push(`${o.type} needs a zone`);
    if (o.type === 'survive' && !o.seconds) e.push('survive needs seconds');
    if (o.type === 'convoy' && !d.enemies.some((g) => g.tag === o.tag && g.patrol && g.at)) e.push('convoy needs a timed group with a route');
    if (['destroy', 'rescue'].includes(o.type) && !d.props.some((p) => p.tag === o.tag)) e.push(`no prop tagged ${o.tag}`);
    if (['vehicles', 'convoy'].includes(o.type) && !d.enemies.some((g) => g.tag === o.tag && UNITS[g.type]?.veh)) e.push(`no vehicle tagged ${o.tag}`);
    if (o.protect && !d.props.some((p) => p.tag === o.protect)) e.push(`nothing tagged ${o.protect}`);
  }
  if (e.length) return e;
  let w: World;
  try { w = new World(d, Array.from({ length: d.squad }, (_, i) => ({ soldierId: i + 1, weapon: 'smg', rank: 0 }))); } catch (x) { return [String(x)]; }
  if (!footPass(w.map, ...d.start)) e.push('start is blocked');
  for (const g of d.enemies) {
    if (UNITS[g.type]!.veh?.move === 'water') continue;
    for (const [x, y] of [[g.x, g.y], ...(g.patrol ?? [])] as [number, number][]) if (!footPass(w.map, x, y)) e.push(`${g.type} point ${x},${y} is blocked`); else if (!w.reachable(x, y)) e.push(`${g.type} point ${x},${y} unreachable`);
  }
  for (const p of d.pickups) if (!footPass(w.map, p.x, p.y) || !w.reachable(p.x, p.y)) e.push(`pickup ${p.type} ${p.x},${p.y}`);
  for (const v of d.vehicles ?? []) if (UNITS[v.type]!.veh!.move === 'water' ? w.map.terrain[v.y * d.w + v.x] !== T.WATER : !footPass(w.map, v.x, v.y)) e.push(`vehicle ${v.type} ${v.x},${v.y}`);
  for (const p of w.map.props) if (p.tag && !w.reachable(p.tx, p.ty)) e.push(`target ${p.def.id} unreachable`);
  for (const o of [d.objective, d.optional]) if (o?.zone && !w.reachable(Math.floor(o.zone.x), Math.floor(o.zone.y))) e.push('zone unreachable');
  return e;
}
export function validateAll(list: MissionDef[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}, ids = new Set<string>();
  for (const m of list) { const e = validateMission(m); if (ids.has(m.id)) e.push('duplicate id'); ids.add(m.id); if (e.length) out[m.id] = e; }
  return out;
}
