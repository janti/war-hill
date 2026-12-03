import Phaser from 'phaser';

/** Light of a mission: colour the world is multiplied with, strength and length of cast shadows, drifting clouds, lantern for the squad. */
export interface Daylight { ambient: number; shadow: number; long: number; clouds: number; lantern: number }
/** Same order as the moods of the station: evening, rain, sunset, snow, storm, night, dawn. Never so dark that enemies vanish. */
export const DAYLIGHT: readonly Daylight[] = [
  { ambient: 0xfff0dc, shadow: 0.32, long: 0.78, clouds: 0.16, lantern: 0 },
  { ambient: 0xc4ccd8, shadow: 0.14, long: 0.5, clouds: 0.2, lantern: 0.1 },
  { ambient: 0xffd4ae, shadow: 0.36, long: 1.05, clouds: 0.1, lantern: 0 },
  { ambient: 0xe4ebf8, shadow: 0.18, long: 0.55, clouds: 0.12, lantern: 0 },
  { ambient: 0xa4a8c4, shadow: 0.13, long: 0.5, clouds: 0.26, lantern: 0.3 },
  { ambient: 0x7c8cc0, shadow: 0.2, long: 0.6, clouds: 0, lantern: 0.6 },
  { ambient: 0xffe0c8, shadow: 0.34, long: 0.95, clouds: 0.08, lantern: 0 },
];
/** Direction every shadow falls: to the right and slightly down, as in the painted relief. */
export const SHADOW_ANGLE = 1.12;

interface Flash { x: number; y: number; r: number; color: number; power: number; life: number; max: number }

/** Creates the soft textures once per game. */
export function lightTextures(t: Phaser.Textures.TextureManager): void {
  if (!t.exists('glow')) {
    const c = t.createCanvas('glow', 128, 128)!, g = c.getContext(), f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [[0, 1], [0.25, 0.72], [0.5, 0.34], [0.75, 0.1], [1, 0]] as const) f.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = f; g.fillRect(0, 0, 128, 128); c.refresh();
    t.get('glow').setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  if (!t.exists('cloudshade')) {
    const n = 256, c = t.createCanvas('cloudshade', n, n)!, g = c.getContext();
    // Blobs wrap around the edges, so the texture tiles.
    for (let i = 0; i < 16; i++) {
      const x = (i * 97) % n, y = (i * 151) % n, r = 34 + ((i * 29) % 40);
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { const f = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); f.addColorStop(0, 'rgba(16,20,40,0.5)'); f.addColorStop(1, 'rgba(16,20,40,0)'); g.fillStyle = f; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); }
    }
    c.refresh();
    t.get('cloudshade').setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

/**
 * One light map per frame at half world resolution: filled with the ambient colour, lights added, then multiplied over the world.
 * Bright things additionally get a faint additive glow, because a multiplied map can never be brighter than the art itself.
 */
export class Lighting {
  readonly day: Daylight; private map: Phaser.GameObjects.RenderTexture; private brush: Phaser.GameObjects.Image; private base: Phaser.GameObjects.Image; private glows: Phaser.GameObjects.Image[] = []; private used = 0; private flashes: Flash[] = []; private clouds: Phaser.GameObjects.TileSprite | null = null; private s: Phaser.Scene; private w = 0; private h = 0; private on = true; private t = 0;
  constructor(s: Phaser.Scene, day: Daylight, W: number, H: number) {
    this.s = s; this.day = day;
    lightTextures(s.textures);
    this.map = this.sheet(16, 16);
    this.brush = s.make.image({ key: 'glow', add: false }).setBlendMode(Phaser.BlendModes.ADD);
    this.base = s.make.image({ key: '__WHITE', add: false }).setOrigin(0);
    if (day.clouds) this.clouds = s.add.tileSprite(0, 0, W, H + 60, 'cloudshade').setOrigin(0).setDepth(9290).setAlpha(day.clouds).setTileScale(2.6, 2);
  }
  /** Made anew for every view size: resizing a render texture keeps its old drawing area. */
  private sheet(w: number, h: number): Phaser.GameObjects.RenderTexture {
    const m = this.s.add.renderTexture(0, 0, w, h).setOrigin(0).setDepth(9300).setBlendMode(Phaser.BlendModes.MULTIPLY).setScale(2);
    m.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return m;
  }
  /** A flash that fades: muzzle, explosion, spark shower. */
  flash(x: number, y: number, r: number, color: number, power: number, life: number): void { if (this.on && this.flashes.length < 60) this.flashes.push({ x, y, r, color, power, life, max: life }); }
  setOn(on: boolean): void { this.on = on; this.map.setVisible(on); this.clouds?.setVisible(on); if (!on) { this.flashes = []; for (const g of this.glows) g.setVisible(false); } }
  /** Start a frame; follow with light() for everything that shines steadily and end with finish(). */
  begin(dt: number, v: Phaser.Geom.Rectangle): void {
    if (!this.on) return;
    this.t += dt; this.used = 0;
    const w = Math.ceil(v.width / 2) + 4, h = Math.ceil(v.height / 2) + 4;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.map.destroy(); this.map = this.sheet(w, h); }
    this.map.setPosition(Math.floor(v.x) - 2, Math.floor(v.y) - 2);
    // Ambient and lights share one batch: Phaser pastes a batch as a normal layer, so lights added to an earlier fill would not add up.
    this.map.clear();
    this.map.beginDraw();
    this.base.setDisplaySize(w, h).setTint(this.day.ambient);
    this.map.batchDraw(this.base, 0, 0);
    if (this.clouds) { this.clouds.tilePositionX = -this.t * 5; this.clouds.tilePositionY = -this.t * 1.6; }
    for (const f of this.flashes) { f.life -= dt; if (f.life > 0) this.light(f.x, f.y, f.r * (0.75 + 0.25 * (f.life / f.max)), f.color, f.power * (f.life / f.max), f.r > 150 ? 0.16 : 0.3); }
    this.flashes = this.flashes.filter((f) => f.life > 0);
  }
  light(x: number, y: number, r: number, color: number, power: number, glow = 0.3): void {
    if (!this.on || power <= 0.01) return;
    const lx = (x - this.map.x) / 2, ly = (y - this.map.y) / 2;
    if (lx < -r || ly < -r || lx > this.w + r || ly > this.h + r) return;
    this.brush.setTint(color).setAlpha(Math.min(1, power)).setScale(r / 128);
    this.map.batchDraw(this.brush, lx, ly);
    if (glow <= 0 || this.used >= 70) return;
    const g = (this.glows[this.used] ??= this.s.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(9310));
    this.used++;
    g.setVisible(true).setPosition(x, y).setTint(color).setAlpha(Math.min(1, power * glow)).setScale((r / 64) * 0.75);
  }
  finish(): void { if (!this.on) return; this.map.endDraw(); for (let i = this.used; i < this.glows.length; i++) this.glows[i]!.setVisible(false); }
}
