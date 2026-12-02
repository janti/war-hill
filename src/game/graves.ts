import { Rng } from './sim/rng.ts';

/** Hill scene design space is 480 x 270. */
export const hillTop = (x: number): number => 80 + ((x - 290) / 28) ** 2;
export interface Slot { x: number; y: number }
let cache: Slot[] | null = null;

/** Deterministic, non-overlapping plots filling outward from the crown of the hill. */
export function graveSlots(): Slot[] {
  if (cache) return cache;
  const r = new Rng(1916), out: (Slot & { k: number })[] = [];
  for (let row = 0; row < 11; row++) for (let i = 0; i < 25; i++) {
    const x = 140 + i * 13.4 + (row % 2) * 6 + r.range(-1, 1), y = 99 + row * 10.2 + r.range(-0.8, 0.8);
    if (x > 470 || y < hillTop(x) + 14) continue;
    if (Math.abs(x - 392) < 13 && y < 143 && y > 116) continue; // the big tree
    out.push({ x, y, k: Math.hypot((x - 290) * 0.55, y - 112) + r.range(0, 34) });
  }
  cache = out.sort((a, b) => a.k - b.k).map(({ x, y }) => ({ x, y }));
  return cache;
}
