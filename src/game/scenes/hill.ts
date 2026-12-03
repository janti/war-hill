import Phaser from 'phaser';
import { audio } from '../audio/audio.ts';
import { fallen, rankName } from '../campaign.ts';
import { graveFrame, graveSlots, hasCandle, TERRACES } from '../graves.ts';
import { lightTextures } from '../rendering/lighting.ts';
import { grade } from '../rendering/grade.ts';
import { Rng } from '../sim/rng.ts';
import { app } from '../ui/app.ts';

const VW = 480, VH = 270, RAIL = 216, STOP = 400, SEATS = 9, CROWD = 36, BENCHES = [214, 296, 378] as const;
type Img = Phaser.GameObjects.Image;
type Mood = 'stand' | 'walk' | 'yawn' | 'scratch' | 'coffee' | 'helmet' | 'look' | 'stumble' | 'push' | 'aside' | 'sit' | 'sleep';
interface Recruit { s: Img; sh: Img; bag: Img | null; civ: number; x: number; y: number; hx: number; hy: number; mood: Mood; t: number; seat: boolean; flip: boolean; gone: boolean }
interface Train { parts: Img[]; x: number; v: number; phase: 'in' | 'board' | 'out'; t: number; riders: Recruit[]; puff: number }

/** Time of day and weather follow the campaign: a long evening, rain, a red sunset, snow, a storm, the night, and dawn for the last mission. */
interface MoodDef { until: number; sky: string[]; sun: number | null; weather: '' | 'rain' | 'snow'; veil: number; alpha: number; night?: boolean }
const MOODS: MoodDef[] = [
  { until: 8, sky: ['#5c7c9c', '#6888a4', '#7c98ac', '#98a8b0', '#b8b4ac', '#d4b898', '#e8b880'], sun: 0xf4c888, weather: '', veil: 0, alpha: 0 },
  { until: 11, sky: ['#5c6874', '#66727c', '#707c84', '#7c868c', '#889094', '#949a9c', '#a0a4a4'], sun: null, weather: 'rain', veil: 0x24303c, alpha: 0.16 },
  { until: 14, sky: ['#6c6c8c', '#80789a', '#9c849c', '#bc9090', '#d8a07c', '#ecb46c', '#f8cc78'], sun: 0xffdc90, weather: '', veil: 0x50280c, alpha: 0.1 },
  { until: 17, sky: ['#8c9cac', '#98a6b4', '#a4b0bc', '#b0bac4', '#bcc4cc', '#c8ced4', '#d4d8dc'], sun: null, weather: 'snow', veil: 0x8098b0, alpha: 0.13 },
  { until: 20, sky: ['#383c50', '#444860', '#545468', '#68606c', '#7c6c6c', '#947a68', '#a88460'], sun: null, weather: 'rain', veil: 0x141828, alpha: 0.28 },
  { until: 21, sky: ['#141a30', '#182038', '#1e2842', '#26324c', '#303c56', '#3c4860', '#48546a'], sun: 0xdce4f0, weather: '', veil: 0x081030, alpha: 0.42, night: true },
  { until: 99, sky: ['#5c7ca8', '#7894b8', '#98a8c0', '#bcb4bc', '#e0b8a4', '#f8c48c', '#ffdc98'], sun: 0xfff0b0, weather: '', veil: 0xffa050, alpha: 0.06 },
];
export const moodFor = (mission: number): number => MOODS.findIndex((m) => mission < m.until);

/** The main menu: terraced cemetery above, railway platform below, both drawn from campaign data. */
export class HillScene extends Phaser.Scene {
  private crowd: Recruit[] = []; private train: Train | null = null; private graves = new Map<number, Img>(); private candles = new Map<number, Img>();
  private sway: { o: Img; p: number; k: number }[] = []; private clouds: Img[] = []; private birds: Img[] = []; private weather: Img[] = []; private steam: { o: Img; t: number; max: number }[] = [];
  private master!: Img; private flag!: Img; private label!: Phaser.GameObjects.Text; private board!: Phaser.GameObjects.Text; private veil!: Phaser.GameObjects.Rectangle;
  private bg!: Img; private sun!: Img; private digger!: Img; private shovel!: Img; private dig = { x: 200, y: 119, tx: 260, ty: 119, t: 3, work: 0 }; private jobs: { x: number; y: number }[] = [];
  private rng = new Rng(7); private shown = -1; private masterT = 4; private masterF = 0; private mood = -1; private lamps: Img[] = []; private halos: Img[] = []; private sunGlow!: Img; private headlight!: Img;

  constructor() { super('hill'); }
  create(): void {
    this.crowd = []; this.train = null; this.graves = new Map(); this.candles = new Map(); this.sway = []; this.clouds = []; this.birds = []; this.weather = []; this.steam = []; this.jobs = []; this.shown = -1; this.mood = -1;
    const img = (f: string, x: number, y: number): Img => this.add.image(Math.round(x), Math.round(y), 'atlas', f).setOrigin(0.5, 1).setDepth(y);
    this.bg = this.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(-100);
    this.sun = this.add.image(300, 38, 'atlas', 'sun').setDepth(-99);
    for (let i = 0; i < 6; i++) this.clouds.push(this.add.image(i * 105 + 10, 12 + ((i * 37) % 42), 'atlas', `cloud${i % 3}`).setDepth(-98 + i).setScale(0.6 + (i % 3) * 0.25).setAlpha(0.85));
    for (let i = 0; i < 3; i++) this.birds.push(this.add.image(190 + i * 14, 40 + (i % 2) * 6, 'atlas', 'bird0').setDepth(-80));
    img('belltower', 232, 94);
    this.flag = img('flag0', 336, 92).setScale(0.75);
    for (const [x, y, s] of [[430, 126, 0.7], [466, 150, 0.8], [170, 124, 0.62], [134, 150, 0.7], [104, 176, 0.8]] as const) this.sway.push({ o: img('bigtree', x, y).setScale(s), p: x, k: 0.012 });
    const r = new Rng(3);
    for (let i = 0; i < 120; i++) {
      const t = TERRACES[r.int(0, 3)]!, x = r.range(t.x0 + 12, t.x1 - 12), y = r.range(t.top + 8, t.wall - 1);
      if (Math.abs(x - t.stairs) >= 9) this.sway.push({ o: img(r.chance(0.3) ? `flower${r.int(0, 3)}` : `tuft${r.int(0, 1)}`, x, y).setDepth(y - 2), p: x * 0.05 + y * 0.03, k: 0.16 });
    }
    img('station', 48, 228);
    img('board', 136, 226);
    this.board = this.add.text(136, 190, '', { fontFamily: '"Courier New", monospace', fontStyle: 'bold', fontSize: '6px', color: '#ffc850', resolution: 5 }).setOrigin(0.5).setDepth(227);
    for (const x of BENCHES) img('bench', x, 236);
    this.lamps = [188, 444].map((x) => img('platlamp', x, 226));
    this.master = img('master0', 178, 244);
    this.digger = img('digger_2_0', 200, 119); this.shovel = this.add.image(0, 0, 'atlas', 'shovel').setOrigin(0.5, 0.9);
    this.label = this.add.text(0, 0, '', { fontFamily: '"Trebuchet MS", sans-serif', fontStyle: 'bold', fontSize: '7px', color: '#fff8e4', backgroundColor: '#2c2024', align: 'center', padding: { x: 3, y: 2 }, resolution: 4 }).setOrigin(0.5, 1).setDepth(900).setVisible(false);
    lightTextures(this.textures);
    const glow = (x: number, y: number, r: number, c: number): Img => this.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(c).setScale(r / 64).setDepth(718);
    this.halos = [[188, 181, 34], [444, 181, 34], [24, 206, 18], [80, 206, 18], [232, 62, 14]].map(([x, y, r]) => glow(x!, y!, r!, 0xffc870));
    this.sunGlow = glow(300, 38, 72, 0xffd8a0).setDepth(-97); this.headlight = glow(-99, 0, 46, 0xfff0c0).setVisible(false);
    this.veil = this.add.rectangle(0, 0, VW, VH, 0, 0).setOrigin(0).setDepth(700);
    this.syncGraves(true);
    this.syncQueue(true);
    const fit = (): void => {
      const { width: w, height: h } = this.scale, z = Math.max(w / VW, h / VH);
      this.cameras.main.setZoom(z).centerOn(VW / 2, VH - h / z / 2).setBackgroundColor('#4c6478');
    };
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, hit: Phaser.GameObjects.GameObject[]) => { if (!hit.length) app.closeGrave(); });
    audio.setSong('hill');
  }

  private syncMood(): void {
    const n = moodFor(app.campaign?.mission ?? 0), m = MOODS[n]!;
    if (n === this.mood) return;
    this.mood = n;
    if (!this.textures.exists(`hillbg${n}`)) this.textures.addCanvas(`hillbg${n}`, this.paint(m));
    this.bg.setTexture(`hillbg${n}`);
    this.sun.setVisible(m.sun !== null).setTint(m.sun ?? 0xffffff);
    this.veil.setFillStyle(m.veil, m.alpha);
    for (const w of this.weather) w.destroy();
    const rain = m.weather === 'rain';
    this.weather = !m.weather ? [] : Array.from({ length: rain ? 110 : 90 }, (_, i) => this.add.image(Math.random() * VW, Math.random() * VH, 'atlas', 'dot').setDepth(710).setAlpha(rain ? 0.35 : 0.85).setScale(rain ? 0.25 : 0.35 + (i % 4) * 0.12, rain ? 3.2 : 0.35 + (i % 4) * 0.12).setRotation(rain ? 0.16 : 0));
    for (const s of this.sway) s.o.setTint(m.weather === 'snow' ? 0xc4d8f0 : 0xffffff);
    // Flames, lamps and the departure board shine through the night.
    for (const l of this.lamps) l.setDepth(m.night ? 715 : 226);
    this.board.setDepth(m.night ? 716 : 227);
    for (const [id, c] of this.candles) c.setDepth(m.night ? 720 : this.graves.get(id)!.depth + 0.5);
  }
  private paint(m: MoodDef): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = VW; cv.height = VH;
    const g = cv.getContext('2d')!, r = new Rng(12), snow = m.weather === 'snow', px = (x: number, y: number, c: string, w = 1, h = 1): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    for (let y = 0; y < 220; y++) for (let x = 0; x < VW; x++) { const v = Math.min(m.sky.length - 1, y / 24 + ((x + y) % 2) * 0.35 + ((x * 3 + y * 5) % 4) * 0.08); px(x, y, m.sky[Math.floor(v)]!); }
    if (m.night) for (let i = 0; i < 90; i++) px(r.int(0, VW), r.int(0, 100), r.chance(0.3) ? '#ffffff' : '#a8b4d0');
    for (let x = 0; x < VW; x++) {
      px(x, 126 + Math.sin(x / 34) * 11 + Math.sin(x / 11) * 3, snow ? '#b4c4d4' : '#7c9ca4', 1, 110);
      px(x, 152 + Math.sin(x / 47 + 2) * 12, snow ? '#ccd8e4' : '#64887c', 1, 80);
    }
    const grass = snow ? ['#ffffff', '#eef4fa', '#dce6f0', '#c8d6e6'] : ['#a8cc64', '#88b850', '#78a848', '#68983f'];
    for (const t of TERRACES) {
      for (let x = t.x0; x < t.x1; x++) for (let y = t.top; y < t.wall; y++) {
        // Rounded ends so the terraces read as a hillside, not as a staircase.
        const e = Math.min(x - t.x0, t.x1 === VW ? 99 : t.x1 - 1 - x);
        if (e < 12 && y - t.top < 12 - Math.sqrt(144 - (12 - e) ** 2)) continue;
        const n = r.next() + Math.sin(x / 23 + y / 7) * 0.2;
        px(x, y, y - t.top < 2 ? grass[0]! : n > 0.85 ? grass[1]! : n < 0.2 ? grass[3]! : grass[2]!);
      }
      // Dry-stone retaining wall.
      for (let x = t.x0 - 2; x < t.x1 + 2;) {
        const w = r.int(5, 9);
        px(x, t.wall - 1, r.pick(['#a8a498', '#989488', '#b4b0a4']), w, 6); px(x, t.wall - 1, snow ? '#ffffff' : '#c8c4b4', w, snow ? 2 : 1); px(x + w - 1, t.wall, '#68645c', 1, 5); px(x, t.wall + 4, '#68645c', w, 1);
        x += w;
      }
    }
    // A worn path winds from stair to stair, from the bell tower down to the platform.
    TERRACES.forEach((t, i) => {
      const from = i ? TERRACES[i - 1]!.stairs : 232, y = t.top + 8, dirt = (): string => (snow ? r.pick(['#c4c8c8', '#b4b8b8']) : r.chance(0.2) ? '#a89870' : '#c0ac80');
      for (let x = Math.min(from, t.stairs) - 4; x < Math.max(from, t.stairs) + 4; x++) px(x, y + Math.round(Math.sin(x / 9)), dirt(), 1, 4);
      for (let yy = y; yy < t.wall; yy++) px(t.stairs - 4, yy, dirt(), 8, 1);
      for (let k = 0; k < 4; k++) { px(t.stairs - 6, t.wall - 2 + k * 2, '#d0ccc0', 12, 1); px(t.stairs - 6, t.wall - 1 + k * 2, '#807c74', 12, 1); }
    });
    // Track bed, rails and platform.
    for (let y = 205; y < 220; y++) for (let x = 0; x < VW; x++) px(x, y, r.pick(['#6c645c', '#7c746a', '#5c564e', '#746c62']));
    for (let x = 0; x < VW; x += 9) px(x, 208, '#4c3828', 5, 9);
    for (const y of [209, 215]) { px(0, y, '#b8bcc0', VW, 1); px(0, y + 1, '#585c60', VW, 1); }
    for (let y = 219; y < VH; y++) for (let x = 0; x < VW; x++) { const row = Math.floor((y - 224) / 11), seam = y >= 224 && ((y - 224) % 11 === 0 || (x + row * 13) % 26 === 0); px(x, y, y < 221 ? '#d8d0bc' : y < 224 ? '#d8b048' : seam ? '#847c70' : r.chance(0.08) ? '#948c80' : '#a49c8e'); }
    if (snow) for (let i = 0; i < 260; i++) px(r.int(0, VW), r.int(224, 268), '#eef4fa', r.int(2, 9), 1);
    const im = g.getImageData(0, 0, VW, VH), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const c = grade((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!); d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; }
    g.putImageData(im, 0, 0);
    return cv;
  }

  /** One image per dead soldier, keyed by the persistent soldier id. */
  syncGraves(first = false): void {
    const c = app.campaign, slots = graveSlots(), list = c ? fallen(c) : [], ids = new Set(list.map((s) => s.id));
    for (const [id, g] of this.graves) if (!ids.has(id)) { g.destroy(); this.graves.delete(id); this.candles.get(id)?.destroy(); this.candles.delete(id); }
    let delay = 700;
    for (const s of list) {
      if (this.graves.has(s.id)) continue;
      const p = slots[s.death!.order % slots.length]!, g = this.add.image(Math.round(p.x), Math.round(p.y), 'atlas', graveFrame(s)).setOrigin(0.5, 1).setDepth(p.y);
      g.setInteractive({ useHandCursor: true }).on('pointerdown', () => { audio.play('click'); app.showGrave(s.id); })
        .on('pointerover', () => { g.setTint(0xfff0a0); this.label.setText(`${s.name}\n${rankName(s)}`).setPosition(g.x, g.y - g.height - 2).setVisible(true); })
        .on('pointerout', () => { g.clearTint(); this.label.setVisible(false); });
      this.graves.set(s.id, g);
      if (hasCandle(s)) this.candles.set(s.id, this.add.image(Math.round(p.x) + 7, Math.round(p.y) + 1, 'atlas', 'candle0').setOrigin(0.5, 1).setDepth(MOODS[this.mood]?.night ? 720 : p.y + 0.5));
      if (!first || app.freshGraves.has(s.id)) {
        g.setScale(1, 0);
        this.jobs.push({ x: p.x - 13, y: p.y });
        this.tweens.add({ targets: g, scaleY: 1, delay, duration: 550, ease: 'Back.Out', onStart: () => { audio.play('shovel'); for (let i = 0; i < 6; i++) { const d = this.add.image(g.x, g.y, 'atlas', 'deb_wood').setDepth(g.y + 1).setScale(0.6); this.tweens.add({ targets: d, x: g.x + (i - 2.5) * 5, y: g.y - 7 - (i % 3) * 3, alpha: 0, duration: 500, onComplete: () => d.destroy() }); } } });
        delay += 450;
      }
    }
    app.freshGraves.clear();
  }

  /** Where the n-th waiting recruit belongs: nine bench seats first, then standing room. */
  private place(n: number): { x: number; y: number; seat: boolean } {
    if (n < SEATS) return { x: BENCHES[Math.floor(n / 3)]! - 12 + (n % 3) * 12, y: 236.5, seat: true };
    const k = n - SEATS, row = Math.floor(k / 14);
    return { x: 204 + (k % 14) * 19 + (row % 2) * 9 + ((k * 7) % 5), y: 249 + row * 13 + ((k * 5) % 4), seat: false };
  }
  private remove(q: Recruit): void { q.s.destroy(); q.sh.destroy(); q.bag?.destroy(); q.gone = true; }
  /** The crowd is the recruit pool. Recruits taken since the last look leave by train. */
  syncQueue(first = false): void {
    this.syncMood();
    const n = app.campaign?.recruits ?? 0, visible = Math.min(n, CROWD);
    let riders: Recruit[] = [];
    if (n > this.shown && this.shown >= 0) { for (const q of this.crowd) this.remove(q); this.crowd = []; first = true; }
    if (!first && this.shown > n) riders = this.crowd.splice(-Math.min(5, this.shown - n, this.crowd.length));
    this.shown = n;
    while (this.crowd.length > visible) this.remove(this.crowd.pop()!);
    while (this.crowd.length < visible) {
      const i = this.crowd.length, p = this.place(i), civ = this.rng.int(0, 7), x = first ? p.x : -14 - (i % 6) * 12, y = first ? p.y : 246;
      this.crowd.push({
        s: this.add.image(x, y, 'atlas', `civ${civ}_0_0`).setOrigin(0.5, 1), sh: this.add.image(x, y, 'atlas', 'shadow').setScale(0.8), bag: !p.seat && i % 3 === 0 ? this.add.image(x, y, 'atlas', `bag${civ % 2}`).setOrigin(0.5, 1) : null,
        civ, x, y, hx: p.x, hy: p.y, mood: 'stand', t: this.rng.range(0.5, 7), seat: p.seat, flip: this.rng.chance(0.5), gone: false,
      });
    }
    if (riders.length) this.callTrain(riders);
    const c = app.campaign, row = (a: string, b: string | number): string => a + String(b).padStart(17 - a.length);
    const angry = c?.stats.complaints ?? 0;
    this.board.setText(['DEPARTURES', row('FRONT', 'ONE WAY'), row('RETURN', 'CANCELLED'), row('WAITING', n), row('FALLEN', c ? fallen(c).length : 0), ...(angry ? [row('COMPLAINTS', angry)] : [])]).setFontSize(angry ? 5.2 : 6);
  }
  get queueInfo(): { visible: number; graves: number; total: number } { return { visible: this.crowd.length, graves: this.graves.size, total: this.shown }; }

  private callTrain(riders: Recruit[]): void {
    if (this.train) { this.train.riders.push(...riders); if (this.train.phase === 'out') { this.train.phase = 'in'; this.train.x = -60; } return; }
    this.train = { parts: ['loco', 'wagon', 'wagon'].map((f) => this.add.image(-200, RAIL + 2, 'atlas', f).setOrigin(1, 1).setDepth(RAIL)), x: -10, v: 230, phase: 'in', t: 0, riders, puff: 0 };
    audio.play('whistle');
  }
  private moveTrain(dt: number): void {
    const tr = this.train;
    if (!tr) return;
    if (tr.phase === 'in') {
      tr.v = Math.max(16, Math.min(230, (STOP - tr.x) * 1.5)); tr.x = Math.min(STOP, tr.x + tr.v * dt);
      if (tr.x >= STOP) { tr.phase = 'board'; tr.t = 0; tr.v = 0; }
    } else if (tr.phase === 'board') {
      tr.t += dt;
      for (const [i, q] of tr.riders.entries()) {
        if (tr.t < i * 0.22) continue;
        const dx = STOP - 127 - q.x, dy = 222 - q.y, d = Math.hypot(dx, dy); // the door of the first wagon
        if (d < 3) { this.remove(q); continue; }
        const v = Math.min(d, dt * 85);
        q.x += (dx / d) * v; q.y += (dy / d) * v;
        q.s.setFrame(`civ${q.civ}_${Math.abs(dx) > Math.abs(dy) ? `2_${Math.floor(this.time.now / 120 + i) % 4}` : '4_0'}`).setFlipX(dx < 0).setPosition(q.x, q.y).setDepth(q.y).setRotation(0); q.sh.setPosition(q.x, q.y).setDepth(q.y - 1); q.bag?.setPosition(q.x + 8, q.y - 2).setDepth(q.y + 0.1);
      }
      tr.riders = tr.riders.filter((q) => !q.gone);
      if (!tr.riders.length && tr.t > 1.2) { tr.phase = 'out'; audio.play('whistle'); }
    } else { tr.v += dt * 95; tr.x += tr.v * dt; }
    let x = tr.x;
    for (const p of tr.parts) { p.setPosition(Math.round(x), RAIL + 2 - (tr.v > 20 && Math.floor(x / 9) % 2 ? 1 : 0)); x -= p.width - 1; }
    tr.puff -= dt * (0.5 + tr.v / 60);
    if (tr.puff < 0) { tr.puff = 0.28; this.steam.push({ o: this.add.image(tr.x - 18, RAIL - 44, 'atlas', 'puff').setDepth(RAIL + 1).setScale(0.5), t: 1.6, max: 1.6 }); if (tr.v > 8) audio.play('chuff', 0.8); }
    if (x > VW + 30) { for (const p of tr.parts) p.destroy(); this.train = null; }
  }
  /** The gravedigger: new graves first, otherwise he tidies the rows. */
  private work(dt: number): void {
    const d = this.dig, job = this.jobs[0];
    if (job) { d.tx = job.x; d.ty = job.y; }
    const dx = d.tx - d.x, dy = d.ty - d.y, far = Math.hypot(dx, dy), walking = far > 1.5;
    if (walking) { const v = Math.min(far, dt * (job ? 130 : 15)); d.x += (dx / far) * v; d.y += (dy / far) * v; } else if (job) { this.jobs.shift(); d.work = 1.6; } else if ((d.t -= dt) < 0) {
      const t = TERRACES.find((q) => d.y > q.top && d.y <= q.wall + 1) ?? TERRACES[0]!, next = this.rng.chance(0.3) ? this.rng.pick(TERRACES) : t;
      if (next !== t) { d.x = next.stairs; d.y = next.wall - 1; }
      d.tx = this.rng.range(Math.max(next.x0 + 14, 192), next.x1 - 14); d.ty = next.wall - 1; d.t = this.rng.range(3, 8); d.work = 1.2;
    }
    if (!walking) d.work = Math.max(0, d.work - dt);
    this.digger.setFrame(`digger_${walking ? 2 : 1}_${walking ? Math.floor(this.time.now / 130) % 4 : 0}`).setFlipX(walking && dx < 0).setPosition(d.x, d.y).setDepth(d.y + 0.6);
    this.shovel.setPosition(d.x + 8, d.y).setRotation(!walking && d.work > 0 ? Math.sin(this.time.now / 90) * 0.5 : 0.25).setDepth(d.y + 0.7);
  }

  override update(time: number, ms: number): void {
    const dt = Math.min(0.05, ms / 1000), t = time / 1000, snow = MOODS[this.mood]?.weather === 'snow';
    for (const [i, c] of this.clouds.entries()) { c.x += dt * (2 + (i % 3) * 1.6); if (c.x > VW + 60) c.x = -60; }
    for (const [i, b] of this.birds.entries()) { b.x += dt * 14; b.y += Math.sin(t * 2 + i) * 0.06; b.setFrame(`bird${Math.floor(t * 5 + i) % 2}`); if (b.x > VW + 300) b.x = -30 - i * 14; }
    for (const s of this.sway) s.o.rotation = Math.sin(t * 1.7 + s.p) * s.k * (0.6 + 0.4 * Math.sin(t * 0.4));
    this.flag.setFrame(`flag${Math.floor(t * 5) % 3}`);
    const dusk = this.mood === 5 ? 1 : this.mood === 4 ? 0.65 : this.mood === 1 || this.mood === 3 ? 0.35 : 0.22, lit = app.settings.modern;
    for (const [i, h] of this.halos.entries()) h.setVisible(lit).setAlpha(dusk * (0.55 + Math.sin(t * 9 + i * 4) * 0.03));
    this.sunGlow.setVisible(lit && this.sun.visible).setTint(this.sun.tintTopLeft).setAlpha(0.42);
    this.headlight.setVisible(lit && !!this.train).setPosition((this.train?.x ?? 0) + 6, RAIL - 18).setAlpha(0.25 + dusk * 0.4);
    for (const c of this.candles.values()) c.setFrame(`candle${Math.floor(t * 7 + c.x) % 2}`);
    for (const [i, w] of this.weather.entries()) { w.y += dt * (snow ? 16 + (i % 5) * 4 : 330); w.x += dt * (snow ? Math.sin(t + i) * 6 : -52); if (w.y > VH) { w.y = -6; w.x = Math.random() * (VW + 40); } }
    if ((this.masterT -= dt) < 0) { this.masterF = this.masterF ? 0 : this.rng.int(1, 3); this.masterT = this.masterF ? 1.8 : this.rng.range(2, 6); this.master.setFrame(`master${this.masterF}`); }
    for (const q of this.crowd) this.idle(q, dt, t);
    this.moveTrain(dt); this.work(dt);
    for (const s of this.steam) { s.t -= dt; s.o.y -= dt * 16; s.o.x -= dt * 9; s.o.setScale(0.5 + (1 - s.t / s.max) * 1.1).setAlpha(Math.max(0, s.t / s.max) * 0.8); if (s.t <= 0) s.o.destroy(); }
    this.steam = this.steam.filter((s) => s.t > 0);
  }
  private idle(q: Recruit, dt: number, t: number): void {
    q.t -= dt;
    let frame = `civ${q.civ}_0_0`, x = q.x, y = q.y, rot = 0, flip = q.flip;
    const dx = q.hx - q.x, dy = q.hy - q.y, far = Math.hypot(dx, dy);
    if (far > 1) { const v = Math.min(far, dt * 48); q.x += (dx / far) * v; q.y += (dy / far) * v; q.mood = 'walk'; q.t = 0.1; flip = dx < 0; } else if (q.t <= 0) {
      const rest: Mood = q.seat ? 'sit' : 'stand';
      if (q.mood !== rest) { q.mood = rest; q.t = this.rng.range(3, 14); } else {
        q.mood = q.seat ? 'sleep' : this.rng.pick(['yawn', 'scratch', 'coffee', 'helmet', 'look', 'look', 'stumble', 'push', 'aside'] as const);
        q.t = { yawn: 1.3, scratch: 1.6, coffee: 2.4, helmet: 1.2, look: 3, stumble: 0.9, push: 0.5, aside: 2.4, walk: 1, stand: 1, sit: 1, sleep: 5 }[q.mood];
        if (q.mood === 'push') { const o = this.crowd.find((c) => c !== q && c.mood === 'stand' && Math.abs(c.y - q.y) < 5 && Math.abs(c.x - q.x) < 24); if (o) { o.mood = 'stumble'; o.t = 0.8; } }
      }
    }
    switch (q.mood) {
      case 'walk': frame = `civ${q.civ}_2_${Math.floor(t * 8 + q.hx) % 4}`; break;
      case 'yawn': case 'coffee': frame = `civ${q.civ}_${q.mood}`; break;
      case 'helmet': frame = `civ${q.civ}_helmet`; y -= Math.abs(Math.sin(t * 9)); break;
      case 'scratch': frame = `civ${q.civ}_scratch`; x += Math.sin(t * 22) * 0.5; break;
      case 'look': frame = `civ${q.civ}_4_0`; break; // up at the graves
      case 'stumble': frame = `civ${q.civ}_2_0`; rot = -Math.sin((q.t / 0.9) * Math.PI) * 0.45; break;
      case 'push': x += Math.sin((q.t / 0.5) * Math.PI) * 5 * (q.flip ? -1 : 1); frame = `civ${q.civ}_2_1`; break;
      case 'aside': { const k = Math.min(1, Math.min(q.t, 2.4 - q.t) * 2.2); x += k * 8; frame = k < 1 ? `civ${q.civ}_2_${Math.floor(t * 8) % 4}` : `civ${q.civ}_0_0`; flip = q.t < 1.2; break; }
      case 'sit': frame = `civ${q.civ}_sit`; break;
      case 'sleep': frame = `civ${q.civ}_sit`; rot = Math.sin(t * 1.2 + q.hx) * 0.07 + 0.12; break;
      case 'stand': frame = `civ${q.civ}_${Math.floor(q.hx) % 3 ? 0 : 2}_0`; break;
    }
    q.s.setFrame(frame).setFlipX(flip).setPosition(x, y).setRotation(rot).setDepth(y + 0.2); q.sh.setPosition(x, y).setDepth(y - 1);
    q.bag?.setPosition(q.x + 10, q.y + 1).setDepth(q.y + 0.3);
  }
}
