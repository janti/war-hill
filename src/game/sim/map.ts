import type { Biome, MissionDef } from '../data/missionTypes.ts';
import { PROPS, type PropDef } from '../data/props.ts';
import { findTiles, TILE, type Pass } from './nav.ts';
import { smooth } from './noise.ts';
import { Rng } from './rng.ts';

export const T = { GROUND: 0, ALT: 1, ROAD: 2, WATER: 3, SHALLOW: 4, FLOOR: 5, FIELD: 6, ICE: 7 } as const;

/**
 * A hole is a real shape, not a set of tiles: a round foxhole or crater, or a trench along a segment, in pixels.
 * Closer than `deep` to its centre line is the bottom, closer than `step` the firing step.
 */
export interface Hole { line: boolean; ax: number; ay: number; bx: number; by: number; step: number; deep: number }
export const holeDistance = (h: Hole, x: number, y: number): number => {
  if (!h.line) return Math.hypot(x - h.ax, y - h.ay);
  const dx = h.bx - h.ax, dy = h.by - h.ay, k = Math.max(0, Math.min(1, ((x - h.ax) * dx + (y - h.ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - h.ax - dx * k, y - h.ay - dy * k);
};
/** 0 none, 1 firing step (shoot over the edge), 2 bottom (nobody can shoot out or in), at a point. */
export function pitAt(m: GameMap, x: number, y: number): 0 | 1 | 2 {
  const ids = m.holeTiles.get(Math.floor(y / 32) * m.w + Math.floor(x / 32));
  let best: 0 | 1 | 2 = 0;
  for (const i of ids ?? []) { const h = m.holes[i]!, d = holeDistance(h, x, y); if (d < h.deep) return 2; if (d < h.step) best = 1; }
  return best;
}
/** Tile summary for path costs and vehicles: the deepest part a body standing on the tile would touch. */
export function pitDepth(m: GameMap, tx: number, ty: number): 0 | 1 | 2 { return tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? 0 : (m.pit[ty * m.w + tx]! as 0 | 1 | 2); }
export function addHole(m: GameMap, h: Hole): void {
  const id = m.holes.push(h) - 1, pad = h.step + 2;
  const x0 = Math.floor((Math.min(h.ax, h.bx) - pad) / 32), x1 = Math.floor((Math.max(h.ax, h.bx) + pad) / 32), y0 = Math.floor((Math.min(h.ay, h.by) - pad) / 32), y1 = Math.floor((Math.max(h.ay, h.by) + pad) / 32);
  for (let ty = Math.max(0, y0); ty <= Math.min(m.h - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(m.w - 1, x1); tx++) {
    const i = ty * m.w + tx, list = m.holeTiles.get(i) ?? [], d = holeDistance(h, (tx + 0.5) * 32, (ty + 0.5) * 32);
    list.push(id); m.holeTiles.set(i, list);
    const depth = h.deep && d < h.deep + 12 ? 2 : d < h.step + 8 ? 1 : 0;
    if (depth > m.pit[i]!) m.pit[i] = depth;
  }
}
export const PIT_SPEED = [1, 0.75, 0.6] as const;

export interface Prop {
  id: number; def: PropDef; tx: number; ty: number; /** centre, pixels */ x: number; y: number;
  hp: number; alive: boolean; tag: string; scatter: boolean; spawnT: number; spawns: number; guard: number;
}
export interface GameMap { w: number; h: number; biome: Biome; terrain: Uint8Array; at: Int16Array; props: Prop[]; holes: Hole[]; holeTiles: Map<number, number[]>; pit: Uint8Array }

/** [prop, weight] per biome. */
export const SCATTER: Record<Biome, readonly (readonly [string, number])[]> = {
  jungle: [['palm', 6], ['bush', 4], ['rock', 1]],
  desert: [['cactus', 3], ['rock', 4], ['bush', 1]],
  snow: [['pine', 7], ['rock', 1]],
  country: [['oak', 4], ['bush', 3], ['hay', 1]],
  urban: [['lamp', 2], ['crate', 2], ['barricade', 1], ['oak', 1]],
  base: [['crate', 3], ['sandbag', 2], ['lamp', 1], ['rock', 1]],
};

/** Direction of travel of the bridge at this tile. */
export function bridgeRunsEast(m: GameMap, tx: number, ty: number): boolean {
  const is = (x: number, y: number): boolean => { const i = x < 0 || y < 0 || x >= m.w || y >= m.h ? -1 : m.at[y * m.w + x]!; return i >= 0 && m.props[i]!.def.bridge === true; };
  const run = (dx: number, dy: number): number => { let n = 0; for (const s of [1, -1]) for (let k = 1; is(tx + dx * k * s, ty + dy * k * s); k++) n++; return n; };
  return run(1, 0) >= run(0, 1);
}

export function footPass(m: GameMap, tx: number, ty: number, crush = false): boolean {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return false;
  const i = ty * m.w + tx, pi = m.at[i]!;
  if (pi >= 0) {
    const d = m.props[pi]!.def;
    if (d.bridge) return true;
    if (d.blocks && !(crush && d.crush)) return false;
  }
  return m.terrain[i] !== T.WATER;
}
/** People can also swim; spawns and cover spots keep using footPass and stay dry. */
export function swimPass(m: GameMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return false;
  const pi = m.at[ty * m.w + tx]!;
  return pi < 0 || m.props[pi]!.def.bridge || !m.props[pi]!.def.blocks;
}
/** 0 dry (bridges and ice too), 1 shallow, 2 deep. */
export function waterDepth(m: GameMap, tx: number, ty: number): 0 | 1 | 2 {
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return 0;
  const i = ty * m.w + tx, t = m.terrain[i]!, pi = m.at[i]!;
  if (pi >= 0 && m.props[pi]!.def.bridge) return 0;
  return t === T.WATER ? 2 : t === T.SHALLOW ? 1 : 0;
}
/** Walking speed by depth; the path finder uses the inverse, so a nearby bridge wins over a swim. */
export const WATER_SPEED = [1, 0.58, 0.32] as const;
export const waterPass = (m: GameMap, tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < m.w && ty < m.h && m.terrain[ty * m.w + tx] === T.WATER;

export function buildMap(d: MissionDef): GameMap {
  const { w, h } = d, rng = new Rng(d.seed);
  const m: GameMap = { w, h, biome: d.biome, terrain: new Uint8Array(w * h), at: new Int16Array(w * h).fill(-1), props: [], holes: [], holeTiles: new Map(), pit: new Uint8Array(w * h) };
  const put = (x: number, y: number, t: number): void => { if (x >= 0 && y >= 0 && x < w && y < h) m.terrain[y * w + x] = t; };
  for (let i = 0; i < 14; i++) {
    const cx = rng.int(0, w - 1), cy = rng.int(0, h - 1), r = rng.range(1.5, 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - cx, y - cy) < r) put(x, y, T.ALT);
  }
  const line = (pts: [number, number][], width: number, t: number): void => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3) || 1;
      for (let k = 0; k <= n; k++) {
        const px = ax + ((bx - ax) * k) / n, py = ay + ((by - ay) * k) / n, r = width / 2;
        for (let y = Math.floor(py - r); y <= py + r; y++) for (let x = Math.floor(px - r); x <= px + r; x++) if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= r) put(x, y, t);
      }
    }
  };
  // Water last: a river cuts the road, so the bridge is the crossing.
  const water = (a: MissionDef['areas'][number]): number => (a.kind === 'river' || a.kind === 'lake' ? 1 : 0);
  for (const a of [...d.areas].sort((p, q) => water(p) - water(q))) {
    if ('pts' in a) {
      const t = { river: T.WATER, road: T.ROAD, ice: T.ICE, mud: T.SHALLOW, trench: T.GROUND }[a.kind];
      if (a.kind === 'river') line(a.pts, a.width + 1.5, T.SHALLOW);
      // A trench: about 28 px wide, a narrow bottom with a firing step along both sides.
      if (a.kind === 'trench') { for (let i = 1; i < a.pts.length; i++) addHole(m, { line: true, ax: a.pts[i - 1]![0] * 32, ay: a.pts[i - 1]![1] * 32, bx: a.pts[i]![0] * 32, by: a.pts[i]![1] * 32, step: 14, deep: 6 }); continue; }
      line(a.pts, a.width, t);
    } else if (a.kind === 'foxhole') {
      // A round hole for one or two men.
      const x = (a.x + a.w / 2) * 32, y = (a.y + a.h / 2) * 32;
      addHole(m, { line: false, ax: x, ay: y, bx: x, by: y, step: 15, deep: 7 });
    } else for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
      if (a.kind === 'field') put(x, y, T.FIELD);
      else if (a.kind === 'floor') put(x, y, T.FLOOR);
      else {
        const e = Math.hypot((x + 0.5 - a.x - a.w / 2) / (a.w / 2), (y + 0.5 - a.y - a.h / 2) / (a.h / 2));
        if (e <= 1) put(x, y, a.kind === 'icelake' ? T.ICE : e > 0.75 ? T.SHALLOW : T.WATER);
      }
    }
  }
  const place = (type: string, tx: number, ty: number, tag: string, scatter: boolean): Prop | null => {
    const def = PROPS[type];
    if (!def) throw new Error(`Unknown prop ${type} in ${d.id}`);
    for (let y = ty; y < ty + def.h; y++) for (let x = tx; x < tx + def.w; x++) if (x < 0 || y < 0 || x >= w || y >= h || m.at[y * w + x]! >= 0) return null;
    const pr: Prop = { id: m.props.length, def, tx, ty, x: (tx + def.w / 2) * TILE, y: (ty + def.h / 2) * TILE, hp: def.hp, alive: true, tag, scatter, spawnT: 2, spawns: def.spawn?.max ?? 0, guard: 0 };
    m.props.push(pr);
    for (let y = ty; y < ty + def.h; y++) for (let x = tx; x < tx + def.w; x++) {
      m.at[y * w + x] = pr.id;
      if (!def.bridge && m.terrain[y * w + x] === T.WATER) put(x, y, T.SHALLOW);
    }
    return pr;
  };
  for (const o of d.props) for (let i = 0; i < (o.n ?? 1); i++) {
    const pr = place(o.type, o.x + i * (o.dx ?? 1), o.y + i * (o.dy ?? 0), o.tag ?? '', false);
    if (!pr) throw new Error(`Prop ${o.type} at ${o.x},${o.y} (#${i}) does not fit in ${d.id}`);
    if (o.guard) pr.guard = -1;
  }

  // Bridges end one tile past the shore; the rest of the authored row becomes the road leading up to them.
  const span = m.props.filter((p) => p.def.bridge), wetAt = (x: number, y: number): boolean => { const t = x < 0 || y < 0 || x >= w || y >= h ? -1 : m.terrain[y * w + x]!; return t === T.WATER || t === T.SHALLOW; };
  const dry = (x: number, y: number, dx: number, dy: number): boolean => !wetAt(x, y) && !wetAt(x + dx, y + dy) && !wetAt(x - dx, y - dy);
  const deck = new Set(span.map((p) => p.ty * w + p.tx)), roads = m.terrain.slice();
  const spare = span.filter((p) => {
    const [dx, dy] = bridgeRunsEast(m, p.tx, p.ty) ? [1, 0] : [0, 1];
    // Parallel rows end together.
    for (const s of [-1, 0, 1]) if ((s === 0 || deck.has((p.ty + dx * s) * w + p.tx + dy * s)) && !dry(p.tx + dy * s, p.ty + dx * s, dx, dy)) return false;
    return true;
  });
  const roadNear = (x: number, y: number): boolean => { for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (x + a >= 0 && x + a < w && roads[(y + b) * w + x + a] === T.ROAD) return true; return false; };
  for (const p of spare) { p.alive = false; m.at[p.ty * w + p.tx] = -1; if (roadNear(p.tx, p.ty)) put(p.tx, p.ty, T.ROAD); }
  // Scatter stays away from everything that matters.
  const keep: [number, number, number][] = [[d.start[0], d.start[1], 3.2]];
  for (const e of d.enemies) { keep.push([e.x, e.y, 1.6]); for (const [x, y] of e.patrol ?? []) keep.push([x, y, 1.6]); }
  for (const v of [...(d.vehicles ?? []), ...d.pickups]) keep.push([v.x, v.y, 2]);
  for (const o of [d.objective, d.optional]) if (o?.zone) keep.push([o.zone.x, o.zone.y, o.zone.r]);
  const pool = SCATTER[d.biome].flatMap(([id, n]) => Array<string>(n).fill(id));
  const wild = d.biome !== 'urban' && d.biome !== 'base', tries = Math.round(w * h * d.scatter * (wild ? 1.8 : 1));
  for (let i = 0; i < tries; i++) {
    const edge = rng.chance(0.35);
    const x = edge && rng.chance(0.5) ? rng.pick([0, 1, w - 2, w - 1]) : rng.int(0, w - 1), y = edge ? rng.pick([0, 1, h - 2, h - 1]) : rng.int(0, h - 1);
    const t = m.terrain[y * w + x]!;
    if ((t !== T.GROUND && t !== T.ALT) || m.pit[y * w + x] || keep.some(([kx, ky, r]) => Math.hypot(kx - x, ky - y) < r)) continue;
    // Nature grows in groves and along the water, with clearings in between.
    const lush = wild && d.biome !== 'desert' && (wetAt(x + 2, y) || wetAt(x - 2, y) || wetAt(x, y + 2) || wetAt(x, y - 2));
    if (wild && rng.next() > smooth(x / 4.5 + d.seed, y / 4.5) * 2 - 0.45 + (lush ? 0.35 : 0)) continue;
    place(rng.pick(pool), x, y, '', true);
  }
  // Guarantee that every point of interest can be reached: remove scatter in the way.
  const soft: Pass = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const pi = m.at[y * w + x]!;
    return (pi >= 0 && m.props[pi]!.scatter) || footPass(m, x, y);
  };
  for (const [x, y] of keyPoints(d)) {
    for (const [px, py] of findTiles(w, h, soft, d.start[0], d.start[1], x, y) ?? []) {
      const pi = m.at[py * w + px]!;
      if (pi >= 0 && m.props[pi]!.scatter && m.props[pi]!.def.blocks) { m.props[pi]!.alive = false; m.at[py * w + px] = -1; }
    }
  }
  // Compact: carved props never existed.
  const kept = m.props.filter((x) => x.alive);
  m.at.fill(-1);
  kept.forEach((x, i) => { x.id = i; for (let y = x.ty; y < x.ty + x.def.h; y++) for (let a = x.tx; a < x.tx + x.def.w; a++) m.at[y * w + a] = i; });
  m.props = kept;
  return m;
}

export function keyPoints(d: MissionDef): [number, number][] {
  const out: [number, number][] = d.enemies.filter((e) => e.type !== 'boat').flatMap((e): [number, number][] => [[e.x, e.y], ...(e.patrol ?? [])]);
  for (const p of d.pickups) out.push([p.x, p.y]);
  for (const o of [d.objective, d.optional]) if (o?.zone) out.push([Math.floor(o.zone.x), Math.floor(o.zone.y)]);
  for (const p of d.props) if (p.tag) out.push([p.x, p.y]);
  return out;
}
