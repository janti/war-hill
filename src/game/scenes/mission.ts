import Phaser from 'phaser';
import { audio } from '../audio/audio.ts';
import { MISSIONS } from '../data/missions.ts';
import { insignia } from '../data/ranks.ts';
import { REMARKS, SIGNS, type RemarkKind } from '../data/text.ts';
import { SPECIAL_KEYS, SPECIALS, WEAPONS } from '../data/weapons.ts';
import { bakeTerrain, groundDetails } from '../rendering/terrain.ts';
import { bridgeRunsEast, T, waterDepth, type Prop } from '../sim/map.ts';
import { TILE } from '../sim/nav.ts';
import { hash } from '../sim/noise.ts';
import { DAYLIGHT, Lighting, SHADOW_ANGLE } from '../rendering/lighting.ts';
import { moodFor } from './hill.ts';
import { markers } from '../sim/objectives.ts';
import { corpseStage, STEP, World, type GameEvent, type SquadMember, type Unit } from '../sim/world.ts';
import { app } from '../ui/app.ts';
import { Hud } from '../ui/hud.ts';

export interface MissionData { index: number; squad: SquadMember[]; seed: number }
type Img = Phaser.GameObjects.Image;
interface View { body: Img; /** Shadow in the shape of the figure. */ cast: Img | null; gun: Img | null; shadow: Img; ring: Img | null; rank: Phaser.GameObjects.Text | null; step: number; die: number; depth: number; /** Remaining hop of a body, 1 to 0, and its height. */ hop: number; kick: number; stage: number }
interface Bit { o: Img; vx: number; vy: number; vz: number; z: number; g: number; life: number; max: number; spin: number; grow: number; fade: boolean; stain: string; on: boolean; y0: number; tint: number }

const MAX_BITS = 420, MAX_BODIES = 50, NATURE = new Set(['palm', 'bush', 'pine', 'oak', 'cactus', 'rock']);
/** Aim angle to sprite facing and mirroring. */
const FACE: [number, boolean][] = [[2, false], [1, false], [0, false], [1, true], [2, true], [3, true], [4, false], [3, false]];
export const facing = (a: number): [number, boolean] => FACE[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]!;

/** Draws the simulation and turns mouse and keyboard into squad commands. It never decides gameplay. */
export class MissionScene extends Phaser.Scene {
  world!: World; selected: number[] = []; paused = false; hud!: Hud;
  private views = new Map<number, View>(); private props: (Img | null)[] = []; private bits: Bit[] = []; private bodies: Unit[] = []; private shotPool: Img[] = []; private patchPool: Img[] = []; private minePool: Img[] = []; private pickupViews: Img[] = [];
  private decals!: Phaser.GameObjects.RenderTexture; private marks: Img[] = []; private zones!: Phaser.GameObjects.Graphics; private lines!: Phaser.GameObjects.Graphics; private tracers: { a: GameEvent; t: number }[] = [];
  private acc = 0; private left = false; private right = false; private combo = false; private leftAt = -1; private orderAt = 0; private mx = 0; private my = 0; private keys: Record<string, boolean> = {};
  /** True while the player looks around with the keys. */ free = false; private pannedAt = 0; private cx = 0; private cy = 0; private endT = 0; private queued: { kind: string; x: number; y: number } | null = null; private bubbleAt = 0; private bubbles: { el: Phaser.GameObjects.Text; id: number; t: number }[] = []; private data0!: MissionData; private weather: Img[] = [];
  private lighting!: Lighting; private modern = true; private glints: Img[] = []; private casts: Img[] = []; private orderMark!: Img; private shade!: Phaser.GameObjects.Graphics; private shadeNav = -1; private clean: (() => void)[] = []; frameMs = 0;

  constructor() { super('mission'); }
  init(d: MissionData): void { this.data0 = d; }
  create(): void {
    const def = MISSIONS[this.data0.index]!, w = (this.world = new World(def, this.data0.squad, app.campaign!.difficulty, this.data0.seed));
    this.views = new Map(); this.props = []; this.bits = []; this.bodies = []; this.shotPool = []; this.patchPool = []; this.minePool = []; this.pickupViews = []; this.marks = []; this.tracers = []; this.bubbles = []; this.weather = []; this.clean = []; this.casts = []; this.glints = [];
    this.acc = 0; this.left = this.right = this.combo = false; this.leftAt = -1; this.keys = {}; this.free = false; this.paused = false; this.queued = null; this.endT = 0; this.bubbleAt = 3;
    const W = w.map.w * TILE, H = w.map.h * TILE;
    if (this.textures.exists('ground')) this.textures.remove('ground');
    this.textures.addCanvas('ground', bakeTerrain(w.map));
    this.add.image(0, 0, 'ground').setOrigin(0).setDepth(-1000);
    this.decals = this.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(-900);
    // One batch: thousands of separate stamps would stall the first frames.
    this.decals.beginDraw();
    for (const [f, x, y, a] of groundDetails(w.map)) { const fr = this.textures.getFrame('atlas', f); this.decals.batchDrawFrame('atlas', f, Math.round(x - fr.width / 2), Math.round(y - fr.height / 2), a); }
    this.decals.endDraw();
    this.shade = this.add.graphics().setDepth(-880); this.shadeNav = -1;
    this.zones = this.add.graphics().setDepth(-800); this.lines = this.add.graphics().setDepth(9000);
    this.orderMark = this.add.image(0, 0, 'atlas', 'order').setDepth(-790).setAlpha(0);
    const snow = def.biome === 'snow';
    for (const p of w.map.props) {
      const f = `o_${p.def.id}${snow && this.textures.getFrame('atlas', `o_${p.def.id}_snow`)?.name === `o_${p.def.id}_snow` ? '_snow' : ''}`, bottom = (p.ty + p.def.h) * TILE;
      if (p.def.bridge) { this.props.push(this.bridge(p)); continue; }
      const o = this.add.image(p.x, bottom, 'atlas', f).setOrigin(0.5, 1).setDepth(p.def.id === 'cage' ? bottom + 2 : bottom - 4);
      // Nature ignores the grid: a little offset, size and mirroring per plant or rock.
      if (NATURE.has(p.def.id)) { const a = hash(p.tx, p.ty), b = hash(p.ty + 99, p.tx); o.setPosition(p.x + (a - 0.5) * 11, bottom + (b - 0.5) * 8).setScale(0.88 + hash(p.tx + 7, p.ty + 3) * 0.28).setFlipX(a > 0.5); }
      this.props.push(o);
    }
    if (snow || def.biome === 'desert') for (let i = 0; i < 70; i++) this.weather.push(this.add.image(Math.random() * 900, Math.random() * 600, 'atlas', snow ? 'dot' : 'dust').setScrollFactor(0).setDepth(9500).setAlpha(snow ? 0.85 : 0.13).setScale(snow ? 0.5 + Math.random() * 0.7 : 1.5 + Math.random() * 2));
    this.selected = w.players().map((u) => u.id);
    const p = w.players()[0]!;
    this.cx = p.x; this.cy = p.y;
    this.cameras.main.setBounds(0, 0, W, H + 40).setRoundPixels(true).setBackgroundColor('#1c1a24');
    this.zoomTo(this.defaultZoom());
    this.hud = new Hud(this, app);
    this.lighting = new Lighting(this, DAYLIGHT[snow ? 3 : moodFor(this.data0.index)]!, W, H);
    this.lighting.setOn(app.settings.modern); this.modern = app.settings.modern;
    this.glints = Array.from({ length: 46 }, () => this.add.image(-99, -99, 'atlas', 'spark').setDepth(-890).setTint(0xdcf4ff).setData('t', Math.random() * 2));
    this.bindInput();
    audio.setSong('battle');
    this.events.once('shutdown', () => { for (const f of this.clean) f(); this.hud.destroy(); });
  }
  /** Deck plus the rails and piles on its open sides; the extra parts disappear with the deck. */
  private bridge(p: Prop): Img {
    const { map } = this.world, east = bridgeRunsEast(map, p.tx, p.ty), x = p.tx * TILE, y = p.ty * TILE, other = (dx: number, dy: number): boolean => !!this.world.propAtTile(p.tx + dx, p.ty + dy)?.def.bridge;
    const deck = this.add.image(p.x, p.y, 'atlas', `bridge_${east ? 'e' : 'n'}${hash(p.tx, p.ty) < 0.18 ? 1 : 0}`).setDepth(-950), parts: Img[] = [], add = (f: string, px: number, py: number, depth: number): void => { parts.push(this.add.image(px, py, 'atlas', f).setOrigin(0, 0).setDepth(depth)); };
    if (east) {
      if (!other(0, -1)) add('rail_e', x, y - 12, y);
      if (!other(0, 1)) { add('rail_e', x, y + TILE - 12, y + TILE + 2); if (waterDepth(map, p.tx, p.ty + 1)) add('bridge_side', x, y + TILE, -948); }
    } else {
      if (!other(-1, 0)) add('rail_n', x - 2, y - 6, y + 2);
      if (!other(1, 0)) add('rail_n', x + TILE - 3, y - 6, y + 2);
      if (!other(0, 1) && waterDepth(map, p.tx, p.ty + 1)) add('bridge_side', x, y + TILE, -948);
    }
    deck.once('destroy', () => { for (const q of parts) q.destroy(); });
    return deck;
  }
  /** Soft shadows to the south-east of everything that stands; redrawn only when something falls. */
  private drawLight(dt: number): void {
    if (this.modern !== app.settings.modern) { this.modern = app.settings.modern; this.lighting.setOn(this.modern); this.shadeNav = -1; this.drawShade(); }
    const l = this.lighting, w = this.world, t = w.time, flicker = (n: number): number => 0.85 + Math.sin(t * 17 + n) * 0.08 + Math.sin(t * 41 + n * 3) * 0.07;
    // The camera has moved since its last render; take the view it is about to show.
    const cam = this.cameras.main;
    cam.preRender();
    l.begin(dt, cam.worldView);
    for (const p of w.patches) if (p.kind === 'fire') l.light(p.x, p.y - 8, 92 * flicker(p.x), 0xff9840, Math.min(0.85, p.t), 0.35);
    for (const s of w.shots) {
      const k = s.w.projectileType;
      if (k === 'rocket') l.light(s.x - s.vx * 0.02, s.y - 8, 58, 0xffb060, 0.8, 0.3); else if (k === 'flame') { if (Math.round(s.left) % 3 === 0) l.light(s.x, s.y - 8, 42, 0xff8830, 0.5, 0.3); } else if (k === 'bullet') l.light(s.x, s.y - 8, 13, s.team === 1 ? 0xff7050 : 0xffd080, 0.6, 0.28);
    }
    const squad = Math.max(1, w.players().length); // several lanterns side by side must not burn out the picture
    for (const u of w.units) {
      if (!u.alive || u.inside) continue;
      if (u.burn > 0.2) l.light(u.x, u.y - 10, 46 * flicker(u.id), 0xff9040, 0.7, 0.35);
      if (l.day.lantern) { if (u.soldierId) l.light(u.x, u.y - 8, 125, 0xffe0b0, (l.day.lantern * 1.15) / Math.sqrt(squad), 0.05); else if (u.def.veh && u.team !== 2) l.light(u.x + Math.cos(u.dir) * 52, u.y + Math.sin(u.dir) * 52, 74, 0xfff0c0, l.day.lantern, 0.12); else if (u.team === 1) l.light(u.x, u.y - 8, 44, 0xffb0a0, l.day.lantern * 0.6, 0.04); }
    }
    for (const p of w.map.props) if (p.alive && p.def.id === 'lamp') l.light(p.x + 8, p.y - 28, 96, 0xffe098, 0.3 + l.day.lantern * 0.7, 0.2);
    if (l.day.lantern) for (const p of w.map.props) if (p.alive && (p.def.spawn || p.def.id === 'house' || p.def.id === 'hq')) l.light(p.x, (p.ty + p.def.h) * TILE - 12, 60, 0xffc070, l.day.lantern * 0.8, 0.12);
    for (const p of w.pickups) if (p.alive) l.light(p.x, p.y - 4, 30, 0xfff0b0, 0.25 + l.day.lantern * 0.4, 0.14);
    l.finish();
  }
  /** Sunlight twinkling on whatever water is in view. */
  private drawGlints(dt: number): void {
    const v = this.cameras.main.worldView;
    for (const g of this.glints) {
      let t = (g.getData('t') as number) - dt;
      if (t <= 0) { const x = v.x + Math.random() * v.width, y = v.y + Math.random() * v.height, ok = this.modern && this.world.terrainAt(x, y) === T.WATER && !this.world.propAt(x, y); t = ok ? 0.5 + Math.random() * 0.7 : 0.12; g.setPosition(ok ? x : -99, y).setData('m', t); }
      g.setData('t', t).setAlpha(Math.sin(Math.min(1, t / (g.getData('m') as number || 1)) * Math.PI) * 0.75);
    }
  }
  private drawShade(): void {
    if (this.shadeNav === this.world.navVersion) return;
    for (const c of this.casts) c.destroy();
    this.casts = [];
    if (this.modern) for (const p of this.world.map.props) {
      const o = this.props[p.id];
      if (!p.alive || !o || p.def.bridge || p.def.w * p.def.h > 1 || p.def.id === 'cage') continue;
      // The figure itself, laid on the ground. Fences and walls only lean a little.
      const flat = p.def.id === 'fence' || p.def.id === 'wall' || p.def.id === 'sandbag';
      if (flat) { this.casts.push(this.add.image(o.x + 4, o.y + 5, 'atlas', o.frame.name).setOrigin(0.5, 1).setDepth(-875).setTintFill(0x0c1028).setAlpha(this.lighting.day.shadow * 0.8)); continue; }
      this.casts.push(this.add.image(o.x + 2, o.y - 3, 'atlas', o.frame.name).setOrigin(0.5, 0.97).setDepth(-875).setTintFill(0x0c1028).setAlpha(this.lighting.day.shadow).setRotation(SHADOW_ANGLE).setScale(o.scaleX, o.scaleY * this.lighting.day.long).setFlipX(o.flipX));
    }
    this.shadeNav = this.world.navVersion;
    const g = this.shade.clear().fillStyle(0x0c1028, this.modern ? this.lighting.day.shadow : 0.26);
    for (const p of this.world.map.props) {
      if (!p.alive || p.def.id === 'cage' || p.def.id === 'fence') continue;
      if (this.modern && !p.def.bridge && p.def.w * p.def.h === 1) continue;
      const x = p.tx * TILE, b = (p.ty + p.def.h) * TILE, w = p.def.w * TILE, o = this.props[p.id];
      if (p.def.bridge) { if (waterDepth(this.world.map, p.tx, p.ty + 1)) g.fillRect(x, b, w, 9); continue; }
      if (NATURE.has(p.def.id) || p.def.w * p.def.h === 1) { const r = p.def.id === 'bush' || p.def.id === 'rock' ? 13 : p.def.shot === 1 && p.def.debris === 'leaf' ? 15 : 12; g.fillEllipse((o?.x ?? p.x) + 5, (o?.y ?? b) - 3, r * 2, r * 0.85); continue; }
      const k = p.def.h * 9 + 6;
      g.fillPoints([{ x, y: b - 2 }, { x: x + w, y: b - 2 }, { x: x + w, y: b - p.def.h * TILE + 10 }, { x: x + w + k, y: b - p.def.h * TILE + 22 }, { x: x + w + k, y: b + 7 }, { x: x + 9, y: b + 7 }], true);
    }
  }
  private defaultZoom(): number { return Math.max(1.5, Math.round((this.scale.height / 350) * 2) / 2); }
  private zoomTo(z: number): void { this.cameras.main.setZoom(Phaser.Math.Clamp(z, 1, 5)); }

  // --- input ---------------------------------------------------------------------------------
  private bindInput(): void {
    const cv = this.game.canvas;
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions): void => { t.addEventListener(k, f as EventListener, o); this.clean.push(() => t.removeEventListener(k, f as EventListener, o)); };
    const pos = (e: MouseEvent): void => { const r = cv.getBoundingClientRect(); this.mx = e.clientX - r.left; this.my = e.clientY - r.top; };
    on(cv, 'contextmenu', (e) => e.preventDefault());
    on(cv, 'mousedown', (e) => {
      pos(e); e.preventDefault();
      if (this.paused) return;
      if (e.button === 0) this.left = true;
      if (e.button === 2) this.right = true;
      if (this.left && this.right) { this.combo = true; this.leftAt = -1; this.special(); } else if (e.button === 2 && e.shiftKey) { this.right = false; this.special(); } else if (e.button === 0) this.leftAt = this.time.now + 70; // short delay so "both buttons" never issues a move
    });
    on(window, 'mouseup', (e) => {
      if (e.button === 0) { if (this.leftAt > 0 && !this.combo) this.order(); this.left = false; this.leftAt = -1; }
      if (e.button === 2) this.right = false;
      if (!this.left && !this.right) this.combo = false;
    });
    on(window, 'mousemove', (e) => { pos(e); if (e.buttons === 0) this.left = this.right = this.combo = false; });
    on(cv, 'wheel', (e) => { e.preventDefault(); this.zoomTo(this.cameras.main.zoom + (e.deltaY < 0 ? 0.25 : -0.25)); }, { passive: false });
    on(window, 'blur', () => { this.release(); if (this.world.outcome === 'playing') this.setPaused(true); });
    on(window, 'keyup', (e) => { this.keys[e.code] = false; });
    on(window, 'keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'Escape') { if (!e.repeat) this.setPaused(!this.paused); return; }
      if (this.paused || e.ctrlKey || e.metaKey) return;
      this.keys[e.code] = true;
      if (e.repeat) return;
      const n = /^Digit([1-5])$/.exec(e.code);
      if (n) this.select(Number(n[1]) - 1);
      const kind = SPECIALS.find((k) => e.code === `Key${SPECIAL_KEYS[k]}`);
      if (kind) this.special(kind);
      switch (e.code) {
        case 'KeyQ': this.selectAll(); break;
        case 'KeyE': this.world.swapWeapon(this.sel()); audio.play('reload'); break;
        case 'KeyT': this.world.cycleSpecial(); audio.play('click'); break;
        case 'KeyR': for (const id of this.sel()) this.world.reload(this.world.unit(id)!); break;
        case 'KeyF': if (!this.world.takeWeapon(this.sel())) this.world.interact(this.sel()); break;
        case 'Space': e.preventDefault(); this.free = false; break;
      }
    });
  }
  release(): void { this.queued = null; this.left = this.right = this.combo = false; this.leftAt = -1; this.keys = {}; if (this.world) this.world.setFire(this.world.players().map((u) => u.id), 0, 0, false); }
  setPaused(p: boolean): void { if (this.endT > 0) return; this.paused = p; if (p) this.release(); app.showPause(p); }
  retreat(): void { this.world.end('failed', 'You ordered a tactical departure.'); this.setPaused(false); }
  sel(): number[] { return this.selected.filter((id) => this.world.unit(id)?.alive); }
  select(i: number): void { const u = this.world.units.filter((x) => x.soldierId)[i]; if (u?.alive) { this.world.setFire(this.sel(), 0, 0, false); this.selected = [u.id]; audio.play('click'); } }
  selectAll(): void {
    const all = this.world.players(), was = this.selected.length;
    this.selected = all.map((u) => u.id);
    const lead = all[0];
    if (lead && was < all.length && all.some((u) => Math.hypot(u.x - lead.x, u.y - lead.y) > 110)) this.world.orderMove(this.selected, this.world.body(lead).x, this.world.body(lead).y);
  }
  cursor(): { x: number; y: number } { const p = this.cameras.main.getWorldPoint(this.mx, this.my); return { x: p.x, y: p.y }; }
  /** A press during the reload is remembered and fired when ready, so no key press gets lost. */
  private special(kind = this.world.special): void {
    const c = this.cursor();
    if (this.world.specialCool > 0) this.queued = { kind, ...c }; else this.world.useSpecial(this.sel(), c.x, c.y, kind);
  }
  private order(): void {
    const c = this.cursor();
    this.leftAt = -1; this.orderAt = this.time.now + 220;
    this.world.orderMove(this.sel(), c.x, c.y);
    this.orderMark.setPosition(c.x, c.y).setAlpha(1).setScale(1);
  }
  private control(dt: number): void {
    const now = this.time.now, w = this.world, q = this.queued;
    if (q && w.specialCool <= 0) { this.queued = null; w.useSpecial(this.sel(), q.x, q.y, q.kind); }
    if (this.left && !this.combo && ((this.leftAt > 0 && now >= this.leftAt) || (this.leftAt < 0 && now > this.orderAt))) this.order();
    const c = this.cursor();
    w.setFire(this.sel(), c.x, c.y, this.right && !this.combo);
    if (!this.right) for (const id of this.sel()) { const u = w.unit(id)!; if (u.inside) w.body(u).aim = Math.atan2(c.y - u.y, c.x - u.x); }
    const kx = (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0) - (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0), ky = (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) - (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0);
    if (kx || ky) { this.free = true; this.pannedAt = now; this.cx += kx * dt * 380; this.cy += ky * dt * 380; }
  }

  // --- frame ------------------------------------------------------------------------------------
  override update(time: number, ms: number): void {
    const t0 = performance.now(), dt = Math.min(0.1, ms / 1000), w = this.world;
    if (!this.paused) {
      if (w.outcome === 'playing') this.control(dt); else if (this.endT === 0) { this.endT = time + 2400; w.setFire(w.players().map((u) => u.id), 0, 0, false); }
      this.acc = Math.min(0.1, this.acc + dt);
      while (this.acc >= STEP) { w.step(); this.acc -= STEP; }
      for (const e of w.events) this.onEvent(e);
      w.events.length = 0;
      this.drawUnits(dt); this.drawShots(); this.drawBits(dt); this.drawMarks(time); this.drawProps(); this.drawGlints(dt);
      if (this.endT && time > this.endT) { this.endT = Infinity; app.missionEnded(w); return; }
    }
    if (!this.paused && w.time > this.bubbleAt + 14 && !w.shots.length) { const p = w.players(); this.remark('idle', p[Math.floor(Math.random() * p.length)]); }
    this.camera(dt);
    this.drawLight(this.paused ? 0 : dt);
    this.hud.update(time);
    this.frameMs = this.frameMs * 0.95 + (performance.now() - t0) * 0.05;
  }
  private camera(dt: number): void {
    const cam = this.cameras.main, p = this.sel().map((id) => this.world.unit(id)!), W = this.world.map.w * TILE, H = this.world.map.h * TILE;
    // Looking around must never leave a walking squad behind: near the edge the camera takes over again.
    if (this.free && this.time.now - this.pannedAt > 700 && p.length) {
      const v = cam.worldView, x = p.reduce((s, u) => s + u.x, 0) / p.length, y = p.reduce((s, u) => s + u.y, 0) / p.length;
      if (p.some((u) => this.world.body(u).moving) && (Math.abs(x - v.centerX) > v.width * 0.3 || Math.abs(y - v.centerY) > v.height * 0.27)) this.free = false;
    }
    if (!this.free && p.length) {
      const z = cam.zoom, x = p.reduce((s, u) => s + u.x, 0) / p.length + ((this.mx - this.scale.width / 2) / z) * 0.3, y = p.reduce((s, u) => s + u.y, 0) / p.length + ((this.my - this.scale.height / 2) / z) * 0.3, k = 1 - Math.exp(-dt * 5);
      this.cx += (x - this.cx) * k; this.cy += (y - this.cy) * k;
    }
    // Stay where the view can really be, otherwise the keys seem dead at the edge of the map.
    const hw = Math.min(W / 2, this.scale.width / cam.zoom / 2), hh = Math.min(H / 2, this.scale.height / cam.zoom / 2);
    this.cx = Phaser.Math.Clamp(this.cx, hw, W - hw); this.cy = Phaser.Math.Clamp(this.cy, hh, Math.max(hh, H + 40 - hh));
    cam.centerOn(this.cx, this.cy);
    if (this.weather.length) {
      const snow = this.world.def.biome === 'snow', vw = this.scale.width / 2, z = cam.zoom, hw = vw / z + 20, hh = this.scale.height / 2 / z + 20;
      for (const [i, o] of this.weather.entries()) {
        o.x += dt * (snow ? 10 + (i % 5) * 4 : 60 + (i % 5) * 20); o.y += dt * (snow ? 26 + (i % 7) * 5 : 4);
        // Flakes outside the view come back at a random spot of the opposite edge, never all in one line.
        if (Math.abs(o.x - vw) > hw + 60 || Math.abs(o.y - this.scale.height / 2) > hh + 60) o.setPosition(vw + (Math.random() * 2 - 1) * hw, this.scale.height / 2 + (Math.random() * 2 - 1) * hh);
        if (o.x > vw + hw) o.x = vw - hw; if (o.x < vw - hw) o.x = vw + hw; if (o.y > this.scale.height / 2 + hh) o.y = this.scale.height / 2 - hh; if (o.y < this.scale.height / 2 - hh) o.y = this.scale.height / 2 + hh;
      }
    }
  }

  private makeView(u: Unit): View {
    const veh = !!u.def.veh, gun = veh ? this.turretFrame(u) : WEAPONS[u.weapon]!.spriteId;
    const v: View = {
      body: this.add.image(u.x, u.y, 'atlas', veh ? u.def.sprite : `${u.def.sprite}_0_0`).setOrigin(0.5, veh ? 0.5 : 0.86), gun: u.def.id === 'prisoner' ? null : this.add.image(u.x, u.y, 'atlas', gun).setOrigin(0.3, 0.5),
      cast: veh ? null : this.add.image(u.x, u.y, 'atlas', `${u.def.sprite}_0_0`).setOrigin(0.5, 0.88).setDepth(-701).setTintFill(0x0c1028).setRotation(SHADOW_ANGLE).setVisible(false),
      shadow: this.add.image(u.x, u.y, 'atlas', veh ? 'shadow_big' : 'shadow').setDepth(-700), ring: null, rank: null, step: 0, die: 0, depth: 0, hop: 0, kick: 1, stage: 0,
    };
    if (u.soldierId) {
      v.ring = this.add.image(u.x, u.y, 'atlas', 'ring').setDepth(-690);
      if (u.rank > 0) v.rank = this.add.text(0, 0, insignia(u.rank), { fontFamily: 'sans-serif', fontSize: '6px', color: '#ffe070', stroke: '#1c1a24', strokeThickness: 2, resolution: 4 }).setOrigin(0.5, 1);
    }
    this.views.set(u.id, v);
    return v;
  }
  private turretFrame(u: Unit): string { return u.def.id === 'tank' ? `t_tank${u.team === 1 ? '' : '_p'}` : u.def.id === 'apc' ? `t_apc${u.team === 1 ? '' : '_p'}` : 't_gun'; }
  private drawUnits(dt: number): void {
    const w = this.world, sel = new Set(this.sel());
    for (const u of w.units) {
      let v = this.views.get(u.id);
      if (!u.alive) { if (v) this.dying(u, v, dt); continue; }
      v ??= this.makeView(u);
      const show = !u.inside;
      v.body.setVisible(show); v.gun?.setVisible(show); v.shadow.setVisible(show); v.cast?.setVisible(show && this.modern); v.ring?.setVisible(sel.has(u.id)); v.rank?.setVisible(show);
      if (u.inside) { v.ring?.setPosition(u.x, u.y).setScale(1.9).setTint(0x80ff80); continue; }
      if (u.def.veh) {
        v.body.setFrame(`${u.def.sprite}${u.team === 1 ? '' : '_p'}`).setPosition(u.x, u.y).setRotation(u.dir).setDepth(u.y + 6); v.shadow.setPosition(u.x + 2, u.y + 5).setRotation(u.dir).setScale(u.def.id === 'gun' ? 0.5 : 0.95);
        v.gun!.setFrame(this.turretFrame(u)).setPosition(u.x - (u.def.id === 'jeep' ? Math.cos(u.dir) * 5 : 0), u.y - 2 - (u.def.id === 'jeep' ? Math.sin(u.dir) * 5 : 0)).setRotation(u.aim).setDepth(u.y + 7);
        if (u.moving) { if (Math.random() < 0.3) this.puff(u.x - Math.cos(u.dir) * 18, u.y - Math.sin(u.dir) * 18, w.def.biome === 'snow' ? 'dot' : 'dust', 0.5); this.snd('engine', u.x, u.y, 0.8); if (u.def.veh.move === 'ground' && Math.random() < 0.5) this.decals.drawFrame('atlas', 'dot', u.x - 1, u.y + 8, 0.12, 0x302820); }
        if (u.hp < u.maxHp * 0.4 && Math.random() < 0.15) this.puff(u.x, u.y - 6, 'puff', 0.8);
        continue;
      }
      const tower = u.tower >= 0 ? 23 : 0, [d, flip] = facing(u.aim), water = w.depth(u), hole = w.cover(u), depth = Math.max(water, hole), wade = depth > 0, sink = water ? [0, 3, 11][water]! : [0, 5, 12][hole]!, swim = water === 2;
      if (u.moving) v.step += dt * w.speedOf(u) * 0.15; else v.step = 0;
      const f = Math.floor(v.step) % 4, y = u.y - tower;
      v.body.setFrame(`${u.def.sprite}_${d}_${f}`).setFlipX(flip).setPosition(u.x, y + sink + (swim ? Math.sin(w.time * 4 + u.id) : 0)).setDepth(u.y + (tower ? 6 : 0)).setTint(u.burn > 0.2 && Math.random() < 0.5 ? 0xff9040 : 0xffffff);
      // Wading hides the boots, swimming everything below the chin.
      if (v.depth !== depth) { v.depth = depth; if (wade) v.body.setCrop(0, 0, 22, swim ? 15 : 22); else v.body.setCrop(); }
      if (swim && Math.random() < dt * 2.5) this.anim('splash', 3, u.x, u.y, 130);
      const kick = u.cool > 0 && u.firing ? -1.5 : 0;
      v.gun?.setFrame(WEAPONS[u.weapon]!.spriteId).setFlipY(Math.abs(u.aim) > Math.PI / 2 && Math.cos(u.aim) < 0).setRotation(u.aim).setPosition(u.x + Math.cos(u.aim) * (4 + kick), y - 9 + Math.sin(u.aim) * 3).setDepth(u.y + (tower ? 14 : 0) + (d >= 3 ? -0.5 : 0.5));
      v.gun?.setVisible(!swim && hole < 2);
      v.shadow.setPosition(u.x, u.y).setVisible(!tower && !wade).setAlpha(this.modern ? 0.6 : 1);
      v.cast?.setVisible(this.modern && !tower && !wade).setFrame(v.body.frame.name).setFlipX(flip).setPosition(u.x + 1, u.y).setAlpha(this.lighting.day.shadow).setScale(1, this.lighting.day.long);
      v.ring?.setPosition(u.x, u.y).setScale(1).setTint(u.hp > 60 ? 0x80ff80 : u.hp > 30 ? 0xffe060 : 0xff6050);
      v.rank?.setPosition(u.x, u.y - 25).setDepth(u.y + 1);
      if (u.moving && f % 2 && Math.floor(v.step - dt * 10) % 4 !== f) { this.snd(wade ? 'splash' : 'step', u.x, u.y, u.team === 0 ? 1 : 0.4); if (w.def.biome === 'snow' && Math.random() < 0.4) this.decals.drawFrame('atlas', 'dot', u.x - 1 + (f === 1 ? 2 : -2), u.y - 1, 0.25, 0x8098b0); if (wade) this.anim('splash', 3, u.x, u.y, 80); }
    }
  }
  private dying(u: Unit, v: View, dt: number): void {
    if (v.die < 0) return;
    v.gun?.destroy(); v.gun = null; v.ring?.destroy(); v.ring = null; v.rank?.destroy(); v.rank = null;
    v.shadow.setVisible(false); v.cast?.destroy(); v.cast = null;
    if (u.def.veh) { if (u.def.id !== 'gun') { v.body.setFrame('wreck').setDepth(-600).setTint(0xffffff); this.stamp('wreck', u.x, u.y, 1); } v.body.setVisible(false); v.die = -1; return; }
    v.die += dt;
    const k = Math.min(1, v.die / 0.4);
    v.body.setCrop(); v.body.setFlipX(Math.cos(u.aim) < 0).setFrame(`${u.def.sprite}_${k < 0.4 ? 'die0' : k < 0.8 ? 'die1' : 'dead'}`).setPosition(u.x, u.y - Math.sin(k * Math.PI) * 9).setTint(0xffffff);
    const deep = this.world.terrainAt(u.x, u.y) === T.WATER && !this.world.propAt(u.x, u.y)?.def.bridge;
    if (deep && k >= 0.8) { this.anim('splash', 3, u.x, u.y, 120, 1.6); v.body.destroy(); v.shadow.destroy(); v.die = -1; return; }
    if (k < 1) { v.body.setDepth(u.y); return; }
    // A hit makes the body twitch; the look depends on how often it was shot on purpose.
    v.hop = Math.max(0, v.hop - dt * 4.2);
    const z = Math.sin(v.hop * Math.PI) * 4 * v.kick, st = v.stage, sit = st === 4;
    v.body.setOrigin(0.5, sit ? 0.9 : 0.5).setFrame(st === 5 ? 'bones' : sit ? 'skel_sit' : st === 3 ? 'skel' : st ? `${u.def.sprite}_c${st}` : `${u.def.sprite}_dead`).setPosition(u.x, u.y - (sit ? -5 : 2) - z).setRotation(v.hop > 0 ? Math.sin(v.hop * 18) * 0.3 * v.hop : 0).setDepth(z > 1 || sit ? u.y : -640);
    v.shadow.setVisible(z > 1).setPosition(u.x, u.y);
    // Only the most recent bodies stay loose; older ones become part of the ground.
    if (!this.bodies.includes(u)) { this.bodies.push(u); if (this.bodies.length > MAX_BODIES) { const o = this.bodies.shift()!, q = this.views.get(o.id)!; this.stamp(q.body.frame.name, o.x, o.y - 2, 1); q.body.destroy(); q.shadow.destroy(); q.die = -1; } }
  }
  /** What falls off, and who complains, when a body reaches the next stage. */
  private undress(u: Unit, v: View, stage: number, a: number): void {
    const x = u.x, y = u.y, fly = (f: string, n: number, up: number, stain: string, tint = 0xffffff): void => {
      for (let i = 0; i < n; i++) { const b = a + (Math.random() - 0.5) * 2.6, s = 25 + Math.random() * 60; this.bit(f, x, y, { z: 6, vz: up * (0.7 + Math.random() * 0.6), g: 240, vx: Math.cos(b) * s, vy: Math.sin(b) * s * 0.6, life: 2.5, spin: 9, fade: false, stain, tint }); }
    };
    const coat = { player: 0x4f86c6, prisoner: 0xf08c30, sniper: 0x6c6a3c, gunner: 0x9c5a28, grenadier: 0xb87030 }[u.def.sprite] ?? 0xb04a3a;
    if (stage === 1) { fly(`${u.def.sprite}_hat`, 1, 130, `${u.def.sprite}_hat`); this.snd('pickup', x, y, 0.4); } else if (stage < 4) { fly('deb_cloth', 9, 90, '', coat); this.snd('rip', x, y); } else if (stage === 4) {
      // Sits up and holds a sign.
      const el = this.add.text(x + 12, y - 24, SIGNS[Math.floor(Math.random() * SIGNS.length)]!, { fontFamily: '"Trebuchet MS", sans-serif', fontStyle: 'bold', fontSize: '8px', color: '#3c2414', backgroundColor: '#f0dca8', padding: { x: 4, y: 3 }, resolution: 4 }).setOrigin(0.5, 1).setDepth(9890).setRotation(-0.06);
      this.snd('rattle', x, y); audio.play('quack');
      this.time.addEvent({ delay: 60, repeat: 60, callback: () => { if (v.stage !== 4 || !v.body.active) el.destroy(); else el.setPosition(u.x + 12, u.y - 20); } });
      this.time.delayedCall(4200, () => el.destroy());
    } else {
      fly('deb_bone', 9, 130, 'deb_bone'); this.snd('crash', x, y, 0.5);
      // The paperwork arrives from above.
      const f = this.add.image(x, y - 70, 'atlas', 'form').setDepth(9880);
      this.tweens.add({ targets: f, y: y - 4, duration: 1500, ease: 'Sine.In' }); this.tweens.add({ targets: f, x: x + 9, rotation: 0.35, duration: 375, yoyo: true, repeat: 1, ease: 'Sine.InOut' });
      this.time.delayedCall(1520, () => {
        this.stamp('form', x, y - 4, 1); f.destroy(); audio.play('stamp', 0.8);
        const t = this.add.text(x, y - 14, 'DECEASED. AGAIN.', { fontFamily: 'Impact, "Arial Black", sans-serif', fontSize: '11px', color: '#e04038', stroke: '#fff4dc', strokeThickness: 3, resolution: 4 }).setOrigin(0.5, 1).setDepth(9891).setRotation(-0.1).setScale(1.7);
        this.tweens.add({ targets: t, scale: 1, duration: 130 }); this.tweens.add({ targets: t, alpha: 0, delay: 1500, duration: 400, onComplete: () => t.destroy() });
      });
    }
  }
  private stamp(f: string, x: number, y: number, a: number, tint = 0xffffff): void { const fr = this.textures.getFrame('atlas', f); this.decals.drawFrame('atlas', f, Math.round(x - fr.width / 2), Math.round(y - fr.height / 2), a, tint); }
  private pool(list: Img[], i: number, f: string): Img { return (list[i] ??= this.add.image(0, 0, 'atlas', f)).setFrame(f).setVisible(true); }
  private drawShots(): void {
    const w = this.world;
    let i = 0;
    for (const s of w.shots) {
      const kind = s.w.projectileType, f = kind === 'rocket' ? 'p_rocket' : kind === 'lob' ? (s.w.id === 'smoke' ? 'p_smoke' : 'p_lob') : kind === 'flame' ? `fire${(i + Math.floor(s.left / 8)) % 4}` : s.team === 1 ? 'p_ebullet' : 'p_bullet';
      const o = this.pool(this.shotPool, i++, f), k = 1 - s.left / s.total;
      o.setPosition(s.x, s.y - 8 - s.z).setRotation(kind === 'lob' ? w.time * 12 : kind === 'flame' ? 0 : Math.atan2(s.vy, s.vx)).setDepth(s.y + 8).setScale(kind === 'flame' ? 0.5 + k * 1.2 : 1).setAlpha(kind === 'flame' ? 1 - k * 0.6 : 1);
      if (kind === 'rocket' && Math.random() < 0.7) this.puff(s.x - s.vx * 0.02, s.y - 8 - s.vy * 0.02, 'puff', 0.4);
    }
    for (; i < this.shotPool.length; i++) this.shotPool[i]!.setVisible(false);
    let j = 0;
    for (const p of w.patches) {
      if (p.kind === 'fire') for (let k = 0; k < 4; k++) this.pool(this.patchPool, j++, `fire${(Math.floor(w.time * 9) + k) % 4}`).setPosition(p.x + Math.cos(k * 1.7) * p.r * 0.5, p.y + Math.sin(k * 1.7) * p.r * 0.35).setScale(Math.min(1, p.t)).setOrigin(0.5, 0.9).setDepth(p.y + 2).setAlpha(1);
      else for (let k = 0; k < 14; k++) this.pool(this.patchPool, j++, 'puff').setPosition(p.x + Math.cos(k * 2.4 + w.time * 0.15) * p.r * Math.sqrt(k / 14), p.y - 6 + Math.sin(k * 2.4 + w.time * 0.15) * p.r * 0.75 * Math.sqrt(k / 14)).setScale(2.2 + Math.sin(w.time + k) * 0.2).setOrigin(0.5).setDepth(p.y + 60).setAlpha(Math.min(0.6, p.t * 0.3));
    }
    for (; j < this.patchPool.length; j++) this.patchPool[j]!.setVisible(false);
    w.mines.forEach((m, n) => this.pool(this.minePool, n, 'p_mine').setPosition(m.x, m.y).setDepth(-650).setVisible(m.alive));
    w.pickups.forEach((p, n) => { const o = (this.pickupViews[n] ??= this.add.image(p.x, p.y, 'atlas', p.type.startsWith('weapon:') ? 'k_weapon' : `k_${p.type}`).setOrigin(0.5, 0.8).setDepth(p.y - 2)); o.setVisible(p.alive).setY(p.y - Math.abs(Math.sin(w.time * 2.5 + n)) * 3); });
  }
  private drawProps(): void {
    // Tall things turn see-through while somebody stands behind them.
    const w = this.world, ps = w.units.filter((u) => u.alive && !u.inside && (u.team === 0 || u.team === 1) && u.tower < 0);
    this.drawShade();
    if (Math.floor(w.time * 60) % 6) return;
    for (const p of w.map.props) {
      const o = this.props[p.id];
      if (!p.alive || !o || o.height <= 40) continue;
      const top = o.y - o.height, hide = ps.some((u) => u.y < p.ty * TILE + 4 && u.y > top && Math.abs(u.x - p.x) < o.width / 2);
      o.setAlpha(hide ? 0.55 : 1);
    }
  }

  // --- effects --------------------------------------------------------------------------------------
  private bit(f: string, x: number, y: number, o: Partial<Bit>): void {
    let b = this.bits.find((q) => !q.on);
    if (!b) { if (this.bits.length >= MAX_BITS) return; b = { o: this.add.image(0, 0, 'atlas', f) } as Bit; this.bits.push(b); }
    Object.assign(b, { vx: 0, vy: 0, vz: 0, z: 0, g: 0, life: 0.5, max: 0.5, spin: 0, grow: 0, fade: true, stain: '', on: true, y0: y, tint: 0xffffff }, o);
    b.max = b.life;
    b.o.setFrame(f).setPosition(x, y - b.z).setVisible(true).setAlpha(1).setScale(1).setRotation(b.spin ? Math.random() * 6 : 0).setDepth(y + 10).setTint(b.tint);
  }
  private drawBits(dt: number): void {
    for (const b of this.bits) {
      if (!b.on) continue;
      b.life -= dt; b.vz -= b.g * dt; b.z += b.vz * dt; b.y0 += b.vy * dt; b.o.x += b.vx * dt;
      if ((b.g && b.z <= 0) || b.life <= 0) {
        if (b.stain) this.stamp(b.stain, b.o.x, b.y0, 0.9);
        b.on = false; b.o.setVisible(false); continue;
      }
      b.o.y = b.y0 - b.z; b.o.rotation += b.spin * dt;
      if (b.grow) b.o.setScale(1 + (1 - b.life / b.max) * b.grow);
      if (b.fade) b.o.setAlpha(Math.min(1, (b.life / b.max) * 1.4));
    }
    this.lines.clear();
    for (const t of this.tracers) { t.t -= dt; if (t.t > 0) this.lines.lineStyle(1.5, 0xfff4c0, t.t * 5).lineBetween(t.a.x, t.a.y - 8, t.a.x2!, t.a.y2! - 8); }
    this.tracers = this.tracers.filter((t) => t.t > 0);
    for (const b of this.bubbles) { b.t -= dt; const u = this.world.unit(b.id); if (u && b.t > 0) b.el.setPosition(u.x, u.y - 30).setAlpha(Math.min(1, b.t * 2)); else b.el.destroy(); }
    this.bubbles = this.bubbles.filter((b) => b.el.active);
  }
  private puff(x: number, y: number, f: string, size: number): void { this.bit(f, x, y, { vx: (Math.random() - 0.5) * 12, vz: 14, life: 0.5 + Math.random() * 0.4, grow: size }); }
  private anim(name: string, n: number, x: number, y: number, ms: number, scale = 1): void {
    const o = this.add.image(x, y, 'atlas', `${name}0`).setDepth(y + 40).setScale(scale);
    let f = 0;
    this.time.addEvent({ delay: ms, repeat: n - 1, callback: () => { if (++f < n) o.setFrame(`${name}${f}`); else o.destroy(); } });
  }
  private snd(id: string, x: number, y: number, vol = 1): void {
    const c = this.cameras.main.worldView, d = Math.hypot(x - c.centerX, y - c.centerY);
    audio.play(id, vol * Math.max(0, 1 - d / 620), (x - c.centerX) / 400);
  }
  remark(kind: RemarkKind, u: Unit | undefined, chance = 1): void {
    if (!u || this.world.time < this.bubbleAt || Math.random() > chance) return;
    this.bubbleAt = this.world.time + 7;
    const text = REMARKS[kind][Math.floor(Math.random() * REMARKS[kind].length)]!;
    const el = this.add.text(u.x, u.y - 30, text, { fontFamily: 'Pixelify Sans, "Trebuchet MS", sans-serif', fontSize: '8px', color: '#2c2024', backgroundColor: '#fff8e4', padding: { x: 4, y: 2 }, resolution: 4 }).setOrigin(0.5, 1).setDepth(9900);
    this.bubbles.push({ el, id: u.id, t: 2.2 });
    audio.play('quack');
  }
  private shake(n: number, x: number, y: number): void { const c = this.cameras.main.worldView; if (app.settings.shake && Math.hypot(x - c.centerX, y - c.centerY) < 420) this.cameras.main.shake(160 + n * 2, 0.0016 + n * 0.00005); }
  private onEvent(e: GameEvent): void {
    const w = this.world, u = e.id ? w.unit(e.id) : undefined, blood = app.settings.blood;
    switch (e.t) {
      case 'shot': {
        const d = WEAPONS[e.s!]!, a = e.a!;
        this.snd(d.soundId, e.x, e.y, u?.team === 1 ? 0.65 : 0.9);
        if (d.projectileType === 'flame') break;
        if (d.id !== 'ssmg') this.bit('muzzle', e.x + Math.cos(a) * 12, e.y - 9 - (u && u.tower >= 0 ? 23 : 0) + Math.sin(a) * 9, { life: 0.06, fade: false });
        if (d.id !== 'ssmg') this.lighting.flash(e.x + Math.cos(a) * 14, e.y - 9, d.projectileType === 'rocket' ? 130 : 74, 0xffc870, 0.75, d.projectileType === 'rocket' ? 0.22 : 0.08);
        for (const b of this.bits) if (b.on && b.life === 0.06) b.o.setRotation(a);
        if (d.projectileType === 'bullet' && Math.random() < 0.6) this.bit('shell', e.x - Math.cos(a) * 8, e.y, { z: 10, vz: 60, g: 300, vx: -Math.sin(a) * 30 + Math.random() * 10, vy: Math.cos(a) * 12, life: 1, spin: 14, fade: false, stain: 'shell' });
        if (d.projectileType === 'rocket') { for (let i = 0; i < 5; i++) this.puff(e.x - Math.cos(a) * 20, e.y - 8 - Math.sin(a) * 20, 'puff', 0.8); if (d.id === 'cannon') this.shake(30, e.x, e.y); }
        break;
      }
      case 'run': this.tracers.push({ a: e, t: 0.15 }); break;
      case 'hit': if (e.s === 'bullet') { const wet = w.terrainAt(e.x, e.y) === T.WATER; if (wet) this.anim('splash', 3, e.x, e.y, 70); else this.bit('dust', e.x, e.y, { life: 0.22, grow: 0.5, vz: 10 }); } break;
      case 'blood': {
        this.snd('blood', e.x, e.y, 0.7);
        const n = Math.round((3 + (e.n ?? 1) * 3) * blood);
        for (let i = 0; i < n; i++) { const a = e.a! + (Math.random() - 0.5) * 1.5, v = 20 + Math.random() * 70; this.bit('drop', e.x, e.y, { z: 9, vz: 30 + Math.random() * 50, g: 260, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: 1, fade: false, stain: Math.random() < 0.35 ? `spat${i % 4}` : '' }); }
        break;
      }
      case 'death':
        if (u?.def.veh) break;
        this.snd(u?.soldierId ? 'friendDeath' : 'death', e.x, e.y, u?.soldierId ? 1 : 0.5);
        if (u?.team === 1) this.snd('yell', e.x, e.y, 1.1);
        if (blood > 0) { if (w.terrainAt(e.x, e.y) !== T.WATER) this.stamp(`stain${Math.floor(Math.random() * 4)}`, e.x + Math.cos(e.a!) * 6, e.y + Math.sin(e.a!) * 4, 0.95); for (let i = 0; i < 12 * blood; i++) { const a = e.a! + (Math.random() - 0.5) * 2.4, v = 30 + Math.random() * 90; this.bit('drop', e.x, e.y, { z: 10, vz: 40 + Math.random() * 70, g: 260, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: 1.2, fade: false, stain: i % 3 ? '' : `spat${i % 4}` }); } }
        if (u?.soldierId) { app.soldierDied(u, w); this.bubbleAt = 0; this.remark('death', u); this.cameras.main.flash(180, 120, 10, 10); }
        break;
      case 'boom': {
        const r = e.n!;
        this.snd('boom', e.x, e.y, Math.min(1, r / 60)); this.shake(r, e.x, e.y);
        this.anim('boom', 7, e.x, e.y - 8, 62, r / 44);
        this.lighting.flash(e.x, e.y - 8, r * 4.4, 0xffb060, 1, 0.55); this.lighting.flash(e.x, e.y - 8, r * 1.6, 0xfff0c8, 0.8, 0.16);
        for (let i = 0; i < 14; i++) { const q = Math.random() * 6.28, s = 60 + Math.random() * 130; this.bit('spark', e.x, e.y, { z: 8, vz: 70 + Math.random() * 120, g: 240, vx: Math.cos(q) * s, vy: Math.sin(q) * s * 0.6, life: 0.5 + Math.random() * 0.6 }); }
        if (w.terrainAt(e.x, e.y) === T.WATER) { for (let i = 0; i < 4; i++) this.anim('splash', 3, e.x + (i - 1.5) * 12, e.y, 110, 2); } else { this.stamp('crater', e.x, e.y, 0.85); for (let i = 0; i < 9; i++) this.debris('sand', e.x, e.y, 1); }
        for (let i = 0; i < 8; i++) this.bit('puff', e.x + (Math.random() - 0.5) * r, e.y + (Math.random() - 0.5) * r * 0.7, { vz: 16 + Math.random() * 18, life: 0.9 + Math.random() * 0.9, grow: 1.4, z: 6 });
        this.remark('boom', this.world.players()[0], 0.12);
        break;
      }
      case 'propHit': this.snd('propHit', e.x, e.y); if (e.s === 'metal') this.bit('spark', e.x, e.y - 8, { vx: (Math.random() - 0.5) * 90, vz: 40, g: 200, z: 4, life: 0.3 }); else if (Math.random() < 0.5) this.debris(e.s!, e.x, e.y - 4, 0.5); break;
      case 'crater': this.stamp(e.n === 2 ? 'pit2' : 'pit1', e.x, e.y, 1); this.hud.mapDirty(); break; // the sprites match the hole sizes in World.crater
      case 'propDown': {
        const p = w.map.props[e.id!]!, o = this.props[p.id];
        this.snd('crash', e.x, e.y);
        for (let i = 0; i < 7 * Math.min(6, p.def.w * p.def.h); i++) this.debris(e.s!, e.x + (Math.random() - 0.5) * p.def.w * 26, e.y + (Math.random() - 0.5) * p.def.h * 22, 1.3);
        for (let i = 0; i < 2 + p.def.w * 2; i++) this.puff(e.x + (Math.random() - 0.5) * p.def.w * 24, e.y, 'puff', 1.5);
        if (!p.def.bridge) this.stamp(`x_${p.def.id}`, e.x, (p.ty + p.def.h) * TILE - this.textures.getFrame('atlas', `x_${p.def.id}`).height / 2, 1);
        o?.destroy(); this.props[p.id] = null;
        break;
      }
      case 'jolt': {
        const v = u && this.views.get(u.id);
        if (!v || v.die < 0) break;
        v.hop = 1; v.kick = Math.min(2.6, 0.7 + e.n! * 0.5 + Math.random() * 0.4);
        while (v.stage < corpseStage(u.hits)) this.undress(u, v, ++v.stage, e.a!);
        if (v.stage > 2) { this.snd('rattle', e.x, e.y, 0.8); this.bit('deb_bone', e.x, e.y, { z: 4, vz: 60, g: 260, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 30, life: 1, spin: 12 }); break; }
        this.snd('blood', e.x, e.y, 0.8);
        for (let i = 0; i < 3 * blood; i++) { const a = e.a! + (Math.random() - 0.5) * 2, s = 15 + Math.random() * 55; this.bit('drop', e.x, e.y, { z: 4, vz: 30 + Math.random() * 50, g: 260, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, life: 1, fade: false, stain: i ? '' : `spat${Math.floor(Math.random() * 4)}` }); }
        break;
      }
      case 'order': this.snd('order', e.x, e.y); this.remark('move', u, 0.05); break;
      case 'kill': this.remark('kill', u, 0.14); break;
      case 'hurt': this.snd('hurt', e.x, e.y); this.remark('hurt', u, 0.2); break;
      case 'empty': if (e.s) this.hud.toast(`${WEAPONS[e.s]!.displayName}: none left`); this.snd('empty', e.x, e.y); if (u?.soldierId) this.remark('ammo', u, 0.3); break;
      case 'pickup': this.snd('pickup', e.x, e.y); this.hud.toast(e.s!.startsWith('weapon:') ? WEAPONS[e.s!.slice(7)]!.displayName : { ammo: 'Ammunition', medkit: 'Patched up', rocket: 'Rockets', grenade: 'Grenades', gl: 'Launcher grenades', smoke: 'Smoke', mine: 'Mines' }[e.s!] ?? e.s!); break;
      case 'spawn': this.puff(e.x, e.y, 'dust', 1); break;
      case 'wave': this.hud.toast('Company is coming'); audio.play('alarm', 0.8); break;
      case 'alarm': this.snd('alarm', e.x, e.y); break;
      case 'rescue': this.hud.toast('Prisoner freed. Walk him home.'); audio.play('pickup'); break;
      case 'splash': this.snd('splash', e.x, e.y); this.anim('splash', 3, e.x, e.y, 110, 2); break;
      case 'board': case 'exit': this.snd('board', e.x, e.y); break;
      case 'reload': if (u?.soldierId) this.snd('reload', e.x, e.y, 0.7); break;
      case 'throw': case 'plant': case 'smoke': this.snd(e.t, e.x, e.y); break;
      case 'end': audio.jingle(e.s === 'success' ? 'win' : 'lose'); this.hud.banner(e.s === 'success' ? 'MISSION COMPLETE' : 'MISSION FAILED'); break;
      case 'flame': break;
    }
  }
  private debris(kind: string, x: number, y: number, k: number): void { const a = Math.random() * 6.28, v = 20 + Math.random() * 90 * k; this.bit(`deb_${kind}`, x, y, { z: 4, vz: (50 + Math.random() * 110) * k, g: 280, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, life: 2, spin: 10, fade: false, stain: Math.random() < 0.4 ? `deb_${kind}` : '' }); }
  private drawMarks(time: number): void {
    const w = this.world, g = this.zones.clear(), list = [...markers(w, w.objective).map((m) => ({ ...m, c: 0xffd040 })), ...(w.optional ? markers(w, w.optional).map((m) => ({ ...m, c: 0x70d0ff })) : [])];
    let i = 0;
    for (const m of list) {
      if (m.zone) { g.lineStyle(2, m.c, 0.55 + Math.sin(time / 250) * 0.25).strokeEllipse(m.x, m.y, m.zone * 2, m.zone * 1.9); g.fillStyle(m.c, 0.09).fillEllipse(m.x, m.y, m.zone * 2, m.zone * 1.9); }
      (this.marks[i] ??= this.add.image(0, 0, 'atlas', 'arrow').setDepth(9400)).setVisible(true).setTint(m.c).setPosition(m.x, m.y - (m.zone ? 12 : 48) + Math.sin(time / 180) * 3); i++;
    }
    for (; i < this.marks.length; i++) this.marks[i]!.setVisible(false);
    if (this.orderMark.alpha > 0) this.orderMark.setAlpha(Math.max(0, this.orderMark.alpha - 0.03)).setScale(0.7 + this.orderMark.alpha * 0.5);
    // Where the squad is going.
    for (const id of this.sel()) { const u = w.body(w.unit(id)!), p = u.path.at(-1); if (p) g.fillStyle(0xffffff, 0.45).fillCircle(p[0], p[1], 1.8); }
  }
}
