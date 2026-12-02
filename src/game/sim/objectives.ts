import type { ObjectiveDef, Zone } from '../data/missionTypes.ts';
import { TILE } from './nav.ts';
import { STEP, type Unit, type World } from './world.ts';

export interface ObjectiveState { def: ObjectiveDef; total: number; left: number; /** 0..1 for capture, seconds left for survive. */ progress: number; done: boolean; failed: string }
export const CAPTURE_SECONDS = 5;

const inZone = (u: { x: number; y: number }, z: Zone): boolean => Math.hypot(u.x / TILE - z.x - 0.5, u.y / TILE - z.y - 0.5) < z.r;
const enemies = (w: World, tag?: string): Unit[] => w.units.filter((u) => u.team === 1 && u.alive && (!tag || u.tag === tag));
const pending = (w: World, tag?: string): number => w.waves.filter((g) => !tag || g.tag === tag).reduce((n, g) => n + (g.n ?? 1), 0);

function remaining(w: World, d: ObjectiveDef): number {
  switch (d.type) {
    case 'eliminate': case 'vehicles': case 'convoy': return enemies(w, d.tag).length + pending(w, d.tag);
    case 'destroy': return w.map.props.filter((p) => p.alive && p.tag === d.tag).length;
    default: return 1;
  }
}
export function newObjective(w: World, def: ObjectiveDef): ObjectiveState {
  const n = remaining(w, def);
  return { def, total: n, left: n, progress: def.type === 'survive' ? def.seconds! : 0, done: false, failed: '' };
}

/** Shared handlers; missions only configure them. */
export function evalObjective(w: World, o: ObjectiveState): void {
  const d = o.def;
  if (o.done || o.failed) return;
  if (d.protect && !w.map.props.some((p) => p.alive && p.tag === d.protect)) { o.failed = 'You had one thing to protect.'; return; }
  switch (d.type) {
    case 'eliminate': case 'destroy': case 'vehicles':
      o.left = remaining(w, d); o.done = o.left === 0; break;
    case 'convoy':
      o.left = remaining(w, d);
      if (enemies(w, d.tag).some((u) => u.ai!.patrol.length > 0 && u.ai!.leg >= u.ai!.patrol.length)) o.failed = 'The convoy got away.';
      else o.done = o.left === 0;
      break;
    case 'capture': {
      const own = w.players().some((u) => inZone(w.body(u), d.zone!)), foe = enemies(w).some((u) => inZone(u, d.zone!));
      if (own && !foe && !w.counterAt) w.counterAt = w.time;
      o.progress = own && !foe ? Math.min(1, o.progress + STEP / (d.seconds ?? CAPTURE_SECONDS)) : foe ? o.progress : Math.max(0, o.progress - STEP / 12);
      if (o.progress >= 1) { o.done = true; o.left = 0; }
      break;
    }
    case 'extract': {
      const all = w.players();
      o.left = all.filter((u) => !inZone(w.body(u), d.zone!)).length; o.total = all.length;
      o.done = all.length > 0 && o.left === 0;
      break;
    }
    case 'survive':
      o.progress = Math.max(0, o.progress - STEP);
      if (o.progress === 0) { o.done = true; o.left = 0; }
      break;
    case 'rescue': {
      const p = w.units.find((u) => u.def.id === 'prisoner');
      if (!p?.alive) { o.failed = 'The prisoner is dead. Awkward.'; break; }
      o.progress = p.follow ? 0.5 : 0;
      if (p.follow && inZone(p, d.zone!)) { o.done = true; o.left = 0; }
      break;
    }
  }
}

/** World positions worth a marker. */
export function markers(w: World, o: ObjectiveState): { x: number; y: number; zone?: number }[] {
  const d = o.def;
  if (o.done || o.failed) return [];
  if (d.type === 'destroy') return w.map.props.filter((p) => p.alive && p.tag === d.tag).map((p) => ({ x: p.x, y: p.y }));
  if (d.type === 'vehicles' || d.type === 'convoy' || (d.type === 'eliminate' && (d.tag || o.left <= 4))) return enemies(w, d.tag).map((u) => ({ x: u.x, y: u.y }));
  if (d.type === 'survive' && d.protect) return w.map.props.filter((p) => p.alive && p.tag === d.protect).map((p) => ({ x: p.x, y: p.y }));
  if (d.type === 'rescue') { const p = w.units.find((u) => u.def.id === 'prisoner'); if (p && !p.follow) return [{ x: p.x, y: p.y }]; }
  return d.zone ? [{ x: (d.zone.x + 0.5) * TILE, y: (d.zone.y + 0.5) * TILE, zone: d.zone.r * TILE }] : [];
}
