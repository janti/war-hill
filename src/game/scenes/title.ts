import Phaser from 'phaser';
import { audio } from '../audio/audio.ts';
import { PHOTO_LINES } from '../data/text.ts';
import { paintTitle } from '../rendering/backdrops.ts';
import { lightTextures, SHADOW_ANGLE } from '../rendering/lighting.ts';
import { Rng } from '../sim/rng.ts';
import { app } from '../ui/app.ts';

const VW = 480, VH = 270, SQUAD = 10;
type Img = Phaser.GameObjects.Image;
interface Poser { s: Img; sh: Img; x: number; y: number; alive: boolean; arrive: number }

/**
 * Title screen: the company photograph. A cheerful painted backdrop in the middle of a battlefield, and after
 * every flash the rank and file is one man shorter.
 */
export class TitleScene extends Phaser.Scene {
  private posers: Poser[] = []; private smoke: Img[] = []; private photographer!: Img; private bubble!: Phaser.GameObjects.Text; private plate!: Phaser.GameObjects.Text; private flash!: Phaser.GameObjects.Rectangle;
  private guns!: Img; private embers: Img[] = []; private next = 0; private take = 1; private line = -1; private rng = new Rng(1914);

  constructor() { super('title'); }
  create(): void {
    this.posers = []; this.smoke = []; this.take = 1; this.line = -1;
    if (!this.textures.exists('titlebg')) this.textures.addCanvas('titlebg', paintTitle());
    this.add.image(0, 0, 'titlebg').setOrigin(0);
    for (const [x, y, s] of [[36, 150, 1], [446, 144, 1.2], [412, 158, 0.8]] as const) for (let i = 0; i < 4; i++) this.smoke.push(this.add.image(x, y, 'atlas', 'puff').setData({ x, y, s, k: i / 4 }).setTint(0x605c64).setDepth(1));
    this.add.image(418, 196, 'atlas', 'x_house').setOrigin(0.5, 1).setDepth(2);
    this.add.image(52, 214, 'atlas', 'wreck').setScale(1.2).setDepth(2);
    this.bench(198);
    // Back row stands on the bench, front row in front of it: rank and file.
    for (let i = 0; i < SQUAD; i++) {
      const back = i < 5, x = 160 + (i % 5) * 40, y = back ? 193 : 236;
      this.posers.push({ sh: this.add.image(x, y, 'atlas', 'player_0_0').setOrigin(0.5, 0.93).setTintFill(0x0c1028).setAlpha(0.3).setRotation(SHADOW_ANGLE).setScale(2, 1.2).setDepth(back ? 190 : 212), s: this.add.image(x, y, 'atlas', 'player_0_0').setOrigin(0.5, 0.93).setScale(2).setDepth(y), x, y, alive: true, arrive: 0 });
    }
    this.add.image(84, 262, 'atlas', 'camera').setOrigin(0.5, 1).setScale(2).setDepth(300);
    this.photographer = this.add.image(50, 262, 'atlas', 'civ6_2_0').setOrigin(0.5, 0.93).setScale(2).setDepth(299);
    const font = '"Trebuchet MS", sans-serif';
    this.bubble = this.add.text(14, 190, '', { fontFamily: font, fontStyle: 'bold', fontSize: '8px', color: '#2c2024', backgroundColor: '#fff4dc', padding: { x: 5, y: 4 }, wordWrap: { width: 110 }, resolution: 5 }).setOrigin(0, 1).setDepth(400);
    this.plate = this.add.text(240, 246, '', { fontFamily: '"Courier New", monospace', fontStyle: 'bold', fontSize: '7px', color: '#2c2024', backgroundColor: '#d8c8a0', padding: { x: 6, y: 2 }, resolution: 5 }).setOrigin(0.5).setDepth(310);
    lightTextures(this.textures);
    for (const [x, y, r, c, a] of [[30, 168, 70, 0xff8040, 0.32], [440, 166, 84, 0xff8040, 0.36], [240, 120, 150, 0xfff0c0, 0.14]] as const) { const g = this.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(c).setScale(r / 64).setAlpha(a).setDepth(1); this.tweens.add({ targets: g, alpha: a * 0.7, duration: 260 + r * 3, yoyo: true, repeat: -1 }); }
    // Searchlights sweep away from the cloth, guns flicker on the horizon, embers drift over everything.
    for (const [x, dir] of [[72, -1], [408, 1]] as const) { const l = this.add.triangle(x, 168, 0, 0, -16, -240, 16, -240, 0xe8f0ff).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.11).setDepth(1).setRotation(dir * 0.12); this.tweens.add({ targets: l, rotation: dir * 0.62, duration: 5200 + x * 6, yoyo: true, repeat: -1, ease: 'Sine.InOut' }); }
    this.guns = this.add.image(0, 170, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd090).setAlpha(0).setDepth(1);
    this.embers = Array.from({ length: 34 }, (_, i) => this.add.image(Math.random() * VW, Math.random() * VH, 'atlas', 'dot').setTint(i % 3 ? 0xff9048 : 0xffd080).setScale(0.35 + (i % 3) * 0.12).setBlendMode(Phaser.BlendModes.ADD).setDepth(i % 4 ? 2 : 500));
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
  private bench(y: number): void { const g = this.add.graphics().setDepth(y - 3); g.fillStyle(0x0c1028, 0.3).fillRect(146, y + 20, 210, 5).fillStyle(0x7c5838).fillRect(138, y - 4, 204, 6).fillStyle(0xb48858).fillRect(138, y - 4, 204, 1).fillStyle(0x4c3020).fillRect(138, y + 1, 204, 1); for (let x = 150; x < 340; x += 23) g.fillRect(x, y - 2, 9, 1); g.fillStyle(0x54381f); for (const x of [146, 238, 328]) g.fillRect(x, y + 2, 6, 22); }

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
    if (Math.random() < dt * 0.9) this.guns.setPosition(Math.random() < 0.5 ? Math.random() * 100 : 380 + Math.random() * 100, 168).setScale(0.6 + Math.random() * 0.7).setAlpha(0.55);
    this.guns.alpha *= Math.exp(-dt * 7);
    for (const [i, e] of this.embers.entries()) { e.x += dt * (9 + (i % 5) * 3); e.y -= dt * (7 + (i % 7) * 3) + Math.sin(t * 2 + i) * 0.08; e.setAlpha(0.45 + Math.sin(t * 5 + i * 2) * 0.4); if (e.y < 0 || e.x > VW) e.setPosition(Math.random() * VW * 0.9, VH * (0.6 + Math.random() * 0.4)); }
    for (const p of this.posers) p.sh.setFrame(p.s.frame.name).setFlipX(p.s.flipX).setPosition(p.s.x, p.y).setScale(p.s.scaleX, p.s.scaleY * 0.6).setOrigin(0.5, p.s.originY);
    for (const [i, p] of this.posers.entries()) {
      if (p.arrive) { p.s.x = Math.max(p.x, p.s.x - dt * 120); p.s.setFrame(`player_2_${Math.floor(t * 8 + i) % 4}`).setFlipX(true); if (p.s.x <= p.x) { p.arrive = 0; p.s.setFrame('player_0_0').setFlipX(false); } continue; }
      // Trying hard to stand still; the survivors glance at the gaps.
      if (p.alive) { const gap = this.posers[i % 5 ? i - 1 : i + 1]!; p.s.setFrame(!gap.alive && Math.floor(t / 1.7 + i) % 3 === 0 ? 'player_1_0' : 'player_0_0').setFlipX(i % 5 > 0).setY(p.y + (Math.sin(t * 2 + i * 1.7) > 0.93 ? -1 : 0)); }
    }
    this.photographer.setFrame(Math.floor(t * 1.5) % 5 ? 'civ6_2_0' : 'civ6_2_1');
    if (time > this.next) { this.next = time + 4300; this.shoot(); }
  }
}
