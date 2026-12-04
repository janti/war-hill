// Deterministic pixel-art generator: `npm run assets` writes public/assets/atlas.png and atlas.json.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { RANKS } from '../src/game/data/ranks.ts';
import { PROPS } from '../src/game/data/props.ts';
import { grade } from '../src/game/rendering/grade.ts';
import { Rng } from '../src/game/sim/rng.ts';

type C = number; // 0xRRGGBB
const OUT = 0x1c1a24;
const mix = (a: C, b: C, k: number): C => [16, 8, 0].reduce((r, s) => r | (Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s), 0);
const dark = (c: C, k = 0.25): C => mix(c, 0x1a1830, k);
const light = (c: C, k = 0.25): C => mix(c, 0xfff4d0, k);

class Px {
  w: number; h: number; d: Int32Array; a: Uint8Array;
  constructor(w: number, h: number) { this.w = w; this.h = h; this.d = new Int32Array(w * h).fill(-1); this.a = new Uint8Array(w * h).fill(255); }
  get(x: number, y: number): C { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.d[y * this.w + x]!; }
  set(x: number, y: number, c: C, al = 255): this { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) { this.d[y * this.w + x] = c; this.a[y * this.w + x] = al; } return this; }
  rect(x: number, y: number, w: number, h: number, c: C): this { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  ell(cx: number, cy: number, rx: number, ry: number, c: C, al = 255): this { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c, al); return this; }
  line(x0: number, y0: number, x1: number, y1: number, c: C, t = 1): this { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)); for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t, c); return this; }
  poly(p: number[][], c: C): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      let inn = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i]!, [xj, yj] = p[j]!; if (yi! > y + 0.5 !== yj! > y + 0.5 && x + 0.5 < ((xj! - xi!) * (y + 0.5 - yi!)) / (yj! - yi!) + xi!) inn = !inn; }
      if (inn) this.set(x, y, c);
    }
    return this;
  }
  noise(r: Rng, p: number, k = 0.15): this { for (let i = 0; i < this.d.length; i++) if (this.d[i]! >= 0 && r.chance(p)) this.d[i] = r.chance(0.5) ? dark(this.d[i]!, k) : light(this.d[i]!, k); return this; }
  outline(c = OUT): this {
    const o = this.d.slice(), at = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < this.w && y < this.h && o[y * this.w + x]! >= 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.set(x, y, c);
    return this;
  }
  blit(s: Px, ox: number, oy: number): this { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.get(x, y) >= 0) this.set(ox + x, oy + y, s.get(x, y), s.a[y * s.w + x]); return this; }
  rot(deg: number, w: number, h: number, cy = this.h / 2): Px {
    const o = new Px(w, h), a = (-deg * Math.PI) / 180;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2, c = this.get(Math.floor(this.w / 2 + dx * Math.cos(a) - dy * Math.sin(a)), Math.floor(cy + dx * Math.sin(a) + dy * Math.cos(a))); if (c >= 0) o.set(x, y, c); }
    return o;
  }
}
const sprites: [string, Px][] = [];
const add = (n: string, p: Px): Px => { sprites.push([n, p]); return p; };
let seed = 1;
const R = (): Rng => new Rng(seed++ * 977);

// --- people ---------------------------------------------------------------------------------------
interface Look { coat: C; legs: C; hat: C; style: 'helmet' | 'cap' | 'hood' | 'beret' | 'hair' | 'bald'; skin?: C; pack?: C; stripe?: C }
type Pose = 'yawn' | 'scratch' | 'coffee' | 'helmet' | '';
/** dir: 0 S, 1 SE, 2 E, 3 NE, 4 N. West is a mirror image. */
function person(l: Look, dir: number, f: number, pose: Pose = ''): Px {
  const p = new Px(22, 28), skin = l.skin ?? 0xe8b088, bob = f === 1 || f === 3 ? 1 : 0, side = dir === 2, cx = 11, y = 1 - bob + 1;
  const s = f === 1 ? 1 : f === 3 ? -1 : 0, boots = 0x2f2620;
  if (side) { p.rect(9 + s * 2, 20, 3, 4, dark(l.legs)).rect(9 + s * 2, 24, 4, 2, boots); p.rect(10 - s * 2, 20, 3, 4, l.legs).rect(10 - s * 2, 24, 4, 2, boots); } else {
    p.rect(7, 20, 3, 4 - (s > 0 ? 1 : 0), l.legs).rect(7, 24 - (s > 0 ? 1 : 0), 3, 2, boots);
    p.rect(12, 20, 3, 4 - (s < 0 ? 1 : 0), dark(l.legs, 0.12)).rect(12, 24 - (s < 0 ? 1 : 0), 3, 2, boots);
  }
  const bw = side ? 7 : 9, bx = cx - (bw >> 1);
  if (l.pack && dir < 3) p.rect(side ? bx - 3 : bx - 1, y + 12, side ? 4 : bw + 2, 6, dark(l.pack));
  p.rect(bx, y + 11, bw, 8, l.coat).rect(bx, y + 11, bw, 1, light(l.coat)).rect(bx + bw - 2, y + 12, 2, 7, dark(l.coat, 0.2)).rect(bx, y + 17, bw, 1, 0x4a3424);
  if (dir < 3) p.set(cx + dir, y + 17, 0xe0c050);
  if (l.stripe && dir < 3) p.rect(bx + 1, y + 13, 2, 2, l.stripe);
  if (l.pack && dir >= 3) p.rect(bx + 1, y + 11, bw - 2, 6, l.pack).rect(bx + 1, y + 11, bw - 2, 1, light(l.pack));
  if (!side) { p.rect(bx - 2, y + 12, 2, 5, dark(l.coat, 0.1)).rect(bx + bw, y + 12, 2, 5, dark(l.coat, 0.25)); if (!pose) p.rect(bx - 2, y + 17, 2, 1, skin).rect(bx + bw, y + 17, 2, 1, skin); } else if (!pose) p.rect(bx + 2, y + 13, 5, 2, dark(l.coat, 0.15)).rect(bx + 7, y + 13, 1, 2, skin);
  // Head, large on purpose.
  p.rect(cx - 4, y + 5, 8, 7, skin).rect(cx + 2, y + 6, 2, 5, dark(skin, 0.14));
  if (dir >= 3) p.rect(cx - 4, y + 5, 8, 5, l.style === 'bald' ? skin : l.style === 'hair' ? l.hat : dark(skin, 0.1));
  if (dir < 3) { const e = cx - 2 + dir; p.set(e, y + 8, OUT).set(e, y + 9, OUT); p.set(e + 3, y + 8, OUT).set(e + 3, y + 9, OUT); if (pose === 'yawn') p.rect(e + 1, y + 10, 2, 2, 0x6a2028); else p.set(e + 1, y + 11, dark(skin, 0.4)).set(e + 2, y + 11, dark(skin, 0.4)); }
  if (l.style === 'helmet') {
    const hy = pose === 'helmet' ? y - 2 : y;
    p.ell(cx - 0.5, hy + 4.6, 6, 4.6, l.hat).rect(cx - 7, hy + 6, 14, 2, dark(l.hat, 0.22)).ell(cx - 2.5, hy + 2.6, 2, 1.2, light(l.hat, 0.4)).rect(cx + 3, hy + 3, 2, 3, dark(l.hat, 0.18));
    if (l.stripe && dir < 3) p.rect(cx - 1 + dir, hy + 3, 2, 2, l.stripe);
  } else if (l.style === 'cap') { p.rect(cx - 5, y + 2, 10, 4, l.hat).rect(cx - 6, y + 1, 12, 2, light(l.hat, 0.12)).rect(cx - 5, y + 5, 10, 1, 0x201c20); if (dir < 3) p.rect(cx - 5 + dir, y + 6, 9, 1, 0x201c20).rect(cx - 1 + dir, y + 2, 2, 2, 0xf0d050); } else if (l.style === 'hood') { p.ell(cx - 0.5, y + 5, 6, 5, l.hat).rect(cx - 5, y + 6, 2, 6, l.hat).rect(cx + 3, y + 6, 2, 6, dark(l.hat)); if (dir < 3) p.rect(cx - 2 + dir, y + 7, 5, 3, skin).set(cx - 1 + dir, y + 8, OUT).set(cx + 2 + dir, y + 8, OUT); } else if (l.style === 'beret') p.ell(cx - 1, y + 4, 6, 2.6, l.hat).rect(cx - 5, y + 5, 10, 1, dark(l.hat)).ell(cx - 3, y + 3, 2, 1, light(l.hat));
  else if (l.style === 'hair') { p.rect(cx - 4, y + 3, 8, 3, l.hat).rect(cx - 5, y + 4, 2, 4, l.hat).rect(cx - 3, y + 3, 3, 1, light(l.hat)); }
  if (pose === 'scratch') p.line(bx + bw, y + 12, bx + bw + 2, y + 8, l.coat, 2).rect(bx + bw - 1, y + 5, 2, 2, skin);
  if (pose === 'helmet') p.rect(bx - 2, y + 7, 2, 6, l.coat).rect(bx + bw, y + 7, 2, 6, l.coat).rect(bx - 2, y + 5, 2, 2, skin).rect(bx + bw, y + 5, 2, 2, skin);
  if (pose === 'coffee') p.rect(bx + bw - 2, y + 11, 3, 2, skin).rect(bx + bw - 2, y + 8, 4, 4, 0xf4f0e4).rect(bx + bw - 1, y + 8, 2, 1, 0x5a3018);
  if (pose === 'yawn') p.rect(bx - 2, y + 9, 2, 4, l.coat).rect(bx - 1, y + 8, 2, 2, skin);
  return p.outline();
}
const LOOKS: Record<string, Look> = {
  player: { coat: 0x4f86c6, legs: 0x3d5f8c, hat: 0x5fa0e0, style: 'helmet', stripe: 0xf4e070, pack: 0x8a7048 },
  enemy: { coat: 0xb04a3a, legs: 0x6c3a34, hat: 0x8c3430, style: 'helmet', skin: 0xd8a078 },
  gunner: { coat: 0x9c5a28, legs: 0x5c3a28, hat: 0x6a2c20, style: 'beret', skin: 0xd8a078, pack: 0x4c5038 },
  grenadier: { coat: 0xb87030, legs: 0x6c3a34, hat: 0xa84c24, style: 'helmet', skin: 0xd8a078, pack: 0x5c7038, stripe: 0x7cc04c },
  sniper: { coat: 0x6c6a3c, legs: 0x504c30, hat: 0x5c5c34, style: 'hood', skin: 0xd8a078 },
  rocketeer: { coat: 0x984050, legs: 0x5c3040, hat: 0x74303c, style: 'helmet', skin: 0xd8a078, pack: 0x708088 },
  officer: { coat: 0x7c2430, legs: 0x3c2c34, hat: 0x5c1c28, style: 'cap', skin: 0xd8a078, stripe: 0xf0d050 },
  prisoner: { coat: 0xf08c30, legs: 0xd87824, hat: 0x6a4428, style: 'hair' },
  digger: { coat: 0x5c5044, legs: 0x443c34, hat: 0x3c342c, style: 'beret', skin: 0xd8a888 },
};
const CIV: Look[] = [
  { coat: 0xd86050, legs: 0x485070, hat: 0x5c3820, style: 'hair' }, { coat: 0x58a868, legs: 0x705840, hat: 0xe0b050, style: 'hair' },
  { coat: 0xe8c858, legs: 0x3c5c80, hat: 0x2c2424, style: 'hair', skin: 0x9c6444 }, { coat: 0x9070c0, legs: 0x504860, hat: 0xc85c28, style: 'hair' },
  { coat: 0x58a8c0, legs: 0x685040, hat: 0, style: 'bald', skin: 0xb87c54 }, { coat: 0xe8e4d8, legs: 0x586878, hat: 0x98948c, style: 'hair' },
  { coat: 0xd88838, legs: 0x404850, hat: 0x3c2c20, style: 'beret', skin: 0x7c4c34 }, { coat: 0x78904c, legs: 0x484038, hat: 0xb04030, style: 'cap' },
];
for (const [id, l] of Object.entries(LOOKS)) {
  for (let d = 0; d < 5; d++) for (let f = 0; f < 4; f++) add(`${id}_${d}_${f}`, person(l, d, f));
  const s = person(l, 1, 1);
  add(`${id}_die0`, s.rot(-28, 30, 28)); add(`${id}_die1`, s.rot(-62, 32, 26)); add(`${id}_dead`, s.rot(-90, 32, 22));
}
CIV.forEach((l, i) => {
  for (let f = 0; f < 4; f++) add(`civ${i}_2_${f}`, person(l, 2, f));
  add(`civ${i}_0_0`, person(l, 0, 0)); add(`civ${i}_4_0`, person(l, 4, 0));
  for (const q of ['yawn', 'scratch', 'coffee', 'helmet'] as const) add(`civ${i}_${q}`, person(l, 0, 0, q));
  add(`civ${i}_fall`, person(l, 2, 1).rot(70, 32, 26));
});

// The dead fall apart in cartoon stages: 1 skull, 2 ribs, 3 boxer shorts. Clean bones only.
const BONE = 0xf0ead8, BONE2 = 0xc8bfa4;
function remains(l: Look, stage: 1 | 2 | 3): Px {
  const a = person(l, 0, 0), p = new Px(22, 28), from = [0, 13, 20, 99][stage]!;
  for (let y = from; y < 28; y++) for (let x = 0; x < 22; x++) if (a.get(x, y) >= 0 && a.get(x, y) !== OUT) p.set(x, y, a.get(x, y));
  // Skull with a surprised grin.
  p.ell(10.5, 6.5, 5, 4.6, BONE).rect(8, 10, 6, 2, BONE).rect(8, 6, 2, 3, OUT).rect(12, 6, 2, 3, OUT).set(10, 9, OUT).set(11, 9, OUT); for (const x of [9, 11, 13]) p.set(x, 11, OUT);
  if (stage > 1) { p.rect(10, 12, 2, 8, BONE); for (const y of [13, 15, 17]) p.rect(7, y, 8, 1, BONE).set(6, y + 1, BONE2).set(15, y + 1, BONE2); p.line(5, 13, 4, 18, BONE, 1).line(16, 13, 17, 18, BONE, 1).rect(3, 18, 2, 2, BONE).rect(17, 18, 2, 2, BONE); }
  if (stage > 2) { p.rect(6, 19, 10, 3, 0xf8f8f4).rect(6, 22, 4, 1, 0xf8f8f4).rect(12, 22, 4, 1, 0xf8f8f4); for (const x of [7, 10, 13]) p.set(x, 20, 0xe03040).set(x + 1, 20, 0xe03040).set(x, 21, 0xe03040); p.rect(8, 23, 1, 3, BONE).rect(13, 23, 1, 3, BONE).rect(6, 26, 3, 1, BONE).rect(13, 26, 3, 1, BONE); }
  return p.outline();
}
for (const [id, l] of Object.entries(LOOKS)) {
  add(`${id}_c1`, remains(l, 1).rot(-90, 32, 22)); add(`${id}_c2`, remains(l, 2).rot(-90, 32, 22));
  const h = new Px(16, 10); if (l.style === 'helmet' || l.style === 'hood') h.ell(7.5, 5, 6, 4.4, l.hat).rect(1, 6, 14, 2, dark(l.hat, 0.22)).ell(5, 3, 2, 1, light(l.hat, 0.4)); else h.rect(2, 3, 11, 4, l.hat).rect(1, 6, 13, 2, dark(l.hat, 0.3)).rect(3, 3, 5, 1, light(l.hat, 0.25)); add(`${id}_hat`, h.outline());
}
add('skel', remains(LOOKS.player!, 3).rot(-90, 32, 22));
{ // Sits up with folded legs and one arm raised for the sign.
  const s = remains(LOOKS.player!, 3), p = new Px(26, 26); for (let y = 0; y < 22; y++) for (let x = 0; x < 22; x++) if (s.get(x, y) >= 0) p.set(x + 2, y, s.get(x, y));
  p.rect(4, 21, 18, 1, BONE).rect(2, 22, 7, 1, BONE).rect(17, 22, 7, 1, BONE).rect(1, 20, 2, 3, BONE).rect(23, 20, 2, 3, BONE).line(18, 13, 22, 6, BONE).rect(22, 4, 2, 3, BONE); add('skel_sit', p.outline()); }
{ const p = new Px(28, 16); p.line(3, 12, 14, 9, BONE, 2).line(10, 13, 24, 12, BONE2, 2).line(7, 7, 18, 13, BONE, 1).rect(18, 8, 6, 1, BONE).rect(17, 10, 7, 1, BONE2).ell(12, 5, 4.4, 3.8, BONE).rect(10, 4, 2, 2, OUT).rect(13, 4, 2, 2, OUT).rect(10, 8, 5, 1, BONE2).rect(3, 10, 5, 2, 0xf8f8f4).set(5, 10, 0xe03040); add('bones', p.outline()); }
add('deb_bone', new Px(8, 5).rect(1, 2, 6, 1, BONE).rect(0, 1, 2, 1, BONE).rect(0, 3, 2, 1, BONE).rect(6, 1, 2, 1, BONE).rect(6, 3, 2, 1, BONE));
add('deb_cloth', new Px(6, 5).poly([[0, 1], [4, 0], [6, 3], [3, 5]], 0xffffff).rect(2, 2, 2, 1, 0xc8c8c8));
{ const p = new Px(14, 17); p.rect(1, 1, 12, 15, 0xf8f4e4); for (const y of [3, 5, 7]) p.rect(3, y, 8, 1, 0xa0a0a8); p.rect(3, 10, 8, 4, 0xd83838).rect(4, 11, 6, 2, 0xf8d8d0).rect(5, 11, 1, 2, 0xd83838).rect(8, 11, 1, 2, 0xd83838); add('form', p.outline()); }

// --- weapons and projectiles: they point right ------------------------------------------------------
const gun = (n: string, w: number, f: (p: Px) => void): void => { const p = new Px(w, 8); f(p); add(n, p.outline()); };
const M = 0x50545c, M2 = 0x7c828c, WD = 0x8c5c34;
gun('w_smg', 15, (p) => p.rect(1, 3, 3, 2, M).rect(3, 2, 7, 2, M2).rect(6, 4, 2, 3, M).rect(10, 2, 4, 1, M));
gun('w_rifle', 19, (p) => p.rect(1, 3, 4, 2, WD).rect(4, 2, 8, 2, M2).rect(8, 4, 2, 2, M).rect(12, 2, 6, 1, M));
gun('w_shotgun', 18, (p) => p.rect(1, 3, 4, 3, WD).rect(4, 2, 13, 2, M2).rect(9, 4, 4, 1, WD));
gun('w_lmg', 21, (p) => p.rect(1, 2, 4, 3, M).rect(4, 2, 9, 3, M2).rect(8, 5, 4, 2, 0xb09040).rect(13, 3, 7, 1, M).rect(16, 4, 1, 3, M));
gun('w_sniper', 24, (p) => p.rect(1, 3, 5, 3, WD).rect(5, 3, 17, 1, M2).rect(5, 4, 8, 1, WD).rect(8, 1, 6, 1, M));
gun('w_pistol', 10, (p) => p.rect(3, 2, 6, 2, M2).rect(3, 4, 2, 2, M));
gun('w_ssmg', 19, (p) => p.rect(1, 3, 3, 2, M).rect(3, 2, 7, 2, M).rect(6, 4, 2, 3, M).rect(10, 2, 8, 2, 0x34363c));
gun('w_flamer', 19, (p) => p.rect(1, 2, 5, 4, 0xc84c30).rect(6, 3, 9, 2, M2).rect(15, 3, 3, 1, 0xf0a030));
gun('w_rocket', 23, (p) => p.rect(1, 2, 4, 4, M).rect(5, 2, 12, 3, 0x5c7048).rect(17, 1, 5, 5, 0x788c5c).rect(9, 5, 2, 2, M));
gun('w_gl', 16, (p) => p.rect(1, 3, 4, 2, WD).rect(4, 2, 5, 4, M2).rect(9, 2, 6, 3, M));
add('p_bullet', new Px(9, 2).rect(0, 0, 9, 2, 0xffc850).rect(4, 0, 5, 1, 0xfff8d8));
add('p_ebullet', new Px(8, 4).ell(4, 1.5, 4, 2, 0xff5c38).rect(3, 1, 4, 2, 0xfff0c0));
add('p_rocket', new Px(14, 6).rect(1, 1, 8, 4, 0x708068).rect(9, 1, 4, 4, 0xd04830).rect(0, 0, 2, 6, M).outline());
add('p_lob', new Px(7, 8).ell(3, 4, 2.4, 2.8, 0x587038).rect(2, 1, 2, 1, M2).outline());
add('p_grenade', new Px(7, 8).ell(3, 4, 2.4, 2.8, 0x587038).rect(2, 1, 2, 1, M2).outline());
add('p_smoke', new Px(7, 9).rect(1, 2, 5, 6, 0xb0b8bc).rect(1, 4, 5, 1, 0x50a0d0).outline());
add('p_mine', new Px(12, 8).ell(5.5, 4, 5, 3, 0x586048).ell(5.5, 3, 3, 1.6, 0x889070).rect(5, 2, 2, 1, 0xe04030).outline());

// --- particles -----------------------------------------------------------------------------------------
add('shadow', new Px(20, 8).ell(9.5, 3.5, 9.5, 3.8, 0x101018, 90));
add('shadow_big', new Px(52, 40).ell(25.5, 19.5, 25, 19, 0x101018, 80));
add('puff', new Px(20, 20).ell(10, 10, 9, 9, 0xb8b4ac, 150).ell(8, 8, 6, 6, 0xd8d4cc, 170).ell(7, 7, 3, 3, 0xf0ece4, 190));
add('dust', new Px(12, 12).ell(6, 6, 5, 5, 0xd8c49c, 130).ell(5, 5, 3, 3, 0xf0e0c0, 150));
add('muzzle', new Px(14, 12).poly([[0, 4], [13, 5.5], [0, 8]], 0xffb030).poly([[0, 1], [7, 5], [3, 6]], 0xffd860).poly([[0, 11], [7, 7], [3, 6]], 0xffd860).rect(0, 5, 7, 2, 0xfffbe0));
add('spark', new Px(3, 3).rect(1, 0, 1, 3, 0xffe080).rect(0, 1, 3, 1, 0xffe080).set(1, 1, 0xffffff));
add('shell', new Px(4, 2).rect(0, 0, 4, 2, 0xd8a838).rect(0, 0, 3, 1, 0xf8e080));
add('drop', new Px(3, 3).rect(0, 0, 3, 3, 0xc01c24).set(0, 0, 0xf05048));
for (let i = 0; i < 4; i++) { const p = new Px(22, 16), r = R(); for (let k = 0; k < 8 + i * 3; k++) p.ell(r.range(5, 17), r.range(4, 12), r.range(1, 4), r.range(0.8, 2.6), k % 3 ? 0x9c1820 : 0xb82028, 215); add(`stain${i}`, p); }
for (let i = 0; i < 4; i++) { const p = new Px(14, 12), r = R(); for (let k = 0; k < 7; k++) p.ell(r.range(2, 12), r.range(2, 10), r.range(0.6, 1.8), r.range(0.6, 1.5), 0xa81c24, 220); add(`spat${i}`, p); }
{ const p = new Px(56, 44), r = R(); p.ell(28, 22, 26, 20, 0x2c241c, 70).ell(28, 22, 19, 14, 0x2c241c, 130).ell(28, 22, 12, 8, 0x1c1814, 200); for (let i = 0; i < 70; i++) { const a = r.range(0, 6.28), d = r.range(0.5, 1.05); p.set(28 + Math.cos(a) * 24 * d, 22 + Math.sin(a) * 18 * d, 0x2c241c, 150); } add('crater', p); }
for (const [n, c] of Object.entries({ wood: 0x9c6c3c, stone: 0x9c9890, metal: 0x687078, leaf: 0x4c8c38, sand: 0xd0b478 })) add(`deb_${n}`, new Px(6, 5).poly([[0, 1], [4, 0], [6, 3], [2, 5]], c).set(2, 1, light(c, 0.4)).set(3, 3, dark(c)));
for (let f = 0; f < 7; f++) {
  const p = new Px(72, 72), r = R(), k = [0.35, 0.7, 0.95, 1, 1, 0.95, 0.85][f]! * 33, hot = [0xfffbe0, 0xfff0a0, 0xffd050, 0xffa030, 0xe06828, 0x785048, 0x50484c][f]!, edge = [0xffe070, 0xffb030, 0xf07828, 0xc04c24, 0x784038, 0x484048, 0x38343c][f]!;
  const n = 15;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r.range(-0.2, 0.2); p.ell(36 + Math.cos(a) * k * 0.66, 36 + Math.sin(a) * k * 0.6, k * r.range(0.2, 0.36), k * r.range(0.2, 0.34), edge, f > 4 ? 190 : 255); }
  if (f < 5) p.ell(36, 36, k * 0.72, k * 0.66, hot); if (f < 3) p.ell(35, 34, k * 0.42, k * 0.38, 0xffffff);
  if (f >= 3) for (let i = 0; i < f * 5; i++) { const a = r.range(0, 6.28), d = r.range(0, k * 0.8), q = r.range(1.5, 2 + f); for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) if (x * x + y * y < q * q) { const X = Math.round(36 + Math.cos(a) * d + x), Y = Math.round(36 + Math.sin(a) * d + y); if (p.get(X, Y) >= 0) { p.d[Y * 72 + X] = -1; } } }
  add(`boom${f}`, p);
}
for (let f = 0; f < 4; f++) { const p = new Px(16, 20), r = R(), h = 8 + (f % 2) * 4; p.ell(8, 14, 6, 5, 0xe85820).poly([[3, 14], [7 + f - 1, 18 - h - 4], [13, 14]], 0xe85820).ell(8, 15, 4, 3.6, 0xffa830).ell(8, 16, 2.4, 2, 0xfff0a0); if (r.chance(1)) p.set(4 + f * 2, 3 + f, 0xffb040); add(`fire${f}`, p); }
for (let f = 0; f < 3; f++) { const p = new Px(18, 12), q = 3 + f * 3; for (let a = 0; a < 6.28; a += 0.25) p.set(9 + Math.cos(a) * q, 7 + Math.sin(a) * q * 0.5, 0xd8f0f8, 220); p.set(9, 5 - f, 0xffffff).set(6, 6 - f, 0xe8f8ff).set(12, 6 - f, 0xe8f8ff); add(`splash${f}`, p); }
{ const p = new Px(24, 14); for (let a = 0; a < 6.283; a += 0.04) p.set(11.5 + Math.cos(a) * 11, 6.5 + Math.sin(a) * 6, 0xffffff); add('ring', p); }
{ const p = new Px(16, 10); for (const [x, y] of [[1, 1], [13, 1]] as const) p.line(x, y, 7.5, y + 5, 0xf8f0a0, 2); add('order', p.outline()); }
add('arrow', new Px(14, 12).poly([[0, 0], [14, 0], [7, 11]], 0xffd040).outline());

// --- vehicles: hull and turret point right -----------------------------------------------------------------
const wheels = (p: Px, xs: number[], h: number): void => { for (const x of xs) p.rect(x, 1, 8, 4, 0x24242c).rect(x, h - 5, 8, 4, 0x24242c); };
function hulls(team: string, c: C): void {
  const L = light(c, 0.2), D = dark(c);
  let p = new Px(40, 26); wheels(p, [4, 27], 26); p.rect(2, 4, 35, 18, c).rect(2, 4, 35, 2, L).rect(2, 20, 35, 2, D).rect(26, 6, 10, 14, L).rect(22, 5, 3, 16, 0xa8d0dc).rect(8, 7, 12, 5, 0x584838).rect(8, 14, 12, 5, 0x584838).rect(36, 6, 2, 3, 0xfff0a0).rect(36, 17, 2, 3, 0xfff0a0); add(`v_jeep${team}`, p.outline());
  p = new Px(46, 28); wheels(p, [3, 15, 27], 28); p.poly([[2, 4], [38, 4], [44, 9], [44, 19], [38, 24], [2, 24]], c).rect(3, 4, 34, 2, L).rect(3, 22, 34, 2, D).rect(5, 9, 8, 10, D).rect(38, 10, 3, 8, 0x283038); add(`v_apc${team}`, p.outline());
  p = new Px(52, 36); for (const y of [1, 27]) { p.rect(2, y, 48, 8, 0x2c2c32); for (let x = 3; x < 49; x += 4) p.rect(x, y + 1, 2, 6, 0x50505a); } p.rect(3, 9, 46, 18, c).rect(3, 9, 46, 2, L).rect(3, 25, 46, 2, D).rect(6, 12, 8, 12, D); for (let y = 13; y < 24; y += 3) p.rect(7, y, 6, 1, OUT); p.poly([[40, 10], [49, 12], [49, 24], [40, 26]], L); add(`v_tank${team}`, p.outline());
  p = new Px(46, 22); p.poly([[2, 3], [30, 2], [44, 10.5], [30, 20], [2, 19]], c).poly([[5, 6], [28, 5], [38, 10.5], [28, 17], [5, 16]], 0xa87c4c).rect(24, 6, 2, 10, 0xa8d0dc).rect(1, 8, 4, 6, 0x34343c); for (let x = 8; x < 23; x += 5) p.rect(x, 6, 1, 10, 0x805c38); add(`v_boat${team}`, p.outline());
  p = new Px(26, 26); p.ell(12.5, 12.5, 11, 11, 0xb89c68).ell(12.5, 12.5, 8, 8, 0x6c6048); for (let a = 0; a < 6.28; a += 0.7) p.ell(12.5 + Math.cos(a) * 9.5, 12.5 + Math.sin(a) * 9.5, 2.6, 2, 0xd0b47c); add(`v_gun${team}`, p.outline());
  p = new Px(40, 18); p.ell(13, 8.5, 11, 7.6, light(c, 0.1)).ell(11, 7, 5, 3, L).rect(22, 7, 16, 4, D).rect(35, 6, 4, 6, c).rect(8, 9, 5, 4, D); add(`t_tank${team}`, p.outline());
  p = new Px(28, 12); p.ell(8, 5.5, 6, 4.6, light(c, 0.1)).rect(12, 3, 13, 2, M).rect(12, 7, 13, 2, M); add(`t_apc${team}`, p.outline());
}
hulls('', 0x8c5040); hulls('_p', 0x5c86ac);
{ const p = new Px(24, 10); p.rect(1, 2, 9, 6, M).rect(10, 3, 13, 3, M2).rect(4, 1, 4, 2, 0xb09040); add('t_gun', p.outline()); }
{ const p = new Px(52, 36), r = R(); p.poly([[3, 6], [47, 3], [50, 28], [34, 34], [4, 31]], 0x34302e).rect(12, 10, 24, 14, 0x24201e); for (let i = 0; i < 60; i++) p.rect(r.int(5, 46), r.int(6, 29), r.int(1, 4), 1, r.pick([0x50443c, 0x645044, 0x1c1818, 0x7c4c30])); add('wreck', p.outline()); }

// --- buildings and props: bottom edge of the sprite is the bottom of the footprint ------------------------------
const shade = (p: Px, x: number, y: number, w: number, h: number, c: C): Px => p.rect(x, y, w, h, c).rect(x, y, w, 1, light(c)).rect(x + w - 3, y, 3, h, dark(c, 0.18)).rect(x, y + h - 2, w, 2, dark(c, 0.3));
const planks = (p: Px, x: number, y: number, w: number, h: number, c: C, step = 4): Px => { shade(p, x, y, w, h, c); for (let i = x + step; i < x + w; i += step) p.rect(i, y + 1, 1, h - 1, dark(c, 0.3)); return p; };
const door = (p: Px, x: number, y: number, w = 10, h = 14, c: C = 0x2c2024): Px => p.rect(x - 1, y - 1, w + 2, h + 1, dark(0x8c6840, 0.4)).rect(x, y, w, h, c).rect(x + w - 3, y + (h >> 1), 1, 2, 0xd0b050);
const win = (p: Px, x: number, y: number, w = 8, h = 7): Px => p.rect(x - 1, y - 1, w + 2, h + 2, 0x44382c).rect(x, y, w, h, 0x5c90a8).rect(x, y, w, 2, 0x9cd0e0).rect(x + (w >> 1), y, 1, h, 0x44382c);
const bricks = (p: Px, x: number, y: number, w: number, h: number, c: C): Px => { shade(p, x, y, w, h, c); for (let j = y + 4; j < y + h; j += 4) for (let i = x; i < x + w; i++) if (i % 8 !== ((j >> 2) % 2) * 4) { if (j % 4 === 0) p.set(i, j, dark(c, 0.14)); } else p.rect(i, j, 1, 4, dark(c, 0.14)); return p; };
const tiles = (p: Px, x: number, y: number, w: number, h: number, c: C, inset = 5): Px => { p.poly([[x + inset, y], [x + w - inset, y], [x + w, y + h], [x, y + h]], c); for (let j = y; j < y + h; j += 4) for (let i = 0; i < w; i++) if (p.get(x + i, j) === c) { p.set(x + i, j, light(c, 0.18)); p.set(x + i, j + 3, dark(c, 0.22)); if (i % 6 === ((j - y) >> 2) % 2 * 3) p.rect(x + i, j + 1, 1, 2, dark(c, 0.16)); } return p.rect(x, y + h - 2, w, 2, dark(c, 0.4)); };
const draw: Record<string, (p: Px, w: number, h: number, r: Rng) => void> = {
  hut: (p, w, h, r) => { planks(p, 8, h - 28, w - 16, 27, 0xa87c48); door(p, 26, h - 18, 12, 17); win(p, 13, h - 19, 7, 6); p.poly([[1, h - 24], [18, 4], [w - 18, 4], [w - 1, h - 24], [w - 6, h - 20], [6, h - 20]], 0xd0a850); for (let i = 0; i < 260; i++) { const x = r.int(2, w - 3), y = r.int(5, h - 22), c = p.get(x, y); if (c === 0xd0a850) p.line(x, y, x + (x < w / 2 ? -1 : 1), y + 4, r.chance(0.5) ? 0xb08838 : 0xecc870); } p.rect(17, 3, w - 34, 3, 0x8c6428); },
  barracks: (p, w, h) => { planks(p, 3, h - 34, w - 6, 33, 0x8a8060, 6); door(p, 42, h - 18, 12, 17); for (const x of [10, 26, 62, 78]) win(p, x, h - 22); tiles(p, 0, 4, w, h - 36, 0x6c4c48); },
  bunker: (p, w, h) => { shade(p, 2, h - 40, w - 4, 39, 0xa09c90); p.rect(4, h - 44, w - 8, 8, 0xb8b4a8).rect(4, h - 44, w - 8, 1, 0xd8d4c8).rect(10, h - 26, w - 20, 8, 0x1c1c20).rect(10, h - 18, w - 20, 2, 0x706c64).rect(27, h - 24, 14, 3, M2); p.noise(new Rng(5), 0.12); },
  depot: (p, w, h) => { shade(p, 2, h - 34, w - 4, 33, 0x6c7850); for (let x = 8; x < w - 6; x += 7) p.rect(x, h - 33, 1, 31, 0x525c3c); tiles(p, 0, 6, w, h - 38, 0x505c40, 3); p.rect(36, h - 24, 24, 23, 0x3c3c34).rect(38, h - 22, 9, 21, 0x8c7c48).rect(49, h - 22, 9, 21, 0x8c7c48); p.ell(18, h - 17, 8, 8, 0xe8d040).rect(17, h - 22, 3, 7, OUT).rect(17, h - 13, 3, 2, OUT); },
  fuel: (p, w, h) => { p.rect(4, h - 48, w - 8, 44, 0xd4d8d8).ell(w / 2 - 0.5, h - 48, w / 2 - 4, 9, 0xeef0ee).ell(w / 2 - 0.5, h - 7, w / 2 - 4, 6, 0xb0b4b8); p.rect(w - 16, h - 46, 11, 40, 0xb0b4b8).rect(7, h - 46, 5, 40, 0xf4f6f4).rect(4, h - 32, w - 8, 9, 0xd84838).rect(w - 16, h - 32, 11, 9, 0xb03c30); p.line(10, h - 50, 10, h - 4, 0x586068).line(15, h - 50, 15, h - 4, 0x586068); for (let y = h - 48; y < h - 4; y += 4) p.rect(10, y, 6, 1, 0x586068); },
  radar: (p, w, h) => { shade(p, 10, h - 24, w - 20, 23, 0x8c949c); door(p, 18, h - 16, 9, 15, 0x3c444c); p.rect(30, h - 52, 4, 30, 0x5c646c); p.ell(32, h - 60, 25, 15, 0xc8d0d8).ell(34, h - 58, 20, 11, 0x98a4b0).ell(37, h - 56, 12, 6, 0x788490); p.line(34, h - 58, 48, h - 70, 0xd84838, 2).ell(49, h - 71, 2, 2, 0xff6050); },
  warehouse: (p, w, h) => { shade(p, 2, h - 46, w - 4, 45, 0x8898a0); for (let x = 6; x < w - 4; x += 5) p.rect(x, h - 45, 1, 43, 0x70808a); tiles(p, 0, 5, w, h - 50, 0x64747c, 6); p.rect(42, h - 34, 44, 33, 0x4c5860); for (let y = h - 32; y < h; y += 5) p.rect(43, y, 42, 1, 0x74848c); win(p, 14, h - 34, 14, 7); win(p, 100, h - 34, 14, 7); },
  house: (p, w, h) => { bricks(p, 4, h - 34, w - 8, 33, 0xd8b890); door(p, 42, h - 20, 12, 19, 0x4c7c5c); win(p, 14, h - 24, 14, 10); win(p, 68, h - 24, 14, 10); tiles(p, 0, 8, w, h - 42, 0xb4543c, 10); shade(p, 70, 2, 9, 16, 0xa06858); },
  block: (p, w, h) => { bricks(p, 3, h - 62, w - 6, 61, 0xa87868); p.rect(3, 4, w - 6, h - 66, 0x787880).rect(3, 4, w - 6, 3, 0x9c9ca4).rect(8, 10, w - 16, h - 76, 0x686870).rect(3, h - 64, w - 6, 3, 0x585860); for (const y of [h - 54, h - 34]) for (const x of [12, 34, 70]) win(p, x, y, 12, 12); door(p, 52, h - 22, 14, 21, 0x3c4c6c); shade(p, 60, 12, 18, 12, 0x8c949c); },
  barn: (p, w, h) => { planks(p, 4, h - 50, w - 8, 49, 0xb44438, 5); tiles(p, 0, 6, w, h - 56, 0x705048, 14); p.rect(32, h - 32, 32, 31, 0xf0e8d8).rect(34, h - 30, 28, 29, 0x8c3028).line(34, h - 30, 61, h - 3, 0xf0e8d8, 2).line(61, h - 30, 34, h - 3, 0xf0e8d8, 2); win(p, 42, h - 46, 12, 8); },
  hq: (p, w, h) => { bricks(p, 3, h - 58, w - 6, 57, 0xb8b0a0); tiles(p, 0, 16, w, h - 74, 0x58606c, 8); for (const x of [10, 28, 88, 106]) { win(p, x, h - 50, 10, 12); win(p, x, h - 26, 10, 12); } p.poly([[42, h - 40], [64, h - 56], [86, h - 40]], 0xd8d0c0); for (const x of [46, 56, 68, 78]) p.rect(x, h - 40, 4, 39, 0xe8e0d0); door(p, 58, h - 24, 12, 23, 0x5c2028); p.rect(62, 0, 2, 22, 0xd0d0d0).rect(64, 1, 18, 10, 0xc83830).rect(64, 5, 18, 2, 0xf0d050); },
  tower: (p, w, h) => { for (const x of [4, w - 7]) p.line(x, h - 2, x + (x < 10 ? 2 : -2), h - 44, 0x8c6438, 3); p.line(6, h - 6, w - 8, h - 26, 0x6c4c2c, 2).line(w - 8, h - 6, 6, h - 26, 0x6c4c2c, 2); planks(p, 1, h - 48, w - 2, 12, 0xa87c48); p.rect(3, h - 70, 2, 22, 0x8c6438).rect(w - 5, h - 70, 2, 22, 0x8c6438); tiles(p, 0, h - 82, w, 13, 0x8c5c34, 8); },
  radio: (p, w, h) => { shade(p, 5, h - 20, 22, 18, 0x586c48); p.rect(8, h - 17, 8, 6, 0x9cd86c).ell(21, h - 14, 2.4, 2.4, 0xd8d0b0).ell(21, h - 7, 2, 2, 0xd84838).rect(7, h - 9, 9, 4, 0x34402c).line(24, h - 20, 28, 2, 0xa8b0b8); },
  cage: (p, w, h) => { p.rect(1, h - 34, w - 2, 3, M2).rect(1, h - 3, w - 2, 2, M); for (let x = 1; x < w; x += 6) p.rect(x, h - 34, 1, 32, M2); },
  sandbag: (p, w, h) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const x = i * 9 + (j % 2 ? -1 : 3), y = h - 5 - j * 6; p.ell(x, y, 5, 3.4, 0x987c4c).ell(x, y - 0.6, 4.4, 2.6, 0xd0b47c).ell(x - 1, y - 1.4, 2.4, 1, 0xe8d09c); } },
  fence: (p, w, h) => { p.rect(0, h - 14, w, 3, 0xb88c58).rect(0, h - 7, w, 2, 0x98703f); for (const x of [2, 12, 22]) shade(p, x, h - 20, 5, 19, 0xc89c64); },
  wall: (p, w, h) => { p.rect(0, 2, w, h - 22, 0xa8a49c).rect(0, 2, w, 2, 0xc8c4bc); bricks(p, 0, h - 22, w, 22, 0x8c8880); },
  barricade: (p, w, h) => { p.line(3, h - 4, 27, h - 24, 0x8c6438, 4).line(27, h - 4, 3, h - 24, 0xa87c48, 4); shade(p, 1, h - 17, w - 2, 6, 0xd8a848); for (let x = 4; x < w - 4; x += 8) p.rect(x, h - 16, 4, 4, 0x2c2c30); },
  barrel: (p, _w, h) => { p.rect(8, h - 22, 16, 19, 0xd04830).ell(15.5, h - 22, 8, 3, 0xf07858).ell(15.5, h - 4, 8, 2.6, 0x983424).rect(20, h - 20, 4, 16, 0xa03828).rect(8, h - 16, 16, 1, 0x7c2c20).rect(8, h - 9, 16, 1, 0x7c2c20).rect(12, h - 15, 6, 5, 0xf8d848); },
  crate: (p, _w, h) => { planks(p, 4, h - 24, 24, 23, 0xb88c50, 6); p.rect(4, h - 24, 24, 3, 0xd8b074).rect(4, h - 4, 24, 3, 0x8c6438).line(5, h - 21, 26, h - 4, 0x8c6438, 2); },
  car: (p, w, h) => { p.ell(14, h - 5, 6, 5, 0x24242a).ell(49, h - 5, 6, 5, 0x24242a); shade(p, 2, h - 20, w - 4, 14, 0x7898a8); p.poly([[13, h - 19], [19, h - 31], [45, h - 31], [52, h - 19]], 0x88a8b8); p.poly([[17, h - 19], [21, h - 28], [31, h - 28], [31, h - 19]], 0x344450).poly([[34, h - 19], [34, h - 28], [43, h - 28], [48, h - 19]], 0x344450).rect(2, h - 15, 3, 4, 0xf0e090).noise(new Rng(9), 0.06, 0.4); },
  hay: (p, _w, h, r) => { p.ell(15.5, h - 13, 13, 12, 0xd8b048).ell(13, h - 14, 9, 9, 0xe8c868).ell(13, h - 14, 5, 5, 0xd0a840).ell(13, h - 14, 2, 2, 0xa87c30).noise(r, 0.25, 0.2); },
  bridge: (p, w, h) => { p.rect(0, 0, w, h, 0x5c4028); for (let y = 0; y < h; y += 8) p.rect(0, y, w, 7, 0xb08450).rect(0, y, w, 1, 0xcca068).rect(3, y + 3, 2, 1, 0x5c4028).rect(w - 5, y + 3, 2, 1, 0x5c4028); p.noise(new Rng(4), 0.07); },
  palm: (p, _w, h, r) => { p.line(15, h - 3, 17, h - 34, 0x8c6438, 4); for (let y = h - 32; y < h - 3; y += 4) p.rect(15, y, 5, 1, 0x644420); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + 0.2; for (let k = 0; k < 17; k++) p.ell(23 - 5 + Math.cos(a) * k, h - 38 + Math.sin(a) * k * 0.62 + (k * k) / 45, 3 - k / 8, 2, k % 3 ? (i % 2 ? 0x3c9040 : 0x50ac48) : 0x2c7034); } p.ell(18, h - 37, 2, 2, 0x7c4c28); void r; },
  bush: (p, _w, h, r) => { for (let i = 0; i < 14; i++) p.ell(r.range(8, 24), h - r.range(5, 15), r.range(3, 6), r.range(3, 4), i < 5 ? 0x2c6c34 : r.pick([0x3c8c3c, 0x4ca044, 0x68b84c])); },
  pine: (p, _w, h) => { p.rect(14, h - 9, 5, 8, 0x6c4828); for (let k = 0; k < 4; k++) { const y = h - 8 - k * 10, q = 15 - k * 3; p.poly([[16.5 - q, y], [16.5, y - 19], [16.5 + q, y]], k % 2 ? 0x2c6850 : 0x245844).poly([[16.5 - q, y], [16.5, y - 19], [14, y - 2]], 0x3c8064); } },
  oak: (p, _w, h, r) => { p.rect(13, h - 14, 6, 13, 0x7c5430).rect(17, h - 14, 2, 13, 0x5c3c24); for (let i = 0; i < 26; i++) { const a = r.range(0, 6.28), d = r.range(0, 10); p.ell(15.5 + Math.cos(a) * d, h - 27 + Math.sin(a) * d * 0.85, r.range(3, 6), r.range(3, 5), i < 9 ? 0x387830 : r.pick([0x489038, 0x5ca840, 0x78bc50])); } },
  cactus: (p, _w, h) => { p.rect(13, h - 30, 7, 28, 0x4c9048).rect(14, h - 31, 5, 1, 0x4c9048).rect(13, h - 30, 2, 28, 0x74b45c).rect(5, h - 22, 4, 10, 0x4c9048).rect(5, h - 14, 8, 4, 0x4c9048).rect(23, h - 26, 4, 12, 0x3c7c40).rect(19, h - 16, 8, 4, 0x3c7c40).rect(15, h - 33, 3, 2, 0xf070a0); },
  rock: (p, _w, h) => { p.poly([[2, h - 3], [4, h - 17], [12, h - 25], [22, h - 23], [30, h - 11], [29, h - 2]], 0x8c887c).poly([[4, h - 17], [12, h - 25], [22, h - 23], [18, h - 14], [9, h - 12]], 0xb4b0a0).poly([[18, h - 14], [30, h - 11], [29, h - 2], [19, h - 2]], 0x686458).noise(new Rng(8), 0.1); },
  lamp: (p, _w, h) => { p.rect(14, h - 46, 3, 45, 0x4c545c).rect(12, h - 4, 7, 3, 0x3c444c).rect(14, h - 47, 12, 2, 0x4c545c).rect(21, h - 45, 7, 3, 0xffe890); },
};
const EXTRA: Record<string, number> = { hut: 10, barracks: 6, bunker: 0, depot: 4, fuel: 4, radar: 16, warehouse: 6, house: 14, block: 18, barn: 14, hq: 24, tower: 52, radio: 8, cage: 6, palm: 34, pine: 28, oak: 18, cactus: 4, lamp: 18, wall: 12, car: 2, bridge: 0 };
const SNOWY = new Set(['hut', 'barracks', 'bunker', 'depot', 'radar', 'tower', 'sandbag', 'barrel', 'crate', 'pine', 'rock', 'barricade', 'fuel', 'fence']);
for (const d of Object.values(PROPS)) {
  const w = d.id === 'palm' ? 38 : d.w * 32, h = d.h * 32 + (EXTRA[d.id] ?? 0), p = new Px(w, h), r = R();
  draw[d.id]!(p, w, h, r);
  if (d.id !== 'bridge') p.outline();
  add(`o_${d.id}`, p);
  if (SNOWY.has(d.id)) {
    const s = new Px(w, h).blit(p, 0, 0), top = d.id === 'pine' ? 3 : 5;
    for (let x = 0; x < w; x++) { let y = 0; while (y < h && s.get(x, y) < 0) y++; for (let k = 1; k <= top + (x % 5 === 0 ? 2 : 0); k++) if (s.get(x, y + k) >= 0 && y + k < h - 4) s.set(x, y + k, k < 4 ? 0xf4f8fc : 0xc8d8e8); if (d.id === 'pine') for (let k = 12; k < h - 12; k += 10) if (s.get(x, k + (x % 3)) >= 0) s.set(x, k + (x % 3), 0xe4eef8).set(x, k + 1 + (x % 3), 0xe4eef8); }
    add(`o_${d.id}_snow`, s);
  }
  if (!d.hp || d.bridge) continue;
  // Ruin: a charred, ragged remainder of the original plus its own debris.
  const q = new Px(w, h), keep = d.h * 32 * (d.w * d.h > 1 ? 0.42 : 0.28);
  let cut = keep;
  for (let x = 0; x < w; x++) { cut = Math.max(keep * 0.35, Math.min(keep * 1.3, cut + r.range(-3.4, 3.4))); for (let y = Math.floor(h - cut); y < h; y++) { const c = p.get(x, y); if (c >= 0) q.set(x, y, mix(c, 0x241c1c, 0.45 + (r.chance(0.2) ? 0.2 : 0))); } }
  for (let i = 0; i < d.w * d.h * 12; i++) { const c = { wood: 0x7c5430, stone: 0x8c8880, metal: 0x585c64, leaf: 0x5c6c38, sand: 0xc0a470 }[d.debris]; q.rect(r.int(3, w - 6), h - r.int(3, Math.max(5, d.h * 18)), r.int(2, 5), r.int(1, 3), r.pick([c, dark(c), dark(c, 0.5), 0x2c2424])); }
  add(`x_${d.id}`, q.outline());
}

// Bridge parts. Planks lie across the direction of travel; rails follow it. "e" runs east-west, "n" north-south.
for (const broken of [0, 1]) {
  const B = 0x9c7448, e = new Px(32, 32), r = R();
  e.rect(0, 0, 32, 32, 0x2c2018);
  for (let x = 0; x < 32; x += 4) { const c = r.pick([B, light(B, 0.08), dark(B, 0.1), dark(B, 0.05)]), a = r.int(0, 1), b = r.int(0, 1); e.rect(x, a, 3, 32 - a - b, c).rect(x, a, 1, 32 - a - b, light(c, 0.16)); for (const y of [3, 28]) e.set(x + 1, y, 0x40301f); if (r.chance(0.35)) e.rect(x + 1, r.int(6, 22), 1, r.int(2, 5), dark(c, 0.25)); if (broken && x === 16) e.rect(x, 0, 3, 12, 0x2c2018); }
  add(`bridge_e${broken}`, e);
  const n = new Px(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) n.set(y, x, e.get(x, y)); add(`bridge_n${broken}`, n);
}
add('rail_e', new Px(32, 15).rect(0, 3, 32, 2, 0xb48854).rect(0, 3, 32, 1, 0xd0a870).rect(0, 8, 32, 1, 0x8c6438).rect(2, 0, 4, 13, 0x8c6438).rect(2, 0, 2, 13, 0xac8050).rect(18, 0, 4, 13, 0x8c6438).rect(18, 0, 2, 13, 0xac8050).rect(0, 13, 32, 2, 0x4c3420));
add('rail_n', new Px(5, 38).rect(0, 4, 4, 34, 0xac8050).rect(0, 4, 1, 34, 0xd0a870).rect(3, 4, 1, 34, 0x6c4c2c).rect(0, 0, 5, 5, 0xc09460).rect(0, 0, 5, 1, 0xdcb880).rect(0, 18, 5, 5, 0xc09460).rect(0, 18, 5, 1, 0xdcb880));
// Side of the deck with piles standing in the water, seen below east-west bridges.
add('bridge_side', new Px(32, 14).rect(0, 0, 32, 4, 0x64462c).rect(0, 0, 32, 1, 0x84603c).rect(4, 4, 4, 9, 0x503824).rect(4, 4, 1, 9, 0x745434).rect(22, 4, 4, 9, 0x503824).rect(22, 4, 1, 9, 0x745434));
add('reed', new Px(13, 18).line(3, 17, 2, 5, 0x6c8c40).line(6, 17, 6, 2, 0x84a44c).line(9, 17, 11, 6, 0x6c8c40).rect(5, 1, 2, 5, 0x7c5430).rect(1, 4, 2, 4, 0x7c5430));
add('lily', new Px(16, 10).ell(6, 4, 4.5, 2.6, 0x4c8c48).ell(5, 3.4, 2.6, 1.2, 0x68a85c).ell(12, 7, 2.6, 1.6, 0x4c8c48).rect(8, 2, 2, 2, 0xf4b8d0));
add('pebbles', new Px(12, 7).ell(3, 3.6, 2.4, 1.8, 0x8c887c).ell(2.6, 3, 1.4, 0.8, 0xb0ac9c).ell(8, 4.6, 1.6, 1.2, 0x7c786c).rect(10, 2, 1, 1, 0x9c988c));

// --- pickups -------------------------------------------------------------------------------------------------
const box = (n: string, c: C, f: (p: Px) => void): void => { const p = new Px(20, 18); p.rect(2, 5, 16, 11, c).rect(2, 5, 16, 3, light(c, 0.35)).rect(15, 8, 3, 8, dark(c)).rect(2, 15, 16, 1, dark(c, 0.4)); f(p); add(`k_${n}`, p.outline()); };
box('ammo', 0x6c7c44, (p) => { for (const x of [5, 8, 11]) p.rect(x, 9, 2, 5, 0xe8c050).rect(x, 8, 2, 1, 0xc07838); });
box('medkit', 0xf0ece0, (p) => p.rect(8, 8, 4, 7, 0xd83030).rect(6, 10, 8, 3, 0xd83030));
box('rocket', 0x9c4434, (p) => p.rect(4, 10, 9, 3, 0x708068).rect(12, 10, 3, 3, 0xd04830));
box('grenade', 0x4c7438, (p) => p.ell(6, 11, 2, 2.4, 0x88b050).ell(12, 11, 2, 2.4, 0x88b050));
box('gl', 0x5c6474, (p) => p.ell(6, 11, 2, 2, 0xe8c050).ell(12, 11, 2, 2, 0xe8c050));
box('smoke', 0x8c98a0, (p) => p.rect(5, 9, 3, 5, 0xe8f0f4).rect(11, 9, 3, 5, 0xe8f0f4));
box('mine', 0x585c44, (p) => p.ell(9, 11, 4, 2, 0x202420).set(9, 10, 0xff4030));
box('weapon', 0x4c6c8c, (p) => p.rect(4, 10, 10, 2, 0xe0e4e8).rect(6, 12, 2, 2, 0xe0e4e8));

// --- memorial hill ----------------------------------------------------------------------------------------------
// A grave is a cross earned by missions survived (six tiers) on a slab carrying the rank insignia.
const CROSS: ((p: Px) => void)[] = [
  (p) => p.rect(9, 3, 2, 12, 0x9c7444).rect(6, 6, 8, 2, 0xb08450),
  (p) => p.rect(8, 2, 4, 13, 0x8c5c34).rect(5, 5, 10, 3, 0xa87444).rect(8, 2, 1, 13, 0xc08c58).rect(5, 5, 10, 1, 0xc89460).set(9, 6, 0xf0d890).set(10, 6, 0xf0d890),
  (p) => p.rect(8, 1, 4, 14, 0xc8c8c4).rect(4, 4, 12, 4, 0xc8c8c4).rect(11, 1, 1, 14, 0x908e94).rect(4, 7, 12, 1, 0x908e94).rect(8, 1, 3, 1, 0xf0f0ec),
  (p) => { p.ell(9.5, 6, 5.6, 5.6, 0xa8a8a4); for (const [x, y] of [[7, 4], [12, 4], [7, 8], [12, 8]] as const) p.d[y * p.w + x] = -1; p.rect(8, 0, 4, 15, 0xdcdcd4).rect(3, 4, 14, 4, 0xdcdcd4).rect(11, 0, 1, 15, 0x9c9aa0).rect(3, 7, 14, 1, 0x9c9aa0).rect(9, 5, 2, 2, 0x7088a8); },
  (p) => { p.rect(8, 1, 4, 14, 0xf6f4ec).rect(3, 4, 14, 4, 0xf6f4ec).rect(7, 0, 6, 2, 0xf0c848).rect(2, 3, 2, 6, 0xf0c848).rect(16, 3, 2, 6, 0xf0c848).rect(11, 2, 1, 13, 0xc4c0c0).rect(4, 7, 12, 1, 0xc4c0c0).ell(9.5, 5.5, 1.6, 1.6, 0xf0c848).rect(6, 12, 8, 3, 0xe4e0d8); },
  (p) => { p.ell(9.5, 6, 7.4, 6.2, 0x3c8c3c).ell(9.5, 6, 5.4, 4.4, 0x2c6c34); for (const [x, y] of [[3, 3], [15, 3], [3, 9], [15, 9]] as const) p.rect(x, y, 2, 2, 0xe84848); p.rect(8, 0, 4, 15, 0xf8cc48).rect(2, 4, 16, 4, 0xf8cc48).rect(8, 0, 1, 15, 0xfff4b0).rect(2, 4, 16, 1, 0xfff4b0).rect(11, 1, 1, 14, 0xc08828).rect(2, 7, 16, 1, 0xc08828).rect(9, 5, 2, 2, 0xd83030).rect(6, 12, 8, 3, 0xf8f4ec); },
];
const SLAB = [0xa88458, 0xb08c60, 0xb4b4b0, 0xc8c8c0, 0xeceae2, 0xf8f6ee];
CROSS.forEach((cross, t) => RANKS.forEach((r, n) => {
  // Insignia as pixels: stacked chevrons, upright bars or stars.
  const chev = r.glyph === '▲', bar = r.glyph === '▮', inner = chev ? r.pips * 2 + 1 : 5, h = Math.max(7, inner + 4), p = new Px(20, 16 + h), ink = t < 2 ? 0x3c2414 : 0x2c3450;
  cross(p);
  p.rect(4, 14, 12, h, SLAB[t]!).rect(4, 14, 12, 1, light(SLAB[t]!, 0.5)).rect(15, 14, 1, h, dark(SLAB[t]!, 0.2));
  if (chev) for (let k = 0; k < r.pips; k++) { const y = 16 + k * 2; p.rect(9, y, 2, 1, ink).rect(7, y + 1, 2, 1, ink).rect(11, y + 1, 2, 1, ink); }
  if (bar) for (let k = 0; k < r.pips; k++) p.rect(10 - Math.floor((r.pips * 3 - 1) / 2) + k * 3 - (r.pips === 3 ? 0 : r.pips === 1 ? 0 : 1) + (r.pips === 2 ? 1 : 0), 16, 2, 5, ink);
  if (!chev && !bar) for (let k = 0; k < r.pips; k++) { const x = r.pips === 1 ? 10 : 7 + k * 5; p.rect(x, 16, 1, 5, ink).rect(x - 2, 17, 5, 1, ink).rect(x - 1, 18, 3, 1, ink).set(x - 1, 20, ink).set(x + 1, 20, ink); if (r.pips === 2) p.d[20 * p.w + x] = -1, p.set(x, 20, SLAB[t]!); }
  p.outline().rect(3, 14 + h, 14, 2, 0x7c5a34).rect(4, 14 + h, 4, 1, 0x986f42);
  add(`grave_${t}_${n}`, p);
}));
for (let i = 0; i < 4; i++) { const p = new Px(7, 8), c = [0xf05858, 0xf8d848, 0xf0f0f8, 0xc078e0][i]!; p.rect(3, 4, 1, 4, 0x3c7c34).rect(2, 1, 3, 3, c).set(3, 2, i === 1 ? 0xb06820 : 0xffe878).set(1, 2, c).set(5, 2, c); add(`flower${i}`, p); }
for (let i = 0; i < 2; i++) add(`tuft${i}`, new Px(11, 8).line(2, 7, 1 + i, 2, 0x4c9038).line(5, 7, 5, 0 + i, 0x78b84c).line(8, 7, 9 - i, 2, 0x5ca440));
for (let i = 0; i < 3; i++) { const p = new Px(96, 36), r = R(); const blobs = Array.from({ length: 9 }, () => [r.range(18, 78), r.range(16, 24), r.range(9, 17), r.range(7, 12)] as const); for (const [x, y, a, b] of blobs) p.ell(x, y + 2, a, b, 0xc8dcec); for (const [x, y, a, b] of blobs) p.ell(x, y, a, b * 0.85, 0xe8f2f8); for (const [x, y, a, b] of blobs) p.ell(x - 2, y - 2, a * 0.75, b * 0.6, 0xffffff); for (let y = 28; y < 36; y++) for (let x = 0; x < 96; x++) p.d[y * 96 + x] = -1; add(`cloud${i}`, p); }
{ const p = new Px(64, 76), r = R(); p.rect(28, 44, 9, 30, 0x7c5430).rect(34, 44, 3, 30, 0x5c3c24).line(30, 50, 18, 38, 0x7c5430, 3).line(34, 50, 46, 36, 0x6c4828, 3); for (let i = 0; i < 70; i++) { const a = r.range(0, 6.28), d = r.range(0, 21); p.ell(32 + Math.cos(a) * d, 28 + Math.sin(a) * d * 0.85, r.range(4, 9), r.range(4, 7), i < 24 ? 0x38742c : r.pick([0x489038, 0x5ca840, 0x80c050, 0x98cc5c])); } add('bigtree', p.outline(0x24401f)); }
// Railway station.
{ const l: Look = { coat: 0x2c3c64, legs: 0x283048, hat: 0xb03030, style: 'cap', stripe: 0xf0d050 }; add('master0', person(l, 0, 0)); add('master1', person(l, 0, 0, 'yawn')); add('master2', person(l, 0, 0, 'coffee')); add('master3', person(l, 1, 0, 'scratch')); }
CIV.forEach((l, i) => { const a = person(l, 0, 0), p = new Px(22, 28); for (let y = 0; y < 28; y++) for (let x = 0; x < 22; x++) { if (y >= 23 && a.get(x, y) >= 0) p.set(x, y, a.get(x, y)); } for (let y = 0; y < 20; y++) for (let x = 0; x < 22; x++) if (a.get(x, y) >= 0) p.set(x, y + 4, a.get(x, y)); add(`civ${i}_sit`, p); });
{ const p = new Px(92, 78); bricks(p, 4, 34, 84, 43, 0xb07058); tiles(p, 0, 10, 92, 26, 0x4c5864, 9); p.poly([[30, 34], [46, 14], [62, 34]], 0xc88c70).ell(45.5, 27, 5.5, 5.5, 0xf4f0e0).rect(45, 23, 1, 5, OUT).rect(45, 27, 4, 1, OUT); door(p, 39, 54, 14, 23, 0x3c5c4c); win(p, 12, 46, 14, 14); win(p, 66, 46, 14, 14); p.rect(6, 37, 80, 5, 0xe4d8b8).rect(6, 41, 80, 1, 0x8c8068); shade(p, 74, 2, 8, 14, 0x98604c); add('station', p.outline()); }
{ const p = new Px(88, 58); p.rect(8, 40, 3, 18, 0x50545c).rect(77, 40, 3, 18, 0x50545c).rect(1, 2, 86, 41, 0x3c4048).rect(3, 4, 82, 37, 0x14161c).rect(1, 2, 86, 1, 0x7c828c); add('board', p.outline()); }
{ const p = new Px(44, 18); p.rect(2, 3, 40, 3, 0x9c6c40).rect(2, 7, 40, 2, 0x84582f).rect(1, 11, 42, 3, 0xb08050).rect(4, 13, 2, 5, 0x3c4048).rect(38, 13, 2, 5, 0x3c4048); add('bench', p.outline()); }
{ const p = new Px(14, 50); p.rect(6, 10, 2, 39, 0x343c44).rect(4, 46, 6, 3, 0x343c44).rect(3, 2, 8, 9, 0xffe090).rect(4, 3, 3, 6, 0xfff8d0).rect(2, 0, 10, 2, 0x343c44); add('platlamp', p.outline()); }
add('bag0', new Px(11, 9).rect(1, 3, 9, 5, 0x9c5c34).rect(1, 5, 9, 1, 0x6c3c20).rect(4, 1, 3, 2, 0x4c2c18).outline());
add('bag1', new Px(10, 10).ell(4.5, 5.5, 4, 3.6, 0x6c7c50).rect(3, 1, 3, 2, 0xc0a870).outline());
{ // Steam engine, faces right.
  const p = new Px(84, 46), G = 0x345848; p.rect(4, 12, 22, 24, G).rect(2, 9, 26, 4, 0x24302c).rect(8, 16, 13, 9, 0xf0d890).rect(8, 16, 13, 2, 0xfff0c0); p.rect(26, 17, 46, 18, G).rect(26, 18, 46, 2, light(G, 0.35)).rect(26, 32, 46, 3, dark(G, 0.3)); for (const x of [36, 50, 63]) p.rect(x, 17, 2, 18, 0xd0a840);
  p.rect(62, 5, 8, 12, 0x2c3034).rect(60, 3, 12, 3, 0x40464c).ell(44, 16, 4, 4, 0xd0a840).rect(72, 18, 4, 16, 0x2c3034).rect(75, 22, 4, 5, 0xffe890).rect(2, 35, 78, 4, 0xa03028); p.poly([[76, 39], [83, 45], [72, 45]], 0x50565c);
  for (const [x, r2] of [[14, 6], [32, 6], [48, 6], [66, 4]] as const) p.ell(x, 45 - r2, r2, r2, 0x24262a).ell(x, 45 - r2, r2 - 2, r2 - 2, 0xa03028).ell(x, 45 - r2, 1, 1, 0xe0e0e0); p.rect(14, 38, 36, 2, 0xb8bcc0); add('loco', p.outline()); }
{ const p = new Px(88, 42), c = 0x7c3c34; p.rect(2, 4, 84, 28, c).rect(1, 1, 86, 4, 0x4c4844).rect(1, 1, 86, 1, 0x7c7870).rect(2, 22, 84, 2, 0xd8b868).rect(2, 30, 84, 3, dark(c, 0.4)).rect(0, 33, 88, 3, 0x2c2c30); for (const x of [8, 22, 54, 68]) p.rect(x - 1, 8, 12, 12, 0x4c2420).rect(x, 9, 10, 10, 0xf0d890).rect(x, 9, 10, 2, 0xfff0c0); p.rect(38, 7, 11, 26, dark(c, 0.3)).rect(40, 9, 7, 9, 0xf0d890).rect(46, 21, 1, 3, 0xe0c050); for (const x of [14, 24, 64, 74]) p.ell(x, 37, 4, 4, 0x24262a).ell(x, 37, 1.6, 1.6, 0x90949c); add('wagon', p.outline()); }
{ const p = new Px(36, 74); bricks(p, 6, 22, 24, 51, 0xa8a090); p.poly([[2, 22], [18, 1], [34, 22]], 0x50505c).poly([[2, 22], [18, 1], [14, 22]], 0x646470).rect(11, 27, 14, 14, 0x24242c).ell(17.5, 35, 4, 4, 0xd0a840).rect(14, 37, 8, 2, 0xd0a840).rect(17, 39, 1, 2, 0x8c6820); door(p, 13, 56, 10, 17); win(p, 15, 45, 5, 6); add('belltower', p.outline()); }
{ const p = new Px(22, 34); p.line(10, 14, 3, 33, 0x7c5430, 2).line(11, 14, 18, 33, 0x7c5430, 2).rect(10, 14, 2, 18, 0x64401f).rect(4, 3, 13, 11, 0x4c3424).rect(4, 3, 13, 2, 0x6c4c34).rect(17, 5, 3, 7, 0x2c2c34).rect(20, 6, 1, 5, 0x90c0d8).rect(0, 2, 5, 10, 0x2c2830); add('camera', p.outline()); }
for (const deep of [0, 1]) { const w = deep ? 46 : 30, h = deep ? 40 : 26, p = new Px(w, h), cx = w / 2 - 0.5, cy = h / 2 - 0.5; p.ell(cx, cy, w / 2 - 0.5, h / 2 - 0.5, 0x9c845c, 230).ell(cx, cy, w / 2 - 4, h / 2 - 4, 0x846a4c).ell(cx, cy + 1, w / 2 - 6, h / 2 - 6, 0x5c4838).ell(cx, cy - 2, w / 2 - 7, h / 2 - 8, 0x2c2420); if (deep) p.ell(cx, cy + 2, w / 2 - 12, h / 2 - 12, 0x3c3028); p.ell(cx, cy + h / 2 - 5, w / 2 - 6, 1.6, 0xb49870); add(`pit${deep + 1}`, p); }
add('shovel', new Px(7, 24).rect(3, 2, 1, 14, 0xa87c48).rect(1, 0, 5, 2, 0x8c6438).rect(1, 15, 5, 7, 0xa8b0b8).rect(2, 22, 3, 1, 0xd0d8e0).outline());
for (let f = 0; f < 2; f++) add(`candle${f}`, new Px(5, 9).rect(1, 5, 3, 4, 0xf4ecd8).rect(2, 2 - f, 1, 3 + f, 0xffa030).rect(1 + f, 3, 2, 1, 0xffe070));
add('sun', new Px(36, 36).ell(17.5, 17.5, 17, 17, 0xffffff, 60).ell(17.5, 17.5, 13, 13, 0xffffff));
for (let f = 0; f < 3; f++) { const p = new Px(34, 64); p.rect(2, 0, 3, 64, 0xd8d8d8).rect(4, 0, 1, 64, 0xa0a0a8).ell(3, 1, 2, 2, 0xf0d050); for (let x = 0; x < 27; x++) { const o = Math.round(Math.sin(x / 4 + f * 2.1) * 1.6); p.rect(6 + x, 4 + o, 1, 6, 0x4f86c6).rect(6 + x, 10 + o, 1, 5, 0xf4f0e0).rect(6 + x, 15 + o, 1, 6, 0x4f86c6); } add(`flag${f}`, p); }
add('bird0', new Px(9, 5).line(0, 0, 4, 3, 0x384858).line(4, 3, 8, 0, 0x384858)); add('bird1', new Px(9, 5).line(0, 3, 4, 2, 0x384858).line(4, 2, 8, 3, 0x384858));
add('dot', new Px(2, 2).rect(0, 0, 2, 2, 0xffffff));

/**
 * Finish: light from the upper left. Black outlines become a dark shade of the colour they enclose (thinner on the lit side),
 * surfaces get a lit edge, a cool shaded edge, a soft fall-off towards the ground and dithering between the steps.
 */
function finish(p: Px, strength: number): void {
  const d = p.d.slice(), W = p.w, H = p.h, at = (x: number, y: number): C => (x < 0 || y < 0 || x >= W || y >= H ? -1 : d[y * W + x]!);
  const solid = (x: number, y: number): boolean => { const c = at(x, y); return c >= 0 && c !== OUT; };
  let top = H, bottom = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (solid(x, y)) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  const cool = (c: C, k: number): C => mix(c, 0x1c2048, k), warm = (c: C, k: number): C => mix(c, 0xfff0c4, k);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = at(x, y), i = y * W + x;
    if (c < 0) continue;
    if (c === OUT) {
      const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(x + a!, y + b!) < 0);
      if (!rim) continue; // eyes, windows and details stay crisp
      const near = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].filter(([a, b]) => solid(x + a!, y + b!)).map(([a, b]) => at(x + a!, y + b!));
      if (!near.length) continue;
      const lit = solid(x + 1, y) || solid(x, y + 1), shade = solid(x - 1, y) || solid(x, y - 1);
      p.d[i] = mix(near[0]!, 0x10122a, lit && !shade ? 0.6 : 0.78);
      continue;
    }
    const edge = (dx: number, dy: number): number => { for (let k = 1; k <= 3; k++) if (!solid(x + dx * k, y + dy * k)) return k; return 4; };
    const a = Math.min(edge(-1, 0), edge(0, -1)), b = Math.min(edge(1, 0), edge(0, 1)), low = bottom > top ? (y - top) / (bottom - top) : 0, dither = (x + y) % 2;
    let k = (a === 1 ? 0.26 : a === 2 && dither ? 0.12 : 0) - (b === 1 ? 0.28 : b === 2 && dither ? 0.14 : b === 2 ? 0.06 : 0);
    k += 0.07 - low * 0.2 + (low > 0.8 && dither ? -0.05 : 0);
    k *= strength;
    p.d[i] = k > 0 ? warm(c, Math.min(0.4, k)) : cool(c, Math.min(0.45, -k));
  }
}
for (const [n, p] of sprites) {
  if (/^(player|enemy|gunner|grenadier|sniper|rocketeer|officer|prisoner|digger|civ|master|v_|t_|w_|k_|skel|bones|camera|p_rocket)/.test(n)) finish(p, 0.85);
  else if (/^(o_(?!bridge)|station|belltower|loco|wagon|board|bench|platlamp|bigtree|grave_|rail_|wreck)/.test(n)) finish(p, 0.7);
}
for (const [n, p] of sprites) if (/^(o_|x_|bigtree|flower|tuft|cloud|station|bench|bag|belltower|loco|wagon|flag|deb_|pit|bridge_|rail_|reed|lily|pebbles)/.test(n)) for (let i = 0; i < p.d.length; i++) if (p.d[i]! >= 0) p.d[i] = grade(p.d[i]!);

// --- pack and write -----------------------------------------------------------------------------------------------
const W = 1024, order = [...sprites].sort((a, b) => b[1].h - a[1].h);
const frames: Record<string, unknown> = {}, pos: [Px, number, number][] = [];
let x = 1, y = 1, row = 0;
for (const [n, p] of order) {
  if (frames[n]) throw new Error(`duplicate sprite ${n}`);
  if (x + p.w + 1 > W) { x = 1; y += row + 2; row = 0; }
  pos.push([p, x, y]);
  frames[n] = { frame: { x, y, w: p.w, h: p.h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: p.w, h: p.h }, sourceSize: { w: p.w, h: p.h } };
  x += p.w + 2; row = Math.max(row, p.h);
}
const H = y + row + 1;
const png = (W: number, H: number, pos: [Px, number, number][]): Buffer => {
const raw = Buffer.alloc((W * 4 + 1) * H);
for (const [p, ox, oy] of pos) for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const c = p.get(i, j); if (c < 0) continue; const o = (oy + j) * (W * 4 + 1) + 1 + (ox + i) * 4; raw[o] = c >> 16; raw[o + 1] = (c >> 8) & 255; raw[o + 2] = c & 255; raw[o + 3] = p.a[j * p.w + i]!; }
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (t: string, d: Buffer): Buffer => { const b = Buffer.concat([Buffer.from(t, 'latin1'), d]); let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255]! ^ (c >>> 8); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4); return o; };
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 6, 0, 0, 0], 8);
return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
};
writeFileSync('public/assets/atlas.png', png(W, H, pos));
{
  const s = new Px(32, 32).rect(0, 0, 32, 32, 0x74c0ec).ell(16, 36, 24, 20, 0x80b84c).ell(16, 38, 24, 20, 0x6ca844), g = sprites.find(([n]) => n === 'grave_2_4')![1], q = sprites.find(([n]) => n === 'player_1_0')![1], big = new Px(256, 256);
  s.blit(g, 13, 4).blit(q, 1, 3);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) big.set(i, j, s.get(i >> 3, j >> 3));
  writeFileSync('electron/icon.png', png(256, 256, [[big, 0, 0]]));
}
writeFileSync('public/assets/atlas.json', JSON.stringify({ frames, meta: { image: 'atlas.png', size: { w: W, h: H }, scale: '1' } }));
console.log(`${sprites.length} sprites, atlas ${W}x${H}`);
