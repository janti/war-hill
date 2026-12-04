import type { Biome } from '../data/missionTypes.ts';
import { holeDistance, T, type GameMap } from '../sim/map.ts';
import { TILE } from '../sim/nav.ts';
import { hash, smooth } from '../sim/noise.ts';
import { grade } from './grade.ts';

/** Colours per terrain id: base plus darker and lighter grain. */
type Tri = [number, number, number];
const PAL: Record<Biome, Partial<Record<number, Tri>>> = {
  jungle: { 0: [0x5a9a48, 0x4c8a40, 0x6cac54], 1: [0x4a8a44, 0x3e7a3c, 0x5a9a4c], 2: [0xb08c5c, 0x9c7a50, 0xc09c6c], 3: [0x3a82b8, 0x3276ac, 0x4a94c8], 4: [0x66aeb4, 0x5aa2aa, 0x8cc8c8] },
  desert: { 0: [0xe0c07c, 0xd2b06c, 0xeccf90], 1: [0xd0aa66, 0xc29c5a, 0xdcb874], 2: [0xb89464, 0xa88456, 0xc8a474], 3: [0x3c90b4, 0x3484a8, 0x50a2c4], 4: [0x7cc4bc, 0x70b8b2, 0xa4dcd0] },
  snow: { 0: [0xe4ecf4, 0xd4e0ec, 0xf4f8fc], 1: [0xd0dcea, 0xc0d0e2, 0xe0eaf4], 2: [0xb0a898, 0xa09888, 0xc8c0b4], 3: [0x3c6c9c, 0x34628e, 0x4c80b0], 4: [0x88b4cc, 0x7ca8c2, 0xb0d0e0] },
  country: { 0: [0x86b450, 0x78a646, 0x98c460], 1: [0x74a448, 0x66963e, 0x84b254], 2: [0xbc9c68, 0xa88a5a, 0xccae7a], 3: [0x4490c0, 0x3a84b4, 0x58a2d0], 4: [0x6cb4c4, 0x60a8ba, 0x94d0d8] },
  urban: { 0: [0x98a088, 0x8a927c, 0xa8b098], 1: [0x80946c, 0x74885f, 0x90a47a], 2: [0x62646c, 0x585a62, 0x6e7078], 3: [0x3c7098, 0x34668e, 0x4c82a8], 4: [0x6ca0b0, 0x6094a6, 0x90bcc8] },
  base: { 0: [0xa8a074, 0x9a9268, 0xb6ae84], 1: [0x949868, 0x868a5c, 0xa2a676], 2: [0x74746c, 0x68685f, 0x82827a], 3: [0x3c7898, 0x346c8c, 0x4c8aaa], 4: [0x6ca4b0, 0x6098a6, 0x90c0c8] },
};
const COMMON: Record<number, Tri> = { [T.FLOOR]: [0xa8a8a4, 0x9c9c98, 0xb4b4b0], [T.FIELD]: [0xd4b850, 0xb89a3c, 0xe6cc68], [T.ICE]: [0xa8d4e8, 0x98c6dc, 0xd0ecf6] };
/** Mud, sand or trodden snow along the water. */
const BANK: Record<Biome, Tri> = { jungle: [0x8c7c4c, 0x7c6c44, 0x9c8c58], desert: [0xd0b488, 0xc0a478, 0xe0c498], snow: [0xb8c4cc, 0xa8b4c0, 0xccd6dc], country: [0xa08c58, 0x907c4c, 0xb09c68], urban: [0x9c9888, 0x8c8878, 0xaca898], base: [0x9c8c64, 0x8c7c58, 0xac9c74] };
export const terrainColor = (b: Biome, t: number): number => grade((PAL[b][t] ?? COMMON[t] ?? PAL[b][0]!)[0]);

const shade = (c: number, k: number): number => {
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

/**
 * Bakes the ground once per mission. Every pixel blends the 3 x 3 surrounding tiles with spline weights, so shores and paths
 * curve instead of following the grid; the winning terrain stays within half a tile of the real one.
 */
export function bakeTerrain(m: GameMap): HTMLCanvasElement {
  const W = m.w * TILE, H = m.h * TILE, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!, img = g.createImageData(W, H), d = new Uint32Array(img.data.buffer), id = new Uint8Array(W * H);
  /** Share of water, and share of the winning terrain, 0..255. */
  const wetness = new Uint8Array(W * H), core = new Uint8Array(W * H).fill(255);
  const tile = (x: number, y: number): number => m.terrain[Math.max(0, Math.min(m.h - 1, y)) * m.w + Math.max(0, Math.min(m.w - 1, x))]!;
  const paved = m.biome === 'urban' || m.biome === 'base', hard = (t: number): boolean => t === T.FLOOR || (paved && t === T.ROAD), wet = (t: number): boolean => t === T.WATER || t === T.SHALLOW;
  const spline = Array.from({ length: TILE }, (_, i) => { const u = (i + 0.5) / TILE, a = 0.5 * (1 - u) ** 2, c = 0.5 * u * u; return [a, 1 - a - c, c] as const; });
  const near = new Uint8Array(9), w = new Float32Array(8);
  for (let ty = 0; ty < m.h; ty++) for (let tx = 0; tx < m.w; tx++) {
    let same = true;
    for (let k = 0; k < 9; k++) { near[k] = tile(tx - 1 + (k % 3), ty - 1 + Math.floor(k / 3)); if (near[k] !== near[0]) same = false; }
    const raw = near[4]!, crisp = near.some(hard);
    for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
      const x = tx * TILE + px, y = ty * TILE + py, o = y * W + x;
      // Holes are drawn exactly where they are: a one-tile firing step would vanish in the blend.
      if (same || raw === T.FLOOR) { id[o] = raw; wetness[o] = wet(raw) ? 255 : 0; continue; }
      w.fill(0);
      const sx = spline[px]!, sy = spline[py]!;
      for (let k = 0; k < 9; k++) w[near[k]!]! += sx[(k % 3) as 0 | 1 | 2] * sy[Math.floor(k / 3) as 0 | 1 | 2];
      wetness[o] = Math.round((w[T.WATER]! + w[T.SHALLOW]!) * 255);
      let best = raw, top = -1;
      for (let t = 0; t < 8; t++) {
        if (!w[t] || t === T.FLOOR) continue;
        const v = w[t]! + (crisp ? 0 : (smooth(x / 13 + t * 37, y / 13) - 0.5) * 0.22 + (smooth(x / 4 + t * 91, y / 4) - 0.5) * 0.1);
        if (v > top) { top = v; best = t; }
      }
      id[o] = best; core[o] = Math.round(w[best]! * 255);
    }
  }
  const done = new Map<number, number>(), rgb = (raw: number): number => { let v = done.get(raw); if (v === undefined) { const c = grade(raw); v = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16); done.set(raw, v); } return v; };
  const flat = (t: number): boolean => wet(t) || t === T.FLOOR || t === T.ICE || (paved && t === T.ROAD), strong = m.biome === 'desert' || m.biome === 'snow' ? 1 : 0.7;
  // Low hills: slope of a large noise field, lit from the north-west, in a few retro steps. One sample per 4 px is plenty.
  const rw = Math.ceil(W / 4) + 1, relief = new Float32Array(rw * (Math.ceil(H / 4) + 1));
  const height = (x: number, y: number): number => smooth(x / 95, y / 80) + smooth(x / 38 + 9, y / 32) * 0.3;
  for (let y = 0; y * 4 < H; y++) for (let x = 0; x < rw; x++) relief[y * rw + x] = height(x * 4 + 7, y * 4 + 7) - height(x * 4 - 7, y * 4 - 7);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, t = id[o]!, n = hash(x >> 1, y >> 1), wt = wetness[o]!, cr = core[o]!;
    let p = PAL[m.biome][t] ?? COMMON[t] ?? PAL[m.biome][0]!, k = n < 0.1 ? 1 : n > 0.92 ? 2 : 0;
    const bank = !wet(t) && !hard(t) && t !== T.ICE && wt > 58 + (n - 0.5) * 26;
    if (bank) p = BANK[m.biome];
    // Spoil heaped along the rim of holes.
    else if (t === T.WATER) k = (y + Math.floor(smooth(x / 14, y / 14) * 18)) % 11 === 0 && smooth(x / 9, y / 5) > 0.5 ? 2 : smooth(x / 40, y / 30) > 0.55 ? 1 : 0;
    else if (t === T.SHALLOW) k = (y + Math.floor(smooth(x / 10, y / 10) * 14)) % 9 === 0 && smooth(x / 8, y / 5) > 0.55 ? 2 : n < 0.06 ? 1 : 0;
    else if (t === T.FIELD) k = (y + Math.floor(smooth(x / 30, y / 30) * 4)) % 8 < 2 ? 1 : n > 0.6 ? 2 : 0;
    else if (t === T.FLOOR) k = x % 64 === 0 || y % 64 === 0 || (Math.abs(smooth(x / 22, y / 22) - 0.5) < 0.006 && smooth(x / 60, y / 60) > 0.55) ? 1 : n < 0.03 ? 1 : 0;
    else if (t === T.ICE) k = Math.abs(smooth(x / 34, y / 34) - 0.5) < 0.008 ? 2 : smooth(x / 24, y / 12) > 0.66 ? 2 : 0;
    else if (t === T.ROAD && !paved) k = cr > 178 && cr < 214 ? (n < 0.75 ? 1 : 0) : cr >= 236 ? (n > 0.55 ? 2 : 0) : n < 0.18 ? 1 : 0; // worn ruts, pale crown
    else if (t === T.ROAD) k = Math.abs(smooth(x / 18, y / 18) - 0.5) < 0.007 ? 1 : n < 0.06 ? 1 : n > 0.95 ? 2 : 0;
    else { const v = smooth(x / 26, y / 20); if (v > 0.66 && n > 0.45) k = 2; else if (v < 0.3 && n > 0.5) k = 1; }
    // Grass creeps over the edge of dirt roads.
    if (t === T.ROAD && !paved && !bank && cr < 140 && n > 0.6) { p = PAL[m.biome][0]!; k = 1; }
    let c = p[k as 0 | 1 | 2];
    if (wet(t)) {
      const up = y >= 4 ? id[o - 4 * W]! : t, shore = (x > 1 && !wet(id[o - 2]!)) || (x < W - 2 && !wet(id[o + 2]!)) || (y < H - 2 && !wet(id[o + 2 * W]!));
      if (!wet(up)) c = t === T.WATER ? 0x285474 : 0x487480; // shadow of the bank
      else if (shore) c = hash(x >> 2, y >> 2) < 0.75 ? 0xc0dce0 : c;
      else if (t === T.WATER && cr < 190 && n > cr / 210) c = p[2]; // dithered drop from shallow to deep
      else if (t === T.SHALLOW && cr < 150 && wt > 235 && n > 0.72) c = PAL[m.biome][T.WATER]![2];
    } else {
      const up = y >= 2 ? id[o - 2 * W]! : t;
      if (t !== up && !wet(up) && !bank && (t === T.ROAD || t === T.FLOOR || t === T.FIELD)) c = shade(p[1], 0.9);
      if (!flat(t)) { const s = Math.round(relief[(y >> 2) * rw + (x >> 2)]! * 9 * strong + (n - 0.5) * 0.5); if (s) c = shade(c, 1 + Math.max(-2, Math.min(2, s)) * 0.045); }
    }
    d[o] = rgb(c);
  }
  // Holes, drawn from their real shapes: spoil around the rim, the north wall in shadow, a lit lip, duckboards in trenches.
  for (const h of m.holes) {
    const pad = h.step + 4, x0 = Math.max(0, Math.floor(Math.min(h.ax, h.bx) - pad)), x1 = Math.min(W - 1, Math.ceil(Math.max(h.ax, h.bx) + pad)), y0 = Math.max(0, Math.floor(Math.min(h.ay, h.by) - pad)), y1 = Math.min(H - 1, Math.ceil(Math.max(h.ay, h.by) + pad));
    const len = Math.hypot(h.bx - h.ax, h.by - h.ay) || 1, ux = (h.bx - h.ax) / len, uy = (h.by - h.ay) / len;
    const depth = (x: number, y: number): number => { const d = holeDistance(h, x + 0.5, y + 0.5) + (smooth(x / 3, y / 3) - 0.5) * 2.4; return h.deep && d < h.deep ? 2 : d < h.step ? 1 : d < h.step + 3 ? 0.5 : 0; };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = depth(x, y), n = hash(x >> 1, y >> 1);
      if (!k) continue;
      let c: number;
      if (k === 0.5) c = n > 0.6 ? 0xb0966a : 0x9c845c; // spoil
      else {
        const above = depth(x, y - 3), below = depth(x, y + 2), dark = k === 2;
        c = dark ? 0x3c2e24 : n > 0.85 ? 0x8c7250 : 0x7c6446;
        if (above < k) c = dark ? 0x1c1614 : 0x342a22; // the far wall
        else if (below < k) c = dark ? 0x5c4836 : 0xb49870; // the near lip
        else if (dark && h.line) { const t = (x - h.ax) * ux + (y - h.ay) * uy; c = Math.floor(t) % 5 === 0 ? 0x241c18 : Math.floor(t / 5) % 2 ? 0x6c5034 : 0x5c4430; }
      }
      d[y * W + x] = rgb(c);
    }
  }
  g.putImageData(img, 0, 0);
  if (paved) {
    g.fillStyle = '#a8a080';
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const road = (a: number, b: number): boolean => tile(a, b) === T.ROAD;
      if (road(x, y) && x % 2 && road(x, y - 1) && road(x, y + 1) && !road(x, y + 2) && !road(x, y - 2)) g.fillRect(x * TILE + 4, y * TILE + 15, 18, 2);
    }
  }
  return cv;
}

/** Small decorations without collision: [atlas frame, x, y, alpha]. */
export function groundDetails(m: GameMap): [string, number, number, number][] {
  const out: [string, number, number, number][] = [], at = (x: number, y: number): number => (x < 0 || y < 0 || x >= m.w || y >= m.h ? -1 : m.terrain[y * m.w + x]!);
  const green = m.biome === 'jungle' || m.biome === 'country' || m.biome === 'urban', reeds = m.biome !== 'urban' && m.biome !== 'snow';
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = at(x, y), meadow = smooth(x / 4 + 70, y / 4);
    if (m.at[y * m.w + x]! >= 0 || m.pit[y * m.w + x]) continue;
    for (let i = 0; i < 3; i++) {
      const r = hash(x * 7 + i * 131, y * 13 + 5), px = x * TILE + 4 + hash(x + i * 17, y + 900) * 24, py = y * TILE + 4 + hash(x + 700, y + i * 23) * 24;
      if (t === T.GROUND || t === T.ALT) {
        if (green && r < meadow * 0.75) out.push([r * 10 % 1 < 0.14 && meadow > 0.55 ? `flower${Math.floor(hash(x, y) * 4)}` : `tuft${i % 2}`, px, py, 0.9]);
        else if (r > 0.93) out.push(['pebbles', px, py, 0.8]);
        else if (m.biome === 'base' && r < meadow * 0.3) out.push([`tuft${i % 2}`, px, py, 0.7]);
      } else if (t === T.ROAD && !green && m.biome !== 'base' && r > 0.9) out.push(['pebbles', px, py, 0.7]);
      else if (t === T.SHALLOW && reeds) {
        const shore = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const q = at(x + a!, y + b!); return q === T.GROUND || q === T.ALT; });
        if (shore && r < meadow * 0.6) out.push(['reed', px, py, 1]); else if (green && r > 0.95) out.push(['lily', px, py, 1]);
      }
    }
  }
  return out;
}
