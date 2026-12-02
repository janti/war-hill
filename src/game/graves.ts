import { rankOf, type Soldier } from './campaign.ts';
import { Rng } from './sim/rng.ts';

/** Hill scene design space is 480 x 270. */
export const hillTop = (x: number): number => 80 + ((x - 290) / 28) ** 2;

/** Missions survived needed for each cross: plain wood, carved wood, stone, ringed stone, marble, gold. */
export const CROSS_TIERS = [0, 1, 3, 6, 10, 14] as const;
export const CROSS_NAMES = ['Plain wooden cross', 'Carved wooden cross', 'Stone cross', 'Ringed stone cross', 'Marble cross with gilding', 'Golden cross with wreath'] as const;
export const crossTier = (survived: number): number => CROSS_TIERS.filter((n) => survived >= n).length - 1;
/** Atlas frame: the cross shows missions survived, the slab shows the rank. */
export const graveFrame = (s: Soldier): string => `grave_${crossTier(s.survived)}_${rankOf(s)}`;

export interface Slot { x: number; y: number }
let cache: Slot[] | null = null;

/** Deterministic plots filling outward from the crown. Rows are far enough apart to keep the insignia readable. */
export function graveSlots(): Slot[] {
  if (cache) return cache;
  const r = new Rng(1916), out: (Slot & { k: number })[] = [];
  for (let row = 0; row < 9; row++) for (let i = 0; i < 25; i++) {
    const x = 112 + i * 14.4 + (row % 2) * 7.2 + r.range(-0.6, 0.6), y = 105 + row * 13.6 + r.range(-0.6, 0.6);
    if (x > 472 || y < hillTop(x) + 20) continue;
    if ((x < 124 && y < 154) || (x > 428 && y < 146) || (x < 184 && y > 186)) continue; // trees and the sign
    out.push({ x, y, k: Math.hypot((x - 290) * 0.55, y - 112) + r.range(0, 26) + (row % 2) * 400 }); // every other row first: insignia stay uncovered longer
  }
  cache = out.sort((a, b) => a.k - b.k).map(({ x, y }) => ({ x, y }));
  return cache;
}
