import { TERRACES } from '../graves.ts';
import { smooth } from '../sim/noise.ts';
import { Rng } from '../sim/rng.ts';
import { grade } from './grade.ts';

/** Painted once per mood at 480 x 270 and shown enlarged: pixel art, but with fine ordered dithering and proper light. */
const VW = 480, VH = 270;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const num = (c: string): number => Number.parseInt(c.slice(1), 16);
const lerp = (a: number, b: number, k: number): number => { const f = (s: number): number => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k); return (f(16) << 16) | (f(8) << 8) | f(0); };

class Canvas {
  el = document.createElement('canvas'); d = new Uint32Array(VW * VH);
  constructor() { this.el.width = VW; this.el.height = VH; }
  set(x: number, y: number, c: number): void { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < VW && y < VH) this.d[y * VW + x] = c; }
  get(x: number, y: number): number { return x < 0 || y < 0 || x >= VW || y >= VH ? 0 : this.d[y * VW + x]!; }
  rect(x: number, y: number, w: number, h: number, c: number): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  /** Blend with what is there. */
  mix(x: number, y: number, c: number, k: number): void { if (x >= 0 && y >= 0 && x < VW && y < VH) this.set(x, y, lerp(this.get(Math.round(x), Math.round(y)), c, k)); }
  /** Ramp position 0..1 to a colour, dithered between a limited number of steps. */
  ramp(colors: number[], v: number, x: number, y: number, steps = 4): number {
    const n = (colors.length - 1) * steps, q = Math.max(0, Math.min(1, v)) * n, i = Math.floor(q + (BAYER[(x & 3) + (y & 3) * 4]! + 0.5) / 16 - 0.0001), t = Math.min(n, i) / steps, k = Math.min(colors.length - 2, Math.floor(t));
    return lerp(colors[k]!, colors[k + 1]!, t - k);
  }
  sky(colors: string[], bottom: number): void { const c = colors.map(num); for (let y = 0; y < bottom; y++) for (let x = 0; x < VW; x++) this.set(x, y, this.ramp(c, y / bottom + (smooth(x / 70, y / 14) - 0.5) * 0.07, x, y)); }
  /** A row of hills: lit crest, haze towards the foot. `trees` adds a jagged forest edge. */
  ridge(base: number, amp: number, freq: number, seed: number, c: number, haze: number, trees = 0): void {
    for (let x = 0; x < VW; x++) {
      const spike = trees ? Math.max(0, (1 - Math.abs(((x * 0.9 + seed * 7) % 7) - 3.5) / 3.5)) * trees * (0.5 + smooth(x / 5, seed)) : 0, top = base - (smooth(x / freq, seed) - 0.5) * amp * 2 - (smooth(x / (freq / 4), seed + 5) - 0.5) * amp * 0.5 - spike;
      for (let y = Math.floor(top); y < 220; y++) this.set(x, y, this.ramp([lerp(c, 0xffffff, 0.12), c, haze], (y - top) / 60, x, y, 3));
    }
  }
  finish(graded: boolean): HTMLCanvasElement {
    const g = this.el.getContext('2d')!, im = g.createImageData(VW, VH), o = new Uint32Array(im.data.buffer);
    for (let i = 0; i < o.length; i++) { const c = graded ? grade(this.d[i]!) : this.d[i]!; o[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16); }
    g.putImageData(im, 0, 0);
    return this.el;
  }
}

export interface StationLook { sky: string[]; weather: '' | 'rain' | 'snow'; night?: boolean }

export function paintStation(m: StationLook): HTMLCanvasElement {
  const c = new Canvas(), r = new Rng(12), snow = m.weather === 'snow', rain = m.weather === 'rain', haze = num(m.sky.at(-1)!);
  c.sky(m.sky, 138);
  for (let y = 138; y < 200; y++) for (let x = 0; x < VW; x++) c.set(x, y, haze);
  if (m.night) for (let i = 0; i < 140; i++) { const x = r.int(0, VW), y = r.int(0, 120); c.mix(x, y, 0xe8f0ff, r.range(0.25, 1)); if (r.chance(0.07)) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) c.mix(x + a, y + b, 0xe8f0ff, 0.4); }
  // Banks of cloud, lit from below by the horizon or silvered by the moon.
  const rim = m.night ? 0x9cacd4 : lerp(haze, 0xffffff, 0.25), body = num(m.sky[0]!), thick = rain || snow ? 0.43 : m.night ? 0.6 : 0.55;
  const cloud = (x: number, y: number): number => smooth(x / 52 + 9, y / 12) * 0.62 + smooth(x / 18 + 60, y / 5.5) * 0.38;
  for (let y = 4; y < 128; y++) for (let x = 0; x < VW; x++) {
    const v = cloud(x, y) - thick - y / 700;
    if (v <= 0) continue;
    const lit = m.night ? cloud(x, y - 3) < cloud(x, y) - 0.025 : cloud(x, y + 3) < cloud(x, y) - 0.025, k = Math.min(0.75, v * (lit ? 6 : 5)), q = BAYER[(x & 3) + (y & 3) * 4]! / 16;
    c.mix(x, y, lit ? rim : lerp(body, 0x181c30, 0.22), Math.round(k * 5 + q - 0.5) / 5);
  }
  // Air between the ridges: the farther, the more sky in the colour.
  const far = snow ? 0x9cb0c4 : 0x5c7890, mid = snow ? 0xb4c6d6 : 0x54786c, near = snow ? 0xc4d4e2 : 0x486c50;
  c.ridge(122, 26, 62, 3, lerp(far, haze, 0.5), lerp(far, haze, 0.8));
  c.ridge(140, 16, 44, 8, lerp(mid, haze, 0.32), lerp(mid, haze, 0.62), 3);
  c.ridge(160, 12, 52, 13, lerp(near, haze, 0.15), lerp(near, haze, 0.45), 6);
  // A village with lit windows far behind the hill.
  for (let i = 0; i < 7; i++) { const x = 8 + i * 9 + r.int(-2, 2), y = 150 - r.int(0, 3); c.rect(x, y, 6, 7, lerp(0x484c5c, haze, 0.3)); c.rect(x - 1, y - 2, 8, 2, lerp(0x3c3440, haze, 0.25)); if (r.chance(0.7)) c.rect(x + 2, y + 3, 2, 2, 0xffd080); }

  const grass = snow ? [0xffffff, 0xe8f0f8, 0xd0deec, 0xb0c4da] : [0xb8d870, 0x8cbc54, 0x6ca044, 0x4c7c3c];
  for (const [n, t] of TERRACES.entries()) {
    for (let x = t.x0; x < t.x1; x++) for (let y = t.top; y < t.wall; y++) {
      const e = Math.min(x - t.x0, t.x1 === VW ? 99 : t.x1 - 1 - x), d = y - t.top;
      if (e < 14 && d < 14 - Math.sqrt(196 - (14 - e) ** 2)) continue;
      // Bright crest, then falling light; the wall above throws a shadow on the first rows; the left side catches the sun.
      const shade = n && x > TERRACES[n - 1]!.x0 + 4 && x < TERRACES[n - 1]!.x1 + 8 && d < 9 ? (9 - d) * 0.07 : 0, v = 0.1 + d / 44 + shade + (smooth(x / 19, y / 8) - 0.5) * 0.46 + (x - 300) / 900 + (e < 10 ? 0.1 : 0);
      c.set(x, y, d < 1 ? grass[0]! : c.ramp(grass, v, x, y, 3));
    }
    // Blades and tussocks.
    if (!snow) for (let i = 0; i < (t.x1 - t.x0) * 1.3; i++) { const x = r.int(t.x0 + 6, t.x1 - 6), y = r.int(t.top + 6, t.wall - 2), k = r.chance(0.5); c.mix(x, y, k ? 0xc4e080 : 0x3c6834, 0.5); c.mix(x, y - 1, k ? 0xc4e080 : 0x3c6834, 0.35); }
    // Dry-stone wall in two courses: lit top edge, dark joints, moss, its own shadow below.
    for (let row = 0; row < 2; row++) for (let x = t.x0 - 3 - row * 3; x < t.x1 + 3;) {
      const w = r.int(5, 10), y = t.wall - 1 + row * 4, b = r.pick([0xa49c8c, 0x908a80, 0xb4ac9c, 0x9c9080]);
      for (let j = 0; j < 4; j++) for (let i = 0; i < w; i++) c.set(x + i, y + j, i === w - 1 || j === 3 ? 0x504c50 : j === 0 ? lerp(b, 0xffffff, 0.25) : j === 2 ? lerp(b, 0x283048, 0.22) : b);
      if (!snow && r.chance(0.3)) for (let k = 0; k < 4; k++) c.mix(x + r.int(0, w), y + r.int(0, 2), 0x5c7c3c, 0.7);
      x += w;
    }
    for (let x = t.x0; x < t.x1; x++) { if (snow) { c.set(x, t.wall - 1, 0xffffff); if (smooth(x / 4, n) > 0.45) c.set(x, t.wall, 0xe8f0f8); } else { const h = Math.floor(smooth(x / 2.5, n * 9) * 4); for (let k = 0; k < h; k++) c.set(x, t.wall - 1 + k, k < h - 1 ? 0x6c9c44 : 0x84b454); } for (let k = 0; k < 3; k++) c.mix(x + 2, t.wall + 7 + k, 0x101830, 0.36 - k * 0.1); }
  }
  // Path and stairs.
  const dirt = snow ? [0xd4d8d8, 0xb4b8bc, 0x9ca0a8] : [0xd4c094, 0xb49c70, 0x8c7850];
  TERRACES.forEach((t, i) => {
    const from = i ? TERRACES[i - 1]!.stairs : 232, y = t.top + 8;
    const lay = (x: number, yy: number, edge: number): void => c.set(x, yy, c.ramp(dirt, 0.2 + edge * 0.5 + (smooth(x / 5, yy / 4) - 0.5) * 0.6, x, yy, 3));
    for (let x = Math.min(from, t.stairs) - 4; x < Math.max(from, t.stairs) + 4; x++) for (let k = 0; k < 5; k++) lay(x, y + k + Math.round(Math.sin(x / 9)), k / 4);
    for (let yy = y; yy < t.wall; yy++) for (let k = -4; k < 4; k++) lay(t.stairs + k, yy, (k + 4) / 8);
    for (let k = 0; k < 5; k++) { const yy = t.wall - 3 + k * 2, w = 12 + k; c.rect(t.stairs - w / 2, yy, w, 1, 0xe4dccc); c.rect(t.stairs - w / 2, yy + 1, w, 1, 0x6c6868); }
  });

  // Ballast, sleepers, shining rails.
  for (let y = 206; y < 220; y++) for (let x = 0; x < VW; x++) c.set(x, y, c.ramp([0x8c8478, 0x645c54, 0x443c3c], smooth(x / 1.6, y / 1.4) * 0.8 + (y < 208 ? 0.4 : 0), x, y, 3));
  for (let x = 0; x < VW; x += 9) { c.rect(x, 208, 5, 9, 0x4c3828); c.rect(x, 208, 5, 1, 0x745840); c.rect(x + 5, 209, 1, 8, 0x302c30); }
  for (const y of [209, 215]) { c.rect(0, y, VW, 1, 0xd4dce4); c.rect(0, y + 1, VW, 1, 0x7c8088); c.rect(0, y + 2, VW, 1, 0x38343c); }
  // Platform: worn flagstones in perspective, bevelled edge, warning line, puddles when it rains.
  for (let y = 219; y < VH; y++) {
    const k = (y - 224) / 46, rowH = [0, 7, 15, 24, 34, 46], row = rowH.filter((v) => y - 224 >= v).length - 1, w = 24 + row * 4;
    for (let x = 0; x < VW; x++) {
      const cell = Math.floor((x + row * 13) / w), tone = smooth(cell * 3.1, row * 2.7) * 0.4, seam = y >= 224 && (y - 224 === rowH[row] || (x + row * 13) % w === 0), light = y >= 224 && (y - 225 === rowH[row] || (x + row * 13) % w === 1);
      let v = c.ramp([0xc4b8a4, 0x9c9488, 0x706c70], 0.15 + tone + k * 0.25 + (smooth(x / 6, y / 4) - 0.5) * 0.25, x, y, 4);
      if (seam) v = 0x58545c; else if (light) v = lerp(v, 0xffffff, 0.16);
      if (y < 221) v = y === 219 ? 0xf0e4cc : 0xb4a894; else if (y < 224) v = (x + (y & 1)) % 13 < 11 ? 0xe0b44c : 0xb08c3c;
      if (rain && y > 226 && smooth(x / 26, y / 7) > 0.64) v = lerp(v, 0x7890a8, 0.55 + (smooth(x / 5, y) > 0.7 ? 0.25 : 0));
      if (snow && y > 225 && smooth(x / 17, y / 6) > 0.5) v = smooth(x / 17, y / 6) > 0.54 ? 0xeaf2fa : 0xc8d6e6;
      c.set(x, y, v);
    }
  }
  return c.finish(true);
}

export function paintTitle(): HTMLCanvasElement {
  const c = new Canvas(), r = new Rng(44);
  c.sky(['#20283c', '#343c54', '#504c64', '#785c68', '#a87464', '#d89860', '#f0b870'], 178);
  // Heavy clouds, lit from below by the burning horizon.
  for (let y = 10; y < 130; y++) for (let x = 0; x < VW; x++) { const v = smooth(x / 46, y / 13) * 0.65 + smooth(x / 17 + 40, y / 6) * 0.35; if (v > 0.55) { const under = smooth(x / 46, (y + 4) / 13) * 0.65 + smooth(x / 17 + 40, (y + 4) / 6) * 0.35 < v - 0.03; c.mix(x, y, under ? 0xe09468 : 0x2c3048, Math.min(0.6, (v - 0.55) * (under ? 3.2 : 4.5))); } }
  c.ridge(156, 12, 60, 21, 0x6c5460, 0x9c7468);
  c.ridge(166, 9, 40, 27, 0x443c4c, 0x5c4c54, 4);
  // Ruined town and stumps as silhouettes with a warm rim.
  for (const [x, w, h] of [[6, 22, 34], [64, 14, 22], [84, 20, 40], [372, 18, 30], [398, 12, 44], [452, 24, 28]] as const) for (let i = 0; i < w; i++) { const top = 172 - h + Math.floor(smooth((x + i) / 3, h) * 12); for (let y = top; y < 176; y++) c.set(x + i, y, i === 0 || y === top ? 0x8c5c50 : 0x2c2834); if (i % 6 === 3) c.rect(x + i, top + 12, 2, 4, 0xd88850); }
  for (const x of [34, 112, 356, 436]) { c.rect(x, 138, 3, 38, 0x2c2430); c.rect(x, 138, 1, 38, 0x8c5c50); c.rect(x - 6, 146, 7, 2, 0x2c2430); c.rect(x + 2, 142, 8, 2, 0x2c2430); }
  // Churned mud: relief, ruts, wet highlights.
  for (let y = 174; y < VH; y++) for (let x = 0; x < VW; x++) {
    const s = 0.35 + (y - 174) / 110, h = (a: number, b: number): number => smooth(a / (26 * s), b / (7 * s)) + smooth(a / (8 * s) + 30, b / (3 * s)) * 0.45, slope = h(x + 2, y + 1) - h(x - 2, y - 1);
    c.set(x, y, c.ramp([0xb48c64, 0x7c5c44, 0x54403c, 0x302830], 0.42 + slope * 1.1 + (smooth(x / 60, y / 20) - 0.5) * 0.3 - (y < 184 ? 0.12 : 0), x, y, 4));
  }
  // Shell holes full of water that mirrors the sky.
  for (const [cx, cy, w] of [[110, 252, 30], [392, 226, 36], [452, 254, 26], [18, 238, 24], [256, 262, 22]] as const) for (let y = -w * 0.42; y <= w * 0.42; y++) for (let x = -w - 2; x <= w + 2; x++) {
    const e = Math.hypot(x / w, y / (w * 0.36));
    if (e < 1.12 && e >= 0.94) c.mix(cx + x, cy + y, y < 0 ? 0x201c28 : 0xc89c70, 0.7); else if (e < 0.94) { const d = e > 0.76 && y < 0 ? 0x241c24 : c.ramp([0x3c3c50, 0x7c6470, 0xd89868], 0.5 + y / (w * 0.6) + (smooth(x / 7, y) - 0.5) * 0.4, cx + Math.round(x), cy + Math.round(y), 3); c.set(cx + x, cy + y, d); }
  }
  for (let x = 0; x < VW; x++) for (const b of [186, 190]) if (x < 112 || x > 372) { c.mix(x, b + Math.sin(x / 13) * 3, 0x181418, 0.75); if (x % 11 === 0) for (const [a, d] of [[-1, -1], [1, 1], [1, -1], [-1, 1]] as const) c.mix(x + a, b + Math.sin(x / 13) * 3 + d, 0x181418, 0.75); }
  // The photographer's cloth: full dishonest colours on folded canvas between rough posts, with its shadow behind.
  for (let y = 96; y < 222; y++) for (let x = 126; x < 374; x++) if (x > 358 || y > 206) c.mix(x, y, 0x0c0c18, 0.45);
  const fold = (x: number, y: number): number => Math.sin((x + Math.sin(y / 40) * 5) / 11) * 0.5 + Math.sin(x / 4.3 + y / 60) * 0.16;
  for (let y = 86; y < 208 + 2; y++) for (let x = 121; x < 359; x++) {
    if (y > 206 + Math.sin(x / 7) * 1.5) continue;
    const hill = 168 - Math.sin((x - 120) / 76) * 22, hill2 = 180 - Math.sin((x - 70) / 60) * 12;
    let v = y > hill2 ? c.ramp([0xb4e87c, 0x84c850, 0x58a040], (y - hill2) / 40 + (smooth(x / 5, y / 3) - 0.5) * 0.5, x, y, 4) : y > hill ? c.ramp([0xd0f090, 0x9cd864, 0x78bc50], (y - hill) / 34 + (smooth(x / 6, y / 4) - 0.5) * 0.35, x, y, 4) : c.ramp([0x48a8ec, 0x7cc8f8, 0xc4ecfc, 0xfcf4d8], (y - 86) / 86 + (smooth(x / 30, y / 9) - 0.5) * 0.12, x, y, 5);
    const f = fold(x, y);
    v = f > 0 ? lerp(v, 0xffffff, f * 0.2) : lerp(v, 0x18204c, -f * 0.3);
    if (y < 90) v = lerp(v, 0x18204c, 0.4);
    c.set(x, y, v);
  }
  for (const [x, y, s] of [[160, 108, 1], [214, 100, 0.8], [268, 114, 1.1]] as const) for (const [a, b, q] of [[0, 0, 11], [11, -3, 9], [-10, 2, 8], [20, 2, 7]] as const) for (let j = -q * 0.65; j <= q * 0.5; j++) for (let i = -q; i <= q; i++) if ((i / q) ** 2 + (j / (q * 0.65)) ** 2 <= 1) c.set(x + a * s + i, y + b * s + j, j > q * 0.2 ? 0xd4e4f0 : 0xffffff);
  // Smiling sun with painted rays.
  for (let y = -26; y <= 26; y++) for (let x = -26; x <= 26; x++) { const d = Math.hypot(x, y), a = Math.atan2(y, x); if (d < 15) c.set(322 + x, 114 + y, c.ramp([0xfff0a0, 0xffdc58, 0xf0b038], 0.4 + (x + y) / 40, x + 40, y + 40, 4)); else if (d < 24 && d > 17 && Math.abs(((a / (Math.PI / 6)) % 1 + 1) % 1 - 0.5) < (25 - d) / 26) c.set(322 + x, 114 + y, 0xffdc58); }
  for (const [x, y, w, h] of [[315, 108, 2, 5], [327, 108, 2, 5], [314, 117, 2, 2], [316, 119, 12, 2], [328, 117, 2, 2]] as const) c.rect(x, y, w, h, 0x9c5c18);
  for (const x of [311, 330]) c.rect(x, 114, 3, 2, 0xf49058);
  for (let i = 0; i < 46; i++) { const x = r.int(125, 354), y = r.int(184, 203), k = r.pick([0xf05858, 0xf8d848, 0xffffff, 0xe880c0]); c.set(x, y, k); c.set(x + 1, y, k); c.set(x, y + 1, lerp(k, 0x202040, 0.25)); c.set(x + 1, y + 1, k); c.set(x, y + 2, 0x3c8030); }
  // Bullet holes with torn edges, a patch, a burn mark: reality leaks in.
  for (const [x, y, w] of [[174, 130, 4], [182, 124, 3], [240, 140, 5], [294, 134, 3], [342, 150, 6], [134, 150, 4]] as const) for (let j = -2; j < w + 2; j++) for (let i = -2; i < w + 2; i++) { const inn = i >= 0 && j >= 0 && i < w && j < w; if (inn) c.set(x + i, y + j, 0x504454); else if (r.chance(0.6)) c.set(x + i, y + j, r.chance(0.5) ? 0xf4ecd8 : 0x8c6c54); }
  c.rect(141, 172, 13, 10, 0xc8a878); for (let i = 0; i < 13; i += 3) { c.set(141 + i, 172, 0x5c4028); c.set(141 + i, 181, 0x5c4028); }
  for (const x of [114, 358]) for (let y = 80; y < 218; y++) for (let i = 0; i < 7; i++) c.set(x + i, y, i === 0 ? 0xb48858 : i === 6 ? 0x382418 : smooth(i * 2, y / 9) > 0.6 ? 0x5c3c24 : 0x7c5434);
  for (let x = 108; x < 372; x++) for (let j = 0; j < 7; j++) c.set(x, 79 + j, j === 0 ? 0xc89c68 : j === 6 ? 0x382418 : smooth(x / 12, j * 2) > 0.6 ? 0x64442c : 0x84603c);
  for (let x = 128; x < 356; x += 19) { c.rect(x, 84, 3, 4, 0xd8c8a0); c.set(x + 1, 88, 0x807050); }
  return c.finish(false);
}
