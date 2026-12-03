import Phaser from 'phaser';
import { audio } from '../audio/audio.ts';
import { PHOTO_LINES } from '../data/text.ts';
import { lightTextures } from '../rendering/lighting.ts';
import { grade } from '../rendering/grade.ts';
import { Rng } from '../sim/rng.ts';
import { app } from '../ui/app.ts';

const VW = 480, VH = 270, SQUAD = 10;
type Img = Phaser.GameObjects.Image;
interface Poser { s: Img; x: number; y: number; alive: boolean; arrive: number }

/**
 * Title screen: the company photograph. A cheerful painted backdrop in the middle of a battlefield, and after
 * every flash the rank and file is one man shorter.
 */
export class TitleScene extends Phaser.Scene {
  private posers: Poser[] = []; private smoke: Img[] = []; private photographer!: Img; private bubble!: Phaser.GameObjects.Text; private plate!: Phaser.GameObjects.Text; private flash!: Phaser.GameObjects.Rectangle;
  private next = 0; private take = 1; private line = -1; private rng = new Rng(1914);

  constructor() { super('title'); }
  create(): void {
    this.posers = []; this.smoke = []; this.take = 1; this.line = -1;
    if (!this.textures.exists('titlebg')) this.textures.addCanvas('titlebg', this.paint());
    this.add.image(0, 0, 'titlebg').setOrigin(0);
    for (const [x, y, s] of [[36, 150, 1], [446, 144, 1.2], [412, 158, 0.8]] as const) for (let i = 0; i < 4; i++) this.smoke.push(this.add.image(x, y, 'atlas', 'puff').setData({ x, y, s, k: i / 4 }).setTint(0x605c64).setDepth(1));
    this.add.image(418, 196, 'atlas', 'x_house').setOrigin(0.5, 1).setDepth(2);
    this.add.image(52, 214, 'atlas', 'wreck').setScale(1.2).setDepth(2);
    this.bench(198);
    // Back row stands on the bench, front row in front of it: rank and file.
    for (let i = 0; i < SQUAD; i++) {
      const back = i < 5, x = 160 + (i % 5) * 40, y = back ? 193 : 236;
      this.posers.push({ s: this.add.image(x, y, 'atlas', 'player_0_0').setOrigin(0.5, 0.93).setScale(2).setDepth(y), x, y, alive: true, arrive: 0 });
    }
    this.add.image(84, 262, 'atlas', 'camera').setOrigin(0.5, 1).setScale(2).setDepth(300);
    this.photographer = this.add.image(50, 262, 'atlas', 'civ6_2_0').setOrigin(0.5, 0.93).setScale(2).setDepth(299);
    const font = '"Trebuchet MS", sans-serif';
    this.bubble = this.add.text(14, 190, '', { fontFamily: font, fontStyle: 'bold', fontSize: '8px', color: '#2c2024', backgroundColor: '#fff4dc', padding: { x: 5, y: 4 }, wordWrap: { width: 110 }, resolution: 5 }).setOrigin(0, 1).setDepth(400);
    this.plate = this.add.text(240, 246, '', { fontFamily: '"Courier New", monospace', fontStyle: 'bold', fontSize: '7px', color: '#2c2024', backgroundColor: '#d8c8a0', padding: { x: 6, y: 2 }, resolution: 5 }).setOrigin(0.5).setDepth(310);
    lightTextures(this.textures);
    for (const [x, y, r, c, a] of [[30, 168, 70, 0xff8040, 0.32], [440, 166, 84, 0xff8040, 0.36], [240, 120, 150, 0xfff0c0, 0.14]] as const) { const g = this.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(c).setScale(r / 64).setAlpha(a).setDepth(1); this.tweens.add({ targets: g, alpha: a * 0.7, duration: 260 + r * 3, yoyo: true, repeat: -1 }); }
    this.flash = this.add.rectangle(0, 0, VW, VH, 0xffffff, 1).setOrigin(0).setDepth(900).setAlpha(0);
    this.next = this.time.now + 5200;
    this.say(); this.caption();
    const fit = (): void => { const { width: w, height: h } = this.scale, z = Math.max(w / VW, h / VH); this.cameras.main.setZoom(z).centerOn(VW / 2, VH - h / z / 2).setBackgroundColor('#2c3444'); };
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    audio.setSong(''); audio.track(true);
    app.titleMenu();
  }
  get left(): number { return this.posers.filter((p) => p.alive).length; }
  private say(): void { this.line = (this.line + 1) % PHOTO_LINES.length; this.bubble.setText(PHOTO_LINES[this.line]!); }
  private caption(): void { this.plate.setText(`COMPANY PHOTO  TAKE ${this.take}  PRESENT ${this.left}/${SQUAD}`); }
  private bench(y: number): void { const g = this.add.graphics().setDepth(y - 3); g.fillStyle(0x6c4c30).fillRect(138, y - 4, 204, 6).fillStyle(0x8c6844).fillRect(138, y - 4, 204, 2).fillStyle(0x4c3420); for (const x of [146, 238, 328]) g.fillRect(x, y + 2, 6, 22); }

  /** Click. One fewer. When nobody is left, fresh faces march in. */
  shoot(): void {
    const alive = this.posers.filter((p) => p.alive && !p.arrive);
    this.take++;
    audio.play('sniper', 0.35); audio.play('stamp', 0.4);
    this.flash.setAlpha(0.95);
    this.tweens.add({ targets: this.flash, alpha: 0, duration: 420 });
    if (alive.length) {
      const p = this.rng.pick(alive);
      p.alive = false;
      p.s.setFrame(`grave_${this.rng.int(0, 2)}_${this.rng.int(0, 4)}`).setOrigin(0.5, 1).setScale(1.5).setRotation(0);
      const hat = this.add.image(p.x, p.y - 40, 'atlas', 'player_hat').setScale(2).setDepth(p.y + 40);
      this.tweens.add({ targets: hat, x: p.x + this.rng.range(-50, 50), rotation: 7, duration: 1100 });
      this.tweens.add({ targets: hat, y: p.y - 78, duration: 400, ease: 'Quad.Out', yoyo: true, onComplete: () => this.tweens.add({ targets: hat, y: 262, duration: 320, ease: 'Quad.In', onComplete: () => this.tweens.add({ targets: hat, alpha: 0, delay: 2500, duration: 500, onComplete: () => hat.destroy() }) }) });
    } else for (const [i, p] of this.posers.entries()) { p.alive = true; p.arrive = 1; p.s.setOrigin(0.5, 0.93).setScale(2).setPosition(VW + 30 + i * 24, p.y); }
    this.say(); this.caption();
  }
  override update(time: number, ms: number): void {
    const dt = Math.min(0.05, ms / 1000), t = time / 1000;
    for (const s of this.smoke) { const d = s.data.getAll() as { x: number; y: number; s: number; k: number }, k = (t * 0.12 + d.k) % 1; s.setPosition(d.x + k * 34 + Math.sin(t + d.k * 9) * 3, d.y - k * 90).setScale((0.8 + k * 2.4) * d.s).setAlpha((1 - k) * 0.55); }
    for (const [i, p] of this.posers.entries()) {
      if (p.arrive) { p.s.x = Math.max(p.x, p.s.x - dt * 120); p.s.setFrame(`player_2_${Math.floor(t * 8 + i) % 4}`).setFlipX(true); if (p.s.x <= p.x) { p.arrive = 0; p.s.setFrame('player_0_0').setFlipX(false); } continue; }
      // Trying hard to stand still; the survivors glance at the gaps.
      if (p.alive) { const gap = this.posers[i % 5 ? i - 1 : i + 1]!; p.s.setFrame(!gap.alive && Math.floor(t / 1.7 + i) % 3 === 0 ? 'player_1_0' : 'player_0_0').setFlipX(i % 5 > 0).setY(p.y + (Math.sin(t * 2 + i * 1.7) > 0.93 ? -1 : 0)); }
    }
    this.photographer.setFrame(Math.floor(t * 1.5) % 5 ? 'civ6_2_0' : 'civ6_2_1');
    if (time > this.next) { this.next = time + 4300; this.shoot(); }
  }
  private paint(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = VW; cv.height = VH;
    const g = cv.getContext('2d')!, r = new Rng(44), px = (x: number, y: number, c: string, w = 1, h = 1): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const sky = ['#3c4458', '#4c5064', '#605c6c', '#7c6c70', '#9c7c70', '#b88c6c'];
    for (let y = 0; y < 190; y++) for (let x = 0; x < VW; x++) px(x, y, sky[Math.min(5, Math.floor(y / 30 + ((x + y) % 2) * 0.35 + ((x * 3 + y * 5) % 4) * 0.08))]!);
    for (let x = 0; x < VW; x++) { const h = 150 + Math.sin(x / 31) * 9 + Math.sin(x / 9) * 3; px(x, h, '#50505c', 1, 60); }
    // Stumps and wire on the horizon.
    for (const x of [14, 92, 112, 372, 462]) { px(x, 140, '#34303c', 3, 34); px(x - 5, 148, '#34303c', 6, 2); px(x + 2, 144, '#34303c', 7, 2); }
    for (let y = 172; y < VH; y++) for (let x = 0; x < VW; x++) { const n = r.next() + Math.sin(x / 17 + y / 6) * 0.15; px(x, y, n > 0.85 ? '#8c7454' : n < 0.2 ? '#604c38' : '#745c44'); }
    for (const [x, y, w] of [[110, 250, 26], [392, 226, 34], [448, 252, 22], [20, 238, 20]] as const) { g.fillStyle = '#3c3028'; g.beginPath(); g.ellipse(x, y, w, w * 0.34, 0, 0, 7); g.fill(); g.fillStyle = '#4c6474'; g.beginPath(); g.ellipse(x, y + 2, w * 0.7, w * 0.2, 0, 0, 7); g.fill(); }
    const im = g.getImageData(0, 0, VW, VH), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const c = grade((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!); d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; }
    g.putImageData(im, 0, 0);
    // The photographer's backdrop keeps its full, dishonest colours.
    px(116, 84, '#5c4028', 5, 132); px(359, 84, '#5c4028', 5, 132); px(112, 82, '#7c5838', 256, 5);
    for (let y = 87; y < 206; y++) for (let x = 121; x < 359; x++) px(x, y, y > 168 - Math.sin((x - 120) / 76) * 22 ? (r.chance(0.12) ? '#a4dc6c' : '#84c850') : y < 112 ? '#70c4f4' : '#98d8f8');
    for (let x = 121; x < 359; x++) px(x, 205 + Math.round(Math.sin(x / 7)), '#e8e4d8', 1, 3);
    g.fillStyle = '#ffe05c'; g.beginPath(); g.arc(322, 112, 15, 0, 7); g.fill();
    for (let a = 0; a < 6.2; a += 0.785) px(322 + Math.cos(a) * 21 - 1, 112 + Math.sin(a) * 21 - 1, '#ffe05c', 3, 3);
    px(316, 107, '#8c5c18', 2, 4); px(326, 107, '#8c5c18', 2, 4); px(315, 115, '#8c5c18', 2, 2); px(317, 117, '#8c5c18', 10, 2); px(327, 115, '#8c5c18', 2, 2);
    for (const [x, y] of [[146, 104], [206, 98], [262, 110]] as const) { px(x, y, '#ffffff', 26, 7); px(x + 5, y - 4, '#ffffff', 14, 5); }
    for (let i = 0; i < 26; i++) { const x = r.int(126, 352), y = r.int(178, 200); px(x, y, r.pick(['#f05858', '#f8d848', '#ffffff']), 3, 3); }
    // A bullet-riddled patch lets reality through.
    for (const [x, y, w] of [[174, 130, 4], [182, 124, 3], [240, 140, 5], [294, 134, 3], [342, 150, 6], [134, 150, 4]] as const) { px(x - 1, y - 1, '#d8d0bc', w + 2, w + 2); px(x, y, '#504c58', w, w); }
    return cv;
  }
}
