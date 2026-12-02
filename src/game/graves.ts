import { rankOf, type Soldier } from './campaign.ts';
import { Rng } from './sim/rng.ts';

/** Menu design space is 480 x 270. Terraces from the top: back edge, retaining wall, horizontal extent and stairs. */
export interface Terrace { top: number; wall: number; x0: number; x1: number; stairs: number }
export const TERRACES: readonly Terrace[] = [
  { top: 88, wall: 120, x0: 196, x1: 408, stairs: 300 },
  { top: 120, wall: 147, x0: 158, x1: 442, stairs: 248 },
  { top: 147, wall: 174, x0: 124, x1: 468, stairs: 352 },
  { top: 174, wall: 202, x0: 96, x1: 480, stairs: 284 },
];

/** Missions survived needed for each cross: plain wood, carved wood, stone, ringed stone, marble, gold. */
export const CROSS_TIERS = [0, 1, 3, 6, 10, 14] as const;
export const CROSS_NAMES = ['Plain wooden cross', 'Carved wooden cross', 'Stone cross', 'Ringed stone cross', 'Marble cross with gilding', 'Golden cross with wreath'] as const;
export const crossTier = (survived: number): number => CROSS_TIERS.filter((n) => survived >= n).length - 1;
/** Veterans get a candle. */
export const hasCandle = (s: Soldier): boolean => crossTier(s.survived) >= 2;
/** Atlas frame: the cross shows missions survived, the slab shows the rank. */
export const graveFrame = (s: Soldier): string => `grave_${crossTier(s.survived)}_${rankOf(s)}`;

export interface Slot { x: number; y: number }
let cache: Slot[] | null = null;

/** Deterministic plots: the front row of every terrace fills first, so insignia stay uncovered as long as possible. */
export function graveSlots(): Slot[] {
  if (cache) return cache;
  const r = new Rng(1916), out: (Slot & { k: number })[] = [];
  TERRACES.forEach((t, n) => {
    for (const back of [0, 1]) for (let x = t.x0 + 10 + back * 6.6; x < Math.min(t.x1 - 8, 472); x += 13.2) {
      if (Math.abs(x - t.stairs) < 11 || (n === 3 && x < 188)) continue; // stairs, departure board
      out.push({ x: x + r.range(-0.4, 0.4), y: t.wall - 2 - back * 12.6, k: Math.hypot((x - 300) * 0.5, n * 22) + r.range(0, 26) + back * 400 });
    }
  });
  cache = out.sort((a, b) => a.k - b.k).map(({ x, y }) => ({ x, y }));
  return cache;
}
