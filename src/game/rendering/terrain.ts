import type { Biome } from '../data/missionTypes.ts';
import { T, type GameMap } from '../sim/map.ts';
import { grade } from './grade.ts';
import { TILE } from '../sim/nav.ts';

/** Colours per terrain id: base plus darker and lighter grain. */
type Tri = [number, number, number];
const PAL: Record<Biome, Partial<Record<number, Tri>>> = {
  jungle: { 0: [0x5a9a48, 0x4c8a40, 0x6cac54], 1: [0x4a8a44, 0x3e7a3c, 0x5a9a4c], 2: [0xc09860, 0xac8450, 0xd0aa70], 3: [0x3a82b8, 0x3276ac, 0x4a94c8], 4: [0x66aeb4, 0x5aa2aa, 0x8cc8c8] },
  desert: { 0: [0xe0c07c, 0xd2b06c, 0xeccf90], 1: [0xd0aa66, 0xc29c5a, 0xdcb874], 2: [0xb89464, 0xa88456, 0xc8a474], 3: [0x3c90b4, 0x3484a8, 0x50a2c4], 4: [0x7cc4bc, 0x70b8b2, 0xa4dcd0] },
  snow: { 0: [0xe4ecf4, 0xd4e0ec, 0xf4f8fc], 1: [0xd0dcea, 0xc0d0e2, 0xe0eaf4], 2: [0xb0a898, 0xa09888, 0xc8c0b4], 3: [0x3c6c9c, 0x34628e, 0x4c80b0], 4: [0x88b4cc, 0x7ca8c2, 0xb0d0e0] },
  country: { 0: [0x86b450, 0x78a646, 0x98c460], 1: [0x74a448, 0x66963e, 0x84b254], 2: [0xc8a46c, 0xb8945c, 0xd8b67e], 3: [0x4490c0, 0x3a84b4, 0x58a2d0], 4: [0x6cb4c4, 0x60a8ba, 0x94d0d8] },
  urban: { 0: [0x98a088, 0x8a927c, 0xa8b098], 1: [0x80946c, 0x74885f, 0x90a47a], 2: [0x62646c, 0x585a62, 0x6e7078], 3: [0x3c7098, 0x34668e, 0x4c82a8], 4: [0x6ca0b0, 0x6094a6, 0x90bcc8] },
  base: { 0: [0xa8a074, 0x9a9268, 0xb6ae84], 1: [0x949868, 0x868a5c, 0xa2a676], 2: [0x74746c, 0x68685f, 0x82827a], 3: [0x3c7898, 0x346c8c, 0x4c8aaa], 4: [0x6ca4b0, 0x6098a6, 0x90c0c8] },
};
const COMMON: Record<number, Tri> = { [T.FLOOR]: [0xa8a8a4, 0x9c9c98, 0xb4b4b0], [T.FIELD]: [0xd4b850, 0xb89a3c, 0xe6cc68], [T.ICE]: [0xa8d4e8, 0x98c6dc, 0xd0ecf6] };
export const terrainColor = (b: Biome, t: number): number => grade((PAL[b][t] ?? COMMON[t] ?? PAL[b][0]!)[0]);

const hash = (x: number, y: number): number => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (x: number, y: number): number => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
};

/** Bakes the ground once per mission. Borders are warped with noise so no tile grid shows. */
export function bakeTerrain(m: GameMap): HTMLCanvasElement {
  const W = m.w * TILE, H = m.h * TILE, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!, img = g.createImageData(W, H), d = new Uint32Array(img.data.buffer), id = new Uint8Array(W * H);
  const at = (x: number, y: number): number => m.terrain[Math.max(0, Math.min(m.h - 1, Math.floor(y / TILE))) * m.w + Math.max(0, Math.min(m.w - 1, Math.floor(x / TILE)))]!;
  const paved = m.biome === 'urban' || m.biome === 'base';
  const wx = new Float32Array(Math.ceil(W / 4 + 1) * Math.ceil(H / 4 + 1)), wy = new Float32Array(wx.length), ww = Math.ceil(W / 4 + 1);
  for (let y = 0; y * 4 <= H; y++) for (let x = 0; x < ww; x++) { wx[y * ww + x] = (smooth(x / 9, y / 9) - 0.5) * 34; wy[y * ww + x] = (smooth(x / 9 + 90, y / 9 + 50) - 0.5) * 34; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y >> 2) * ww + (x >> 2), raw = at(x, y);
    // Concrete and paved streets keep straight edges.
    const hard = (t: number): boolean => t === T.FLOOR || (paved && t === T.ROAD);
    id[y * W + x] = hard(raw) ? raw : ((t) => (hard(t) ? raw : t))(at(x + wx[i]!, y + wy[i]!));
  }
  const done = new Map<number, number>(), rgb = (raw: number): number => { let v = done.get(raw); if (v === undefined) { const c = grade(raw); v = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16); done.set(raw, v); } return v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, t = id[o]!, p = PAL[m.biome][t] ?? COMMON[t] ?? PAL[m.biome][0]!, n = hash(x >> 1, y >> 1);
    let k = n < 0.1 ? 1 : n > 0.92 ? 2 : 0;
    if (t === T.WATER) k = (y + Math.floor(smooth(x / 14, y / 14) * 18)) % 11 === 0 && smooth(x / 9, y / 5) > 0.45 ? 2 : smooth(x / 40, y / 30) > 0.55 ? 1 : 0;
    else if (t === T.SHALLOW) k = (y + Math.floor(smooth(x / 10, y / 10) * 14)) % 9 === 0 && smooth(x / 8, y / 5) > 0.5 ? 2 : n < 0.06 ? 1 : 0;
    else if (t === T.FIELD) k = y % 8 < 2 ? 1 : n > 0.6 ? 2 : 0;
    else if (t === T.FLOOR) k = x % 64 === 0 || y % 64 === 0 ? 1 : n < 0.03 ? 1 : 0;
    else if (t === T.ICE) k = Math.abs(smooth(x / 34, y / 34) - 0.5) < 0.008 ? 2 : smooth(x / 24, y / 12) > 0.66 ? 2 : 0;
    else if (t === T.GROUND || t === T.ALT) { const v = smooth(x / 26, y / 20); if (v > 0.66 && n > 0.45) k = 2; else if (v < 0.3 && n > 0.5) k = 1; }
    let c = p[k as 0 | 1 | 2];
    // Edges: dark bank above water, foam below.
    const up = y >= 3 ? id[o - 3 * W]! : t, left = x >= 2 ? id[o - 2]! : t;
    const wet = (v: number): boolean => v === T.WATER || v === T.SHALLOW;
    if (wet(t) && !wet(up)) c = t === T.WATER ? 0x2c5c80 : 0x4c7c88; else if (wet(t) && (!wet(left) || (x < W - 2 && !wet(id[o + 2]!)) || (y < H - 2 && !wet(id[o + 2 * W]!)))) c = 0xb8dce4;
    else if (t !== up && !wet(up) && !wet(t) && (t === T.ROAD || up === T.ROAD || t === T.FLOOR || t === T.FIELD)) c = p[1];
    d[o] = rgb(c);
  }
  g.putImageData(img, 0, 0);
  if (m.biome === 'urban' || m.biome === 'base') {
    g.fillStyle = '#a8a080';
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const road = (a: number, b: number): boolean => m.terrain[b * m.w + a] === T.ROAD;
      if (road(x, y) && x % 2 && road(x, y - 1) && road(x, y + 1) && !road(x, y + 2) && !road(x, y - 2)) g.fillRect(x * TILE + 4, y * TILE + 15, 18, 2);
    }
  }
  return cv;
}
