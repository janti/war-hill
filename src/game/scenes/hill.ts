import Phaser from 'phaser';
import { fallen, rankName } from '../campaign.ts';
import { graveFrame, graveSlots, hillTop } from '../graves.ts';
import { grade } from '../rendering/grade.ts';
import { Rng } from '../sim/rng.ts';
import { audio } from '../audio/audio.ts';
import { app } from '../ui/app.ts';

const VW = 480, VH = 270, ROAD = 246, DESK = 190, GAP = 15.5, FIRST = DESK + 42;
type Mood = 'stand' | 'walk' | 'yawn' | 'scratch' | 'coffee' | 'helmet' | 'look' | 'stumble' | 'push' | 'aside';
interface Recruit { s: Phaser.GameObjects.Image; sh: Phaser.GameObjects.Image; civ: number; x: number; slot: number; mood: Mood; t: number; lane: number }
interface Leaver { s: Phaser.GameObjects.Image; sh: Phaser.GameObjects.Image; civ: number; x: number; wait: number }

/** The main menu: cemetery above, recruitment queue below, both drawn from campaign data. */
export class HillScene extends Phaser.Scene {
  private queue: Recruit[] = []; private leavers: Leaver[] = []; private graves = new Map<number, Phaser.GameObjects.Image>();
  private sway: { o: Phaser.GameObjects.Image; p: number; k: number }[] = []; private clouds: Phaser.GameObjects.Image[] = []; private birds: Phaser.GameObjects.Image[] = [];
  private clerk!: Phaser.GameObjects.Image; private flag!: Phaser.GameObjects.Image; private rng = new Rng(7); private shown = -1; private label!: Phaser.GameObjects.Text; private clerkT = 4; private clerkF = 0;

  constructor() { super('hill'); }
  create(): void {
    this.queue = []; this.leavers = []; this.graves = new Map(); this.sway = []; this.clouds = []; this.birds = []; this.shown = -1;
    if (!this.textures.exists('hillbg')) this.textures.addCanvas('hillbg', this.paint());
    this.add.image(0, 0, 'hillbg').setOrigin(0).setDepth(-100);
    for (let i = 0; i < 6; i++) this.clouds.push(this.add.image(i * 105 + 10, 14 + ((i * 37) % 48), 'atlas', `cloud${i % 3}`).setDepth(-99 + i).setScale(0.6 + (i % 3) * 0.25).setAlpha(0.92));
    for (let i = 0; i < 3; i++) this.birds.push(this.add.image(60 + i * 14, 40 + (i % 2) * 6, 'atlas', 'bird0').setDepth(-80));
    const img = (f: string, x: number, y: number): Phaser.GameObjects.Image => this.add.image(Math.round(x), Math.round(y), 'atlas', f).setOrigin(0.5, 1).setDepth(y);
    for (const [x, s] of [[446, 1], [32, 1.1], [98, 0.75], [476, 0.8], [4, 0.8]] as const) { const t = img('bigtree', x, hillTop(x) + 22).setScale(s); this.sway.push({ o: t, p: x, k: 0.012 }); }
    this.flag = img('flag0', 290, 95);
    const r = new Rng(3);
    for (let i = 0; i < 190; i++) {
      const x = r.range(0, VW), y = r.range(hillTop(x) + 8, 222), fl = r.chance(0.35);
      this.sway.push({ o: img(fl ? `flower${r.int(0, 3)}` : `tuft${r.int(0, 1)}`, x, y).setDepth(y - 2), p: x * 0.05 + y * 0.03, k: 0.16 });
    }
    img('shadow', DESK + 8, ROAD + 5).setScale(3.4, 1.1).setDepth(ROAD - 3);
    this.clerk = img('clerk0', DESK + 6, ROAD - 7).setDepth(ROAD - 2);
    img('desk', DESK + 8, ROAD + 3).setDepth(ROAD + 1);
    const sign = img('sign', DESK - 52, ROAD - 12).setDepth(ROAD - 12);
    this.add.text(sign.x, sign.y - 33, 'JOIN TODAY!\nFREE HELMET*', { fontFamily: 'Pixelify Sans, "Courier New", monospace', fontStyle: 'bold', fontSize: '8px', color: '#4a2c18', align: 'center', resolution: 4 }).setOrigin(0.5).setDepth(ROAD - 11);
    this.label = this.add.text(0, 0, '', { fontFamily: '"Trebuchet MS", sans-serif', fontStyle: 'bold', fontSize: '7px', color: '#fff8e4', backgroundColor: '#2c2024', align: 'center', padding: { x: 3, y: 2 }, resolution: 4 }).setOrigin(0.5, 1).setDepth(900).setVisible(false);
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
  private paint(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = VW; cv.height = VH;
    const g = cv.getContext('2d')!, r = new Rng(12), px = (x: number, y: number, c: string, w = 1, h = 1): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const sky = ['#5c7c9c', '#6888a4', '#7c98ac', '#98a8b0', '#b8b4ac', '#d4b898', '#e8b880'];
    for (let y = 0; y < 200; y++) for (let x = 0; x < VW; x++) { const v = Math.min(sky.length - 1, y / 24 + ((x + y) % 2) * 0.35 + ((x * 3 + y * 5) % 4) * 0.08); px(x, y, sky[Math.floor(v)]!); }
    g.fillStyle = '#f4c888'; g.beginPath(); g.arc(420, 40, 17, 0, 7); g.fill(); g.fillStyle = '#fce0a8'; g.beginPath(); g.arc(418, 38, 13, 0, 7); g.fill();
    for (let x = 0; x < VW; x++) {
      const a = 118 + Math.sin(x / 38) * 12 + Math.sin(x / 13) * 3, b = 140 + Math.sin(x / 55 + 2) * 14;
      px(x, a, '#8cb8b4', 1, 150); px(x, b, '#6ca47c', 1, 130);
      const top = Math.floor(hillTop(x));
      for (let y = top; y < 226; y++) {
        const d = y - top, lit = (x - 290) / 220 + r.range(-0.22, 0.22) - d / 260, s = Math.sin(x / 30 + y / 11) * 0.12;
        px(x, y, d < 2 ? '#b4dc6c' : lit + s > 0.12 ? '#94c858' : lit + s > -0.3 ? '#80b84c' : lit + s > -0.75 ? '#6ca844' : '#5c983e');
      }
      for (let y = 224 + Math.round(Math.sin(x / 17) * 1.5); y < VH; y++) { const n = r.next(); px(x, y, y < 228 ? '#a07c48' : n < 0.08 ? '#b48c58' : n > 0.93 ? '#dcb880' : '#cca46c'); }
    }
    for (let i = 0; i < 60; i++) px(r.int(0, VW), r.int(232, 268), r.chance(0.5) ? '#a88450' : '#e4c490', r.int(1, 4), 1);
    const img = g.getImageData(0, 0, VW, VH), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const c = grade((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!); d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; }
    g.putImageData(img, 0, 0);
    return cv;
  }

  /** One image per dead soldier, keyed by the persistent soldier id. */
  syncGraves(first = false): void {
    const c = app.campaign, slots = graveSlots(), list = c ? fallen(c) : [], ids = new Set(list.map((s) => s.id));
    for (const [id, g] of this.graves) if (!ids.has(id)) { g.destroy(); this.graves.delete(id); }
    let delay = 500;
    for (const s of list) {
      if (this.graves.has(s.id)) continue;
      const p = slots[s.death!.order % slots.length]!, g = this.add.image(Math.round(p.x), Math.round(p.y), 'atlas', graveFrame(s)).setOrigin(0.5, 1).setDepth(p.y);
      g.setInteractive({ useHandCursor: true }).on('pointerdown', () => { audio.play('click'); app.showGrave(s.id); }).on('pointerover', () => { g.setTint(0xfff0a0); this.label.setText(`${s.name}
${rankName(s)}`).setPosition(g.x, g.y - g.height - 2).setVisible(true); }).on('pointerout', () => { g.clearTint(); this.label.setVisible(false); });
      this.graves.set(s.id, g);
      if (!first || app.freshGraves.has(s.id)) {
        g.setScale(1, 0);
        this.tweens.add({ targets: g, scaleY: 1, delay, duration: 550, ease: 'Back.Out', onStart: () => { audio.play('shovel'); for (let i = 0; i < 6; i++) { const d = this.add.image(g.x, g.y, 'atlas', 'deb_wood').setDepth(g.y + 1).setScale(0.6); this.tweens.add({ targets: d, x: g.x + (i - 2.5) * 5, y: g.y - 7 - (i % 3) * 3, alpha: 0, duration: 500, onComplete: () => d.destroy() }); } } });
        delay += 450;
      }
    }
    app.freshGraves.clear();
  }
  /** The queue length is the recruit pool; recruits taken since the last look walk off as soldiers. */
  syncQueue(first = false): void {
    const n = app.campaign?.recruits ?? 0, visible = Math.min(n, 19);
    if (!first && this.shown > n) for (let i = 0; i < Math.min(5, this.shown - n); i++) {
      const q = this.queue.shift();
      if (q) this.leavers.push({ s: q.s, sh: q.sh, civ: q.civ, x: q.x, wait: i * 0.5 });
    }
    if (n > this.shown && this.shown >= 0) { for (const q of this.queue) { q.s.destroy(); q.sh.destroy(); } this.queue = []; first = true; }
    this.shown = n;
    while (this.queue.length > visible) { const q = this.queue.pop()!; q.s.destroy(); q.sh.destroy(); }
    this.queue.forEach((q, i) => { q.slot = i; });
    while (this.queue.length < visible) {
      const i = this.queue.length, civ = this.rng.int(0, 7), x = first ? FIRST + i * GAP : VW + 20 + i * 4;
      this.queue.push({ s: this.add.image(x, ROAD, 'atlas', `civ${civ}_2_0`).setOrigin(0.5, 1).setFlipX(true), sh: this.add.image(x, ROAD, 'atlas', 'shadow').setDepth(ROAD - 4).setScale(0.8), civ, x, slot: i, mood: 'stand', t: this.rng.range(0.5, 6), lane: this.rng.range(-2.5, 2.5) });
    }
  }
  get queueInfo(): { visible: number; graves: number; total: number } { return { visible: this.queue.length, graves: this.graves.size, total: this.shown }; }

  override update(time: number, ms: number): void {
    const dt = Math.min(0.05, ms / 1000), t = time / 1000;
    for (const [i, c] of this.clouds.entries()) { c.x += dt * (2 + (i % 3) * 1.6); if (c.x > VW + 60) c.x = -60; }
    for (const [i, b] of this.birds.entries()) { b.x += dt * 14; b.y += Math.sin(t * 2 + i) * 0.06; b.setFrame(`bird${Math.floor(t * 5 + i) % 2}`); if (b.x > VW + 300) b.x = -30 - i * 14; }
    const gust = 0.6 + 0.4 * Math.sin(t * 0.4);
    for (const s of this.sway) s.o.rotation = Math.sin(t * 1.7 + s.p) * s.k * gust;
    this.flag.setFrame(`flag${Math.floor(t * 5) % 3}`);
    if ((this.clerkT -= dt) < 0) { this.clerkF = this.clerkF ? 0 : this.rng.int(1, 3); this.clerkT = this.clerkF ? 1.8 : this.rng.range(2, 6); this.clerk.setFrame(`clerk${this.clerkF}`); }
    for (const q of this.queue) this.idle(q, dt, t);
    for (const l of this.leavers) {
      if ((l.wait -= dt) > 0) continue;
      l.x -= dt * 42;
      const past = l.x < DESK - 34;
      l.s.setFrame(`${past ? 'player' : `civ${l.civ}`}_2_${Math.floor(t * 8) % 4}`).setFlipX(true).setPosition(l.x, ROAD + (l.x < DESK + 46 ? 14 : 3)).setDepth(ROAD + 14); l.sh.setPosition(l.x, l.s.y);
      if (l.x < -20) { l.s.destroy(); l.sh.destroy(); }
    }
    this.leavers = this.leavers.filter((l) => l.x >= -20);
  }
  private idle(q: Recruit, dt: number, t: number): void {
    const home = FIRST + q.slot * GAP;
    q.t -= dt;
    let frame = `civ${q.civ}_2_0`, flip = true, y = ROAD + q.lane, rot = 0, x = q.x;
    if (q.x > home + 0.5) { q.x = Math.max(home, q.x - dt * 24); q.mood = 'walk'; q.t = 0.1; } else if (q.t <= 0) {
      if (q.mood !== 'stand') { q.mood = 'stand'; q.t = this.rng.range(2, 11); } else {
        q.mood = this.rng.pick(['yawn', 'scratch', 'coffee', 'helmet', 'look', 'stumble', 'push', 'aside'] as const); q.t = { yawn: 1.3, scratch: 1.6, coffee: 2.2, helmet: 1.2, look: 2.5, stumble: 0.9, push: 0.5, aside: 2.4, walk: 1, stand: 1 }[q.mood];
        if (q.mood === 'push') { const o = this.queue[q.slot - 1]; if (o && o.mood === 'stand') { o.mood = 'stumble'; o.t = 0.8; } }
      }
    }
    switch (q.mood) {
      case 'walk': frame = `civ${q.civ}_2_${Math.floor(t * 8 + q.slot) % 4}`; break;
      case 'yawn': case 'coffee': frame = `civ${q.civ}_${q.mood}`; break;
      case 'helmet': frame = `civ${q.civ}_helmet`; y -= Math.abs(Math.sin(t * 9)); break;
      case 'scratch': frame = `civ${q.civ}_scratch`; x += Math.sin(t * 22) * 0.5; break;
      case 'look': frame = `civ${q.civ}_4_0`; break;
      case 'stumble': rot = -Math.sin((q.t / 0.9) * Math.PI) * 0.45; x -= Math.sin((q.t / 0.9) * Math.PI) * 4; break;
      case 'push': x -= Math.sin((q.t / 0.5) * Math.PI) * 5; frame = `civ${q.civ}_2_1`; break;
      case 'aside': { const k = Math.min(1, Math.min(q.t, 2.4 - q.t) * 2.2); y += k * 14; frame = k < 1 ? `civ${q.civ}_2_${Math.floor(t * 8) % 4}` : `civ${q.civ}_0_0`; flip = q.t > 1.2; break; }
      case 'stand': break;
    }
    q.s.setFrame(frame).setFlipX(flip).setPosition(x, y).setRotation(rot).setDepth(y + (q.mood === 'aside' ? 3 : 0)); q.sh.setPosition(x, y);
  }
}
