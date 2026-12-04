import { DIFFICULTIES, type DifficultyId } from '../data/difficulty.ts';
import type { MissionDef, PickupType } from '../data/missionTypes.ts';
import { rankBonus } from '../data/ranks.ts';
import { PLAYER_HP, PLAYER_SPEED, UNITS, type UnitDef } from '../data/units.ts';
import { SPECIALS, WEAPONS, type Weapon } from '../data/weapons.ts';
import { thinkEnemy, thinkFriend } from './ai.ts';
import { buildMap, footPass, pitDepth, PIT_SPEED, swimPass, T, waterDepth, waterPass, WATER_SPEED, type GameMap, type Prop } from './map.ts';
import { findPath, findTiles, TILE, type Pass, type Pt } from './nav.ts';
import { evalObjective, newObjective, type ObjectiveState } from './objectives.ts';
import { Rng } from './rng.ts';

export const STEP = 1 / 60;
/** 0 intact, 1 skull, 2 ribs, 3 boxer shorts, 4 sits up and complains, 5 heap of bones. */
export const corpseStage = (hits: number): number => (hits <= 0 ? 0 : Math.min(5, Math.ceil(hits / 2)));
export type AiState = 'IDLE' | 'PATROL' | 'ALERT' | 'CHASE' | 'ATTACK' | 'REPOSITION' | 'RETREAT' | 'DEAD';
export interface Ai {
  state: AiState; notice: number; t: number; thinkAt: number; home: Pt; patrol: Pt[]; leg: number;
  seen: Pt | null; target: number; burst: number; pause: number; heavy: number; route: boolean;
}
export interface Unit {
  id: number; team: 0 | 1 | 2; def: UnitDef; x: number; y: number; hp: number; maxHp: number; alive: boolean;
  /** Aim direction, radians. */ aim: number; /** Hull direction of vehicles, walking direction of people. */ dir: number;
  moving: boolean; path: Pt[]; goal: Pt | null; stuck: number; repath: number; lx: number; ly: number;
  weapon: string; spare: string; mag: number; reserve: number; spareMag: number; reloadT: number; cool: number;
  firing: boolean; fx: number; fy: number; burn: number; kills: number;
  soldierId: number; rank: number; /** Vehicle unit id when riding. */ inside: number; crew: number[];
  tag: string; tower: number; ai: Ai | null; follow: number; speedMul: number; lastHitBy: number; /** A body ignores hits until this moment. */ joltAt: number; /** Deliberate hits on a body, see corpseStage. */ hits: number;
}
export interface Shot { x: number; y: number; vx: number; vy: number; left: number; w: Weapon; team: number; src: number; dmg: number; ox: number; oy: number; z: number; total: number }
export interface Patch { x: number; y: number; r: number; t: number; kind: 'fire' | 'smoke' }
export interface Mine { x: number; y: number; src: number; arm: number; alive: boolean }
export interface Pickup { type: PickupType; x: number; y: number; alive: boolean }
export type EventType =
  | 'shot' | 'hit' | 'blood' | 'death' | 'boom' | 'propHit' | 'propDown' | 'pickup' | 'reload' | 'empty' | 'splash' | 'spawn'
  | 'alarm' | 'board' | 'exit' | 'throw' | 'smoke' | 'plant' | 'hurt' | 'kill' | 'rescue' | 'order' | 'wave' | 'end' | 'run' | 'flame' | 'jolt' | 'crater';
export interface GameEvent { t: EventType; x: number; y: number; a?: number; n?: number; s?: string; id?: number; x2?: number; y2?: number }
export interface SquadMember { soldierId: number; weapon: string; rank: number }

export class World {
  def: MissionDef; map: GameMap; rng: Rng; diff: (typeof DIFFICULTIES)[DifficultyId];
  time = 0; units: Unit[] = []; shots: Shot[] = []; patches: Patch[] = []; mines: Mine[] = []; pickups: Pickup[] = [];
  events: GameEvent[] = [];
  specials: Record<string, number> = {}; special = 'rocket'; specialCool = 0;
  objective: ObjectiveState; optional: ObjectiveState | null;
  outcome: 'playing' | 'success' | 'failed' = 'playing'; failReason = '';
  navVersion = 0; pendingBooms: { at: number; x: number; y: number; r: number; d: number; src: number }[] = [];
  /** When the capture zone was first held; starts the counterattack clock. */ counterAt = 0; private counters: MissionDef['enemies'] = [];
  /** Rounds deliberately fired into the dead, and how many of them complained about it. */ wasted = 0; complaints = 0;
  waves: MissionDef['enemies']; shotsFired = 0;
  private nextId = 1;

  constructor(def: MissionDef, squad: SquadMember[], difficulty: DifficultyId = 'standard', seed = 1) {
    this.def = def;
    this.map = buildMap(def);
    this.rng = new Rng(def.seed * 31 + seed);
    const ease = def.ease ?? 1, base = DIFFICULTIES[difficulty];
    this.diff = { ...base, reaction: base.reaction * ease, enemySpread: base.enemySpread * ease };
    for (const k of SPECIALS) this.specials[k] = Math.ceil((def.specials[k as 'rocket'] ?? 0) * this.diff.heavy);
    this.special = ['rocket', 'grenade', ...SPECIALS].find((k) => this.specials[k]! > 0) ?? 'grenade';
    const [sx, sy] = [(def.start[0] + 0.5) * TILE, (def.start[1] + 0.5) * TILE];
    squad.slice(0, 5).forEach((m, i) => {
      const w = WEAPONS[m.weapon]!, pos = this.freeSpot(sx + ((i % 3) - 1) * 18, sy + Math.floor(i / 3) * 18);
      const u = this.addUnit('infantry', 0, pos[0], pos[1]);
      u.def = { ...UNITS.infantry!, id: 'soldier', name: 'Soldier', hp: PLAYER_HP, speed: PLAYER_SPEED, sprite: 'player' };
      u.ai = null; u.soldierId = m.soldierId; u.rank = m.rank;
      u.hp = u.maxHp = PLAYER_HP;
      u.weapon = w.id; u.mag = w.magazineSize; u.reserve = w.reserve < 0 ? -1 : Math.round(w.reserve * this.diff.ammo);
      u.spare = 'pistol'; u.spareMag = WEAPONS.pistol!.magazineSize;
    });
    for (const p of def.props) if (p.guard) for (let i = 0; i < (p.n ?? 1); i++) {
      const pr = this.propAtTile(p.x + i * (p.dx ?? 1), p.y + i * (p.dy ?? 0))!, g = this.addUnit('guard', 1, pr.x, pr.y, p.tag);
      g.tower = pr.id; pr.guard = g.id;
    }
    for (const g of def.enemies) if (!g.at && !g.counter) this.spawnGroup(g);
    this.counters = def.enemies.filter((g) => g.counter).sort((a, b) => a.counter! - b.counter!);
    this.waves = def.enemies.filter((g) => g.at).sort((a, b) => a.at! - b.at!);
    for (const v of def.vehicles ?? []) { const u = this.addUnit(v.type, 2, (v.x + 0.5) * TILE, (v.y + 0.5) * TILE); u.ai = null; }
    for (const p of def.pickups) this.pickups.push({ type: p.type, x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE, alive: true });
    for (const o of [def.objective, def.optional]) if (o?.type === 'rescue') {
      const cage = this.map.props.find((p) => p.tag === o.tag)!, u = this.addUnit('infantry', 2, cage.x, cage.y, 'prisoner');
      u.def = { ...u.def, id: 'prisoner', name: 'Prisoner', sprite: 'prisoner', hp: 90, speed: PLAYER_SPEED }; u.hp = u.maxHp = 90; u.ai = null;
    }
    this.objective = newObjective(this, def.objective);
    this.optional = def.optional ? newObjective(this, def.optional) : null;
  }

  // --- creation -------------------------------------------------------------
  addUnit(type: string, team: 0 | 1 | 2, x: number, y: number, tag = ''): Unit {
    const def = UNITS[type];
    if (!def) throw new Error(`Unknown unit ${type}`);
    const w = WEAPONS[def.weapon]!;
    const u: Unit = {
      id: this.nextId++, team, def, x, y, hp: def.hp, maxHp: def.hp, alive: true, aim: this.rng.range(0, 6.28), dir: 0, moving: false, path: [], goal: null,
      stuck: 0, repath: 0, lx: x, ly: y, weapon: def.weapon, spare: '', mag: w.magazineSize, reserve: -1, spareMag: 0, reloadT: 0, cool: 0,
      firing: false, fx: x, fy: y, burn: 0, kills: 0, soldierId: 0, rank: 0, inside: 0, crew: [], tag, tower: -1, follow: 0, speedMul: 1, lastHitBy: 0, joltAt: 0, hits: 0,
      ai: { state: 'IDLE', notice: 0, t: this.rng.range(0, 3), thinkAt: this.rng.range(0, 0.25), home: [x, y], patrol: [], leg: 0, seen: null, target: 0, burst: 0, pause: this.rng.range(0.2, 0.8), heavy: this.rng.range(1.5, 3), route: false },
    };
    this.units.push(u);
    return u;
  }
  spawnGroup(g: MissionDef['enemies'][number]): void {
    const cx = (g.x + 0.5) * TILE, cy = (g.y + 0.5) * TILE;
    for (let i = 0; i < (g.n ?? 1); i++) {
      const a = i * 2.4, d = i ? 14 + i * 5 : 0, veh = UNITS[g.type]?.veh, want: Pt = [cx + Math.cos(a) * d * (veh ? 3 : 1), cy + Math.sin(a) * d * (veh ? 3 : 1)];
      const pos = veh?.move === 'water' ? want : this.freeSpot(...want), u = this.addUnit(g.type, 1, pos[0], pos[1], g.tag);
      if (g.patrol) { u.ai!.patrol = g.patrol.map(([x, y]): Pt => [(x + 0.5) * TILE, (y + 0.5) * TILE]); u.ai!.state = 'PATROL'; }
      if (g.at) {
        const p = this.players()[0];
        if (g.patrol) u.ai!.route = true;
        else if (p) { u.ai!.state = 'CHASE'; u.ai!.notice = 0.6; u.ai!.seen = [p.x, p.y]; u.ai!.t = 60; }
      }
    }
    if (g.at) this.emit({ t: 'wave', x: cx, y: cy });
  }
  freeSpot(x: number, y: number): Pt {
    const ok = (a: number, b: number): boolean => footPass(this.map, Math.floor(a / TILE), Math.floor(b / TILE));
    if (ok(x, y)) return [x, y];
    for (let r = 10; r < 260; r += 10) for (let a = 0; a < 6.28; a += 0.5) { const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (ok(px, py)) return [px, py]; }
    return [x, y];
  }

  // --- queries --------------------------------------------------------------
  emit(e: GameEvent): void { this.events.push(e); }
  unit(id: number): Unit | undefined { return id ? this.units.find((u) => u.id === id) : undefined; }
  players(): Unit[] { return this.units.filter((u) => u.soldierId > 0 && u.alive); }
  /** The body that stands in the world for a soldier: the soldier or the vehicle they ride. */
  body(u: Unit): Unit { return u.inside ? this.unit(u.inside) ?? u : u; }
  propAtTile(tx: number, ty: number): Prop | null {
    if (tx < 0 || ty < 0 || tx >= this.map.w || ty >= this.map.h) return null;
    const i = this.map.at[ty * this.map.w + tx]!;
    return i >= 0 ? this.map.props[i]! : null;
  }
  propAt(x: number, y: number): Prop | null { return this.propAtTile(Math.floor(x / TILE), Math.floor(y / TILE)); }
  terrainAt(x: number, y: number): number {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    return tx < 0 || ty < 0 || tx >= this.map.w || ty >= this.map.h ? T.GROUND : this.map.terrain[ty * this.map.w + tx]!;
  }
  passFor(u: Unit): Pass {
    if (u.def.veh?.move === 'water') return (x, y) => waterPass(this.map, x, y);
    if (!u.def.veh) return (x, y) => swimPass(this.map, x, y);
    if (u.def.veh.move === 'ground') { const c = u.def.veh.crush; return (x, y) => footPass(this.map, x, y, c) && pitDepth(this.map, x, y) < 2; }
    const crush = u.def.veh.crush;
    return (x, y) => footPass(this.map, x, y, crush);
  }
  /** Water depth under a person: 0 dry, 1 wading, 2 swimming. Vehicles count as dry. */
  depth(u: Unit): 0 | 1 | 2 { return u.def.veh || u.tower >= 0 ? 0 : waterDepth(this.map, Math.floor(u.x / TILE), Math.floor(u.y / TILE)); }
  /** Bonuses of a soldier, or of the driver when a vehicle shoots. The enemy has none. */
  skill(u: Unit): ReturnType<typeof rankBonus> { return rankBonus(u.soldierId ? u.rank : this.unit(u.crew[0] ?? 0)?.rank ?? 0); }
  /** Depth of the hole a person stands in: 0 none, 1 firing step, 2 bottom. Vehicles and tower guards are never in one. */
  cover(u: Unit): 0 | 1 | 2 { return u.def.veh || u.tower >= 0 ? 0 : pitDepth(this.map, Math.floor(u.x / TILE), Math.floor(u.y / TILE)); }
  /** Swimming stops every weapon; from the bottom of a hole only a hand grenade can be lobbed out. */
  canUse(u: Unit, kind: string): boolean { return this.depth(u) < 2 && (this.cover(u) < 2 || kind === 'grenade'); }
  /** Big blasts dig holes, but not in water, under buildings or on concrete. */
  craters = 0;
  private crater(x: number, y: number, deep: boolean): void {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), soft = (a: number, b: number): boolean => { if (a < 0 || b < 0 || a >= this.map.w || b >= this.map.h || this.map.at[b * this.map.w + a]! >= 0) return false; const t = this.map.terrain[b * this.map.w + a]!; return t === T.GROUND || t === T.ALT || t === T.FIELD || t === T.ROAD || t === T.PIT; };
    if (this.craters >= 40 || !soft(tx, ty)) return;
    this.craters++;
    this.map.terrain[ty * this.map.w + tx] = deep ? T.PIT_DEEP : T.PIT;
    if (deep) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (soft(tx + a, ty + b) && this.map.terrain[(ty + b) * this.map.w + tx + a] !== T.PIT_DEEP) this.map.terrain[(ty + b) * this.map.w + tx + a] = T.PIT;
    this.navVersion++;
    this.emit({ t: 'crater', x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, n: deep ? 2 : 1 });
  }
  los(x0: number, y0: number, x1: number, y1: number, smoke = true): boolean {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 8);
    for (let i = 1; i < n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n, p = this.propAt(x, y);
      if (p && p.def.shot === 2) return false;
      if (smoke) for (const s of this.patches) if (s.kind === 'smoke' && Math.hypot(s.x - x, s.y - y) < s.r * 0.85) return false;
    }
    return true;
  }

  // --- player commands --------------------------------------------------------
  /** Slots of the last order, so a held mouse button never reshuffles the squad. */
  private slots = { key: '', at: -9, of: new Map<number, number>() };
  orderMove(ids: number[], x: number, y: number): void {
    const bodies = [...new Set(ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u?.alive).map((u) => this.body(u)))];
    const W = this.map.w * TILE, H = this.map.h * TILE, clampX = (v: number): number => Math.max(8, Math.min(W - 8, v)), clampY = (v: number): number => Math.max(8, Math.min(H - 8, v));
    const walkers = bodies.filter((u) => !u.def.veh && u.def.speed > 0), rest = bodies.filter((u) => !walkers.includes(u));
    if (walkers.length > 1) this.formation(walkers, clampX(x), clampY(y));
    else for (const u of walkers) this.go(u, clampX(x), clampY(y));
    rest.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    rest.forEach((u, i) => {
      const a = i * 2.2 + Math.atan2(y - u.y, x - u.x), d = i ? 38 : 0;
      let gx = Math.max(8, Math.min(W - 8, x + Math.cos(a) * d)), gy = Math.max(8, Math.min(H - 8, y + Math.sin(a) * d));
      if (!this.passFor(u)(Math.floor(gx / TILE), Math.floor(gy / TILE))) { gx = Math.max(8, Math.min(W - 8, x)); gy = Math.max(8, Math.min(H - 8, y)); }
      this.go(u, gx, gy);
    });
    if (bodies.length) this.emit({ t: 'order', x, y, id: bodies[0]!.id });
  }
  /**
   * Two side by side, three in a wedge, four in a diamond, five in a wide wedge, turned to the direction of travel.
   * Whoever cannot reach a slot cheaply (bridge, gap between houses, wood) falls in behind the leader instead.
   */
  private formation(squad: Unit[], x: number, y: number): void {
    const n = squad.length, cx = squad.reduce((s, u) => s + u.x, 0) / n, cy = squad.reduce((s, u) => s + u.y, 0) / n;
    const a = Math.hypot(x - cx, y - cy) > 24 ? Math.atan2(y - cy, x - cx) : (squad[0]!.dir || 0), fx = Math.cos(a), fy = Math.sin(a);
    // [forward, right] in pixels; 18 px between soldiers is about a metre of air.
    const shape: [number, number][] = n === 2 ? [[0, -9], [0, 9]] : n === 3 ? [[0, 0], [-16, -16], [-16, 16]] : n === 4 ? [[0, 0], [-15, -17], [-15, 17], [-31, 0]] : [[0, 0], [-15, -17], [-15, 17], [-30, -34], [-30, 34]];
    const at = shape.map(([f, r]): [number, number] => [x + fx * f - fy * r, y + fy * f + fx * r]);
    const key = squad.map((u) => u.id).sort().join(','), keep = key === this.slots.key && this.time - this.slots.at < 0.6;
    let order: number[];
    if (keep) order = squad.map((u) => this.slots.of.get(u.id)!);
    else {
      // Cheapest assignment by brute force: at most 120 orders for five soldiers, and paths never cross.
      let best = Infinity;
      order = squad.map((_, i) => i);
      const perm = (p: number[], left: number[]): void => {
        if (!left.length) { const c = p.reduce((s, k, i) => s + Math.hypot(squad[i]!.x - at[k]![0], squad[i]!.y - at[k]![1]) ** 2, 0); if (c < best) { best = c; order = p.slice(); } return; }
        for (const k of left) perm([...p, k], left.filter((q) => q !== k));
      };
      perm([], shape.map((_, i) => i));
    }
    this.slots = { key, at: this.time, of: new Map(squad.map((u, i) => [u.id, order[i]!])) };
    const lead = squad[order.indexOf(0)] ?? squad[0]!, pass = this.passFor(lead);
    this.go(lead, at[0]![0], at[0]![1]) || this.go(lead, x, y);
    const leadLen = this.pathLength(lead), trail = lead.path.length ? lead.path : [[x, y] as Pt];
    squad.forEach((u, i) => {
      const k = order[i]!;
      if (u === lead) return;
      const [sx, sy] = at[k]!, open = pass(Math.floor(sx / TILE), Math.floor(sy / TILE)) && this.go(u, sx, sy);
      if (open && this.pathLength(u) <= leadLen + 70) return;
      // Column: a place on the leader's own track, one body length further back per slot.
      const p = this.behind(trail, lead.x, lead.y, 17 * k);
      this.go(u, p[0], p[1]);
    });
  }
  private pathLength(u: Unit): number { let d = 0, px = u.x, py = u.y; for (const [x, y] of u.path) { d += Math.hypot(x - px, y - py); px = x; py = y; } return d; }
  /** The point that lies the given distance back along a path, measured from its end. */
  private behind(path: Pt[], sx: number, sy: number, back: number): Pt {
    const pts: Pt[] = [[sx, sy], ...path];
    for (let i = pts.length - 1; i > 0; i--) {
      const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, len = Math.hypot(bx - ax, by - ay);
      if (back <= len) return [bx + ((ax - bx) * back) / (len || 1), by + ((ay - by) * back) / (len || 1)];
      back -= len;
    }
    return pts[0]!;
  }
  go(u: Unit, x: number, y: number): boolean {
    if (u.def.speed <= 0 || u.def.fixed) return false;
    const p = findPath(this.map.w, this.map.h, this.passFor(u), u.x, u.y, x, y, u.def.veh ? 11 : 6, u.def.veh ? undefined : (tx, ty) => 1 / (WATER_SPEED[waterDepth(this.map, tx, ty)] * PIT_SPEED[pitDepth(this.map, tx, ty)]));
    u.path = p ?? [];
    u.goal = p ? [x, y] : null;
    u.stuck = 0; u.repath = this.navVersion;
    return !!p?.length;
  }
  setFire(ids: number[], x: number, y: number, on: boolean): void {
    for (const id of ids) {
      const s = this.unit(id);
      if (!s?.alive) continue;
      const u = this.body(s);
      u.fx = x; u.fy = y; u.firing = on;
      const moving = u.moving && !on && !u.def.veh;
      if (!moving) u.aim = Math.atan2(y - u.y, x - u.x);
    }
  }
  /** Fires the shared special from the closest selected soldier. A tank uses its cannon instead. */
  useSpecial(ids: number[], x: number, y: number, kind = this.special): boolean {
    const alive = ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u?.alive);
    for (const v of new Set(alive.filter((u) => u.inside).map((u) => this.body(u)))) if (v.def.heavy && v.ai === null && (kind === 'rocket' || kind === this.special) && this.specialCool <= 0) {
      this.specialCool = 1 / WEAPONS[v.def.heavy]!.fireRate;
      this.launch(v, WEAPONS[v.def.heavy]!, x, y, 1);
      return true;
    }
    const u = alive.filter((s) => !s.inside && this.canUse(s, kind)).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (!u || this.specialCool > 0) return false;
    if (!(this.specials[kind]! > 0)) { this.specialCool = 0.4; this.emit({ t: 'empty', x: u.x, y: u.y, id: u.id, s: kind }); return false; }
    const w = WEAPONS[kind]!;
    this.specials[kind]!--;
    this.specialCool = w.reloadTime * rankBonus(u.rank).reload;
    u.aim = Math.atan2(y - u.y, x - u.x);
    this.launch(u, w, x, y, rankBonus(u.rank).spread);
    return true;
  }
  /** Only the player changes the selected special. It never switches by itself when it runs dry. */
  cycleSpecial(): void {
    for (let i = 1; i <= SPECIALS.length; i++) { const k = SPECIALS[(SPECIALS.indexOf(this.special) + i) % SPECIALS.length]!; if (this.specials[k]! > 0) { this.special = k; return; } }
  }
  swapWeapon(ids: number[]): void {
    for (const id of ids) { const u = this.unit(id); if (u?.alive && u.spare && u.spare !== u.weapon) this.doSwap(u); }
  }
  private doSwap(u: Unit): void {
    [u.weapon, u.spare] = [u.spare, u.weapon];
    [u.mag, u.spareMag] = [u.spareMag, u.mag];
    u.reloadT = 0; u.cool = Math.max(u.cool, 0.25);
  }
  /** The reserve belongs to the main weapon; the pistol is endless. */
  reload(u: Unit): void {
    const w = WEAPONS[u.weapon]!;
    if (u.reloadT > 0 || u.mag >= w.magazineSize || (w.reserve >= 0 && u.reserve === 0)) return;
    u.reloadT = w.reloadTime * rankBonus(u.rank).reload;
    this.emit({ t: 'reload', x: u.x, y: u.y, id: u.id });
  }
  interact(ids: number[]): boolean {
    const sel = ids.map((id) => this.unit(id)).filter((u): u is Unit => !!u?.alive);
    const riding = sel.filter((u) => u.inside);
    if (riding.length) { for (const u of riding) this.exit(u); return true; }
    for (const v of this.units) {
      if (!v.alive || !v.def.veh || v.team === 1) continue;
      const near = sel.filter((u) => Math.hypot(u.x - v.x, u.y - v.y) < 70);
      if (!near.length) continue;
      for (const u of near) if (v.crew.length < v.def.veh.cap) {
        u.inside = v.id; v.crew.push(u.id); v.team = 0; u.path = []; u.goal = null; u.firing = false; u.moving = false;
        this.emit({ t: 'board', x: v.x, y: v.y, id: u.id });
      }
      return true;
    }
    return false;
  }
  private exit(u: Unit): void {
    const v = this.unit(u.inside);
    u.inside = 0;
    if (!v) return;
    v.crew = v.crew.filter((c) => c !== u.id);
    const ex = v.x + Math.cos(u.id * 1.7) * 24, ey = v.y + Math.sin(u.id * 1.7) * 24;
    // Out of a boat means into the water.
    [u.x, u.y] = swimPass(this.map, Math.floor(ex / TILE), Math.floor(ey / TILE)) ? [ex, ey] : this.freeSpot(ex, ey);
    if (!v.crew.length) { v.firing = false; v.path = []; v.goal = null; v.moving = false; if (v.alive) v.team = 2; }
    this.emit({ t: 'exit', x: u.x, y: u.y, id: u.id });
  }

  // --- combat -------------------------------------------------------------------
  /** Pull the trigger of the current weapon if it is ready. */
  fire(u: Unit, x: number, y: number, spread = 1): boolean {
    const w = WEAPONS[u.weapon]!;
    if (u.cool > 0 || u.reloadT > 0 || !this.canUse(u, u.weapon)) return false; // swimming, or nothing to aim at from the bottom of a hole
    if (u.mag <= 0) {
      if (w.reserve >= 0 && u.reserve === 0) { this.emit({ t: 'empty', x: u.x, y: u.y, id: u.id }); if (u.spare) this.doSwap(u); u.cool = 0.4; } else this.reload(u);
      return false;
    }
    u.cool = 1 / w.fireRate;
    if (!u.def.veh) u.mag--;
    this.launch(u, w, x, y, spread);
    return true;
  }
  launch(u: Unit, w: Weapon, x: number, y: number, spread: number): void {
    const base = Math.atan2(y - u.y, x - u.x), dist = Math.hypot(x - u.x, y - u.y);
    const ox = u.x + Math.cos(base) * (u.def.r + 4), oy = u.y + Math.sin(base) * (u.def.r + 4);
    this.shotsFired++;
    if (w.projectileType === 'mine') {
      this.mines.push({ x: u.x, y: u.y, src: u.id, arm: this.time + 1.5, alive: true });
      this.emit({ t: 'plant', x: u.x, y: u.y });
      return;
    }
    this.emit({ t: w.projectileType === 'lob' && w.id !== 'gl' ? 'throw' : 'shot', x: ox, y: oy, a: base, s: w.id, id: u.id });
    this.noise(u, w.noise);
    const far = this.skill(u).range;
    for (let i = 0; i < w.pelletCount; i++) {
      const a = base + (this.rng.next() + this.rng.next() - 1) * w.spread * spread;
      if (w.projectileType === 'hitscan') { this.hitscan(u, w, ox, oy, a); continue; }
      // Enemy bullets fly slower: alert players can dodge them.
      const slow = u.team === 1 ? (w.projectileType === 'bullet' ? 0.58 : 0.8) : 1;
      const v = w.projectileSpeed * slow * (w.pelletCount > 1 ? this.rng.range(0.9, 1.1) : 1);
      const reach = w.projectileType === 'lob' ? Math.max(20, Math.min(w.range * far, dist) * (1 + (this.rng.next() - 0.5) * w.spread * 3 * spread)) : w.range * far;
      this.shots.push({ x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, left: reach, total: reach, w, team: u.team, src: u.id, dmg: w.damage, ox: u.x, oy: u.y, z: 0 });
    }
  }
  private hitscan(u: Unit, w: Weapon, ox: number, oy: number, a: number): void {
    const s: Shot = { x: ox, y: oy, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, left: w.range * this.skill(u).range, total: w.range, w, team: u.team, src: u.id, dmg: w.damage, ox: u.x, oy: u.y, z: 0 };
    while (s.left > 0) { s.x += s.vx; s.y += s.vy; s.left -= 6; if (this.collide(s)) break; }
    this.emit({ t: 'run', x: ox, y: oy, x2: s.x, y2: s.y });
  }
  noise(u: Unit, r: number): void {
    if (u.team === 1) return;
    for (const e of this.units) if (e.team === 1 && e.alive && e.ai && Math.hypot(e.x - u.x, e.y - u.y) < r && e.ai.state !== 'ATTACK') {
      e.ai.seen = [u.x + this.rng.range(-40, 40), u.y + this.rng.range(-40, 40)];
      e.ai.notice = Math.max(e.ai.notice, 0.35);
      if (e.ai.state === 'IDLE' || (e.ai.state === 'PATROL' && !e.ai.route)) { e.ai.state = 'ALERT'; e.ai.t = 7; }
    }
  }
  hostile(team: number, u: Unit): boolean { return u.alive && !u.inside && (team === 1 ? u.team === 0 || (u.def.id === 'prisoner' && u.follow > 0) : u.team === 1); }

  /** Returns true when the projectile is spent. */
  /** A hit on a body: it slides a little and the renderer makes it hop. Nothing else in the game depends on it. */
  private jolt(u: Unit, a: number, force: number, hits: number): void {
    u.joltAt = this.time + 0.17;
    const was = corpseStage(u.hits);
    u.hits += hits;
    if (was < 4 && corpseStage(u.hits) >= 4) this.complaints++;
    const x = u.x + Math.cos(a) * force * 1.5, y = u.y + Math.sin(a) * force * 1.5;
    if (footPass(this.map, Math.floor(x / TILE), Math.floor(y / TILE))) { u.x = x; u.y = y; }
    this.emit({ t: 'jolt', x: u.x, y: u.y, a, n: force, id: u.id });
  }
  private collide(s: Shot): boolean {
    const W = this.map.w * TILE, H = this.map.h * TILE;
    if (s.x < 0 || s.y < 0 || s.x > W || s.y > H) return true;
    const flame = s.w.projectileType === 'flame', grow = flame ? 8 : 2;
    // Bullets pass through bodies, so they never give cover.
    if (!flame && !s.w.blastRadius) for (const u of this.units) if (!u.alive && !u.def.veh && this.time >= u.joltAt && Math.abs(u.x - s.x) < 11 && Math.abs(u.y - s.y) < 9) {
      // Only shots aimed at the body count; stray bullets of a firefight just make it twitch.
      const k = this.unit(s.src), meant = !!k && k.team === 0 && k.firing && Math.hypot(k.fx - u.x, k.fy - u.y) < 30;
      if (meant) this.wasted++;
      this.jolt(u, Math.atan2(s.vy, s.vx), 1, meant ? 1 : 0);
    }
    for (const u of this.units) {
      if (!this.hostile(s.team, u) || u.tower >= 0) continue;
      if (Math.abs(u.x - s.x) > 24 || Math.hypot(u.x - s.x, u.y - s.y) > u.def.r + grow) continue;
      // A hole is cover: bullets from afar stop in the lip of a firing step and never reach the bottom.
      const pit = s.w.blastRadius ? 0 : this.cover(u), from = Math.hypot(s.ox - u.x, s.oy - u.y);
      if (pit === 2 && from > 40) continue;
      if (pit === 1 && from > 70 && this.rng.chance(0.6)) { this.emit({ t: 'hit', x: s.x, y: s.y, s: 'bullet' }); return true; }
      if (s.w.blastRadius) { this.explode(s.x, s.y, s.w.blastRadius, s.w.damage, s.src, s.w.pierce); return true; }
      if (flame) u.burn = Math.max(u.burn, 1.6);
      this.damage(u, s.dmg, s.w.pierce, s.src, Math.atan2(s.vy, s.vx));
      return !flame;
    }
    const p = this.propAt(s.x, s.y);
    if (!p || p.def.shot === 0 && !(p.def.hp && p.def.blocks)) return false;
    const own = Math.hypot(s.x - s.ox, s.y - s.oy) < 44;
    if (p.guard > 0 && s.team === 0) {
      const g = this.unit(p.guard);
      if (g?.alive && !s.w.blastRadius && this.rng.chance(0.6)) { this.damage(g, s.dmg, s.w.pierce, s.src, Math.atan2(s.vy, s.vx)); return true; }
    }
    if (p.guard > 0 && s.team === 1 && own) return false;
    if (p.def.shot < 2 && !s.w.blastRadius) {
      // Low cover: free over your own, a coin toss for everybody else, once per tile.
      if (own) return false;
      const step = Math.hypot(s.vx, s.vy) * (s.w.projectileType === 'hitscan' ? 1 : STEP);
      if (!this.rng.chance((p.def.shot === 0 ? 0.35 : 0.65) * Math.min(1, step / 20))) return false;
    }
    if (s.w.blastRadius) { if (own && p.def.shot < 2) return false; this.explode(s.x, s.y, s.w.blastRadius, s.w.damage, s.src, s.w.pierce); return true; }
    this.emit({ t: 'propHit', x: s.x, y: s.y, s: p.def.debris });
    this.damageProp(p, s.dmg * (flame ? p.def.fire : p.def.bullet), s.src);
    return true;
  }

  damage(u: Unit, amount: number, pierce: number, src: number, dir: number): void {
    if (!u.alive) return;
    const armor = u.def.veh?.armor ?? 0, real = amount * Math.max(pierce, 1 - armor);
    if (real <= 0) return;
    u.hp -= real; u.lastHitBy = src;
    if (u.def.veh) this.emit({ t: 'propHit', x: u.x, y: u.y, s: 'metal' }); else this.emit({ t: 'blood', x: u.x, y: u.y, a: dir, n: Math.min(3, real / 14) });
    if (u.soldierId && u.hp > 0 && real > 8) this.emit({ t: 'hurt', x: u.x, y: u.y, id: u.id });
    if (u.ai && u.hp > 0) {
      const a = this.unit(src);
      if (a) { u.ai.seen = [a.x, a.y]; u.ai.notice = Math.max(u.ai.notice, 0.8); if (u.ai.state === 'IDLE' || u.ai.state === 'PATROL') { u.ai.state = 'ALERT'; u.ai.t = 6; } }
    }
    if (u.hp <= 0) this.kill(u, src, dir);
  }
  kill(u: Unit, src: number, dir: number): void {
    if (!u.alive) return;
    u.alive = false; u.hp = 0; u.firing = false; u.moving = false; u.path = []; u.joltAt = this.time + 0.3;
    if (u.ai) u.ai.state = 'DEAD';
    const k = this.unit(src);
    if (u.team === 1 && k) {
      // Vehicle kills go to the driver.
      const credit = k.soldierId ? k : this.unit(k.crew[0] ?? 0);
      if (credit?.soldierId) { credit.kills++; this.emit({ t: 'kill', x: credit.x, y: credit.y, id: credit.id }); }
    }
    this.emit({ t: 'death', x: u.x, y: u.y, a: dir, s: u.def.sprite, id: u.id });
    if (u.def.veh) {
      for (const id of [...u.crew]) { const c = this.unit(id)!; this.exit(c); this.damage(c, 45, 1, src, dir); }
      this.pendingBooms.push({ at: this.time + 0.05, x: u.x, y: u.y, r: 46, d: 45, src });
    } else if (u.soldierId && u.weapon !== 'pistol' && u.weapon !== 'smg') this.pickups.push({ type: `weapon:${u.weapon}`, x: u.x, y: u.y, alive: true });
    else if (u.team === 1 && this.rng.chance(0.14)) { const [x, y] = this.freeSpot(u.x, u.y); this.pickups.push({ type: this.rng.pick(['ammo', 'grenade', 'ammo', 'medkit'] as const), x, y, alive: true }); }
  }
  explode(x: number, y: number, r: number, dmg: number, src: number, pierce = 0.8): void {
    this.emit({ t: 'boom', x, y, n: r });
    for (const u of this.units) if (!u.alive && !u.def.veh && this.time >= u.joltAt && Math.hypot(u.x - x, u.y - y) < r) this.jolt(u, Math.atan2(u.y - y, u.x - x), 3.5, u.hits < 7 ? 7 - u.hits : 3);
    for (const u of this.units) {
      if (!u.alive || u.inside || u.tower >= 0) continue;
      const d = Math.max(0, Math.hypot(u.x - x, u.y - y) - u.def.r);
      // In a hole the blast passes overhead, unless the grenade lands in the hole: then there is no way out.
      const pit = this.cover(u), inside = pit > 0 && pitDepth(this.map, Math.floor(x / TILE), Math.floor(y / TILE)) > 0 && Math.hypot(u.x - x, u.y - y) < 26, shelter = inside ? 1.5 : pit === 2 ? 0.45 : pit === 1 ? 0.7 : 1;
      if (d < r) this.damage(u, dmg * (1 - (0.7 * d) / r) * (u.team === 0 ? 0.55 : 1) * shelter, pierce, src, Math.atan2(u.y - y, u.x - x));
      else if (d < r * 2.6 && u.ai && u.team === 1 && !u.def.veh && !u.def.fixed && u.alive) {
        if (this.rng.chance(0.4)) { u.ai.state = 'RETREAT'; u.ai.t = this.rng.range(0.8, 1.8); u.ai.seen = [x, y]; this.flee(u, x, y); }
      }
    }
    for (const p of this.map.props) {
      if (!p.alive || !p.def.hp) continue;
      const dx = Math.max(0, Math.abs(p.x - x) - (p.def.w * TILE) / 2), dy = Math.max(0, Math.abs(p.y - y) - (p.def.h * TILE) / 2), d = Math.hypot(dx, dy);
      if (d < r) this.damageProp(p, dmg * (1 - (0.5 * d) / r), src);
    }
    if (dmg >= 140 && this.terrainAt(x, y) !== T.WATER) this.crater(x, y, r >= 85);
    for (const m of this.mines) if (m.alive && Math.hypot(m.x - x, m.y - y) < r) { m.alive = false; this.pendingBooms.push({ at: this.time + 0.15, x: m.x, y: m.y, r: 50, d: 190, src: m.src }); }
    const near = this.players()[0];
    if (near) this.noise(near, 380);
  }
  flee(u: Unit, x: number, y: number): void {
    const a = Math.atan2(u.y - y, u.x - x) + this.rng.range(-0.6, 0.6), [gx, gy] = this.freeSpot(u.x + Math.cos(a) * 90, u.y + Math.sin(a) * 90);
    this.go(u, gx, gy);
  }
  damageProp(p: Prop, amount: number, src: number): void {
    if (!p.alive || !p.def.hp || amount <= 0) return;
    p.hp -= amount;
    if (p.hp > 0) return;
    p.alive = false; p.hp = 0;
    for (let y = p.ty; y < p.ty + p.def.h; y++) for (let x = p.tx; x < p.tx + p.def.w; x++) this.map.at[y * this.map.w + x] = -1;
    this.navVersion++;
    this.emit({ t: 'propDown', x: p.x, y: p.y, s: p.def.debris, id: p.id });
    if (p.guard > 0) { const g = this.unit(p.guard); if (g?.alive) { g.tower = -1; this.kill(g, src, 1.57); } }
    if (p.def.bridge) for (const u of this.units) if (u.alive && !u.inside && u.def.veh?.move !== 'water' && this.propAt(u.x, u.y) === null && this.terrainAt(u.x, u.y) === T.WATER) { this.emit({ t: 'splash', x: u.x, y: u.y }); if (u.def.veh) this.kill(u, src, 0); }
    if (p.def.boom) {
      this.pendingBooms.push({ at: this.time + 0.12, x: p.x, y: p.y, r: p.def.boom.r, d: p.def.boom.d, src });
      this.patches.push({ x: p.x, y: p.y, r: 24, t: 5, kind: 'fire' });
    }
  }

  // --- movement -------------------------------------------------------------------
  private move(u: Unit): void {
    u.moving = false;
    if (u.path.length && u.repath !== this.navVersion && u.goal) this.go(u, u.goal[0], u.goal[1]);
    const pass = this.passFor(u), veh = u.def.veh;
    let vx = 0, vy = 0;
    const speed = this.speedOf(u);
    while (u.path.length) {
      const [px, py] = u.path[0]!, d = Math.hypot(px - u.x, py - u.y);
      if (d < (veh ? 14 : u.path.length > 1 ? 6 : 3)) { u.path.shift(); continue; }
      const want = Math.atan2(py - u.y, px - u.x);
      if (veh) {
        let diff = want - u.dir;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const turn = (u.def.id === 'tank' ? 2.4 : 4.2) * STEP;
        u.dir += Math.max(-turn, Math.min(turn, diff));
        const k = speed * Math.max(0, Math.cos(diff)) ** 2;
        vx = Math.cos(u.dir) * k; vy = Math.sin(u.dir) * k;
      } else { u.dir = want; const k = Math.min(speed, d / STEP); vx = Math.cos(want) * k; vy = Math.sin(want) * k; }
      u.moving = true;
      break;
    }
    if (!u.path.length) u.goal = null;
    for (const o of this.units) {
      if (o === u || !o.alive || o.inside || o.tower >= 0) continue;
      const dx = u.x - o.x, dy = u.y - o.y, min = u.def.r + o.def.r;
      if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
      const d = Math.hypot(dx, dy) || 0.1;
      if (d >= min) continue;
      if (veh && !o.def.veh && o.team !== u.team && Math.hypot(vx, vy) > 30) { this.damage(o, 220 * STEP * 6, 1, u.id, u.dir); continue; }
      if (veh && !o.def.veh) continue;
      const push = (min - d) * (o.moving || o.def.fixed || o.def.veh ? 5 : 8) * (u.moving ? 0.7 : 1);
      vx += (dx / d) * push + (u.moving ? (-dy / d) * push * 0.5 : 0); vy += (dy / d) * push + (u.moving ? (dx / d) * push * 0.5 : 0);
    }
    if (!vx && !vy) return;
    const r = veh ? 9 : 5, W = this.map.w * TILE, H = this.map.h * TILE;
    const free = (x: number, y: number): boolean => {
      if (x < r || y < r || x > W - r || y > H - r) return false;
      for (const [cx, cy] of [[-r, -r], [r, -r], [-r, r], [r, r]] as const) if (!pass(Math.floor((x + cx) / TILE), Math.floor((y + cy) / TILE))) return false;
      return true;
    };
    const nx = u.x + vx * STEP, ny = u.y + vy * STEP, here = free(u.x, u.y);
    if (!here || free(nx, ny)) { u.x = Math.max(r, Math.min(W - r, nx)); u.y = Math.max(r, Math.min(H - r, ny)); }
    else if (free(nx, u.y)) u.x = nx;
    else if (free(u.x, ny)) u.y = ny;
    if (veh?.crush && u.moving) { const p = this.propAt(u.x + Math.cos(u.dir) * 12, u.y + Math.sin(u.dir) * 12); if (p?.def.crush) this.damageProp(p, 999, u.id); }
    if (u.moving) {
      u.stuck += STEP;
      if (u.stuck > 0.7) {
        const went = Math.hypot(u.x - u.lx, u.y - u.ly);
        u.lx = u.x; u.ly = u.y; u.stuck = 0;
        if (went < speed * 0.1) {
          // Close enough in a crowd counts as arrived; otherwise look for another way.
          if (u.goal && Math.hypot(u.goal[0] - u.x, u.goal[1] - u.y) < 34) { u.path = []; u.goal = null; }
          else if (u.goal) this.go(u, u.goal[0], u.goal[1]);
        }
      }
    }
  }
  speedOf(u: Unit): number {
    let s = u.def.speed * u.speedMul;
    if (!u.def.veh) {
      const t = this.terrainAt(u.x, u.y), bridge = this.propAt(u.x, u.y)?.def.bridge;
      s *= WATER_SPEED[this.depth(u)] * PIT_SPEED[this.cover(u)];
      if (!bridge) { if (t === T.ROAD || t === T.FLOOR) s *= 1.08; else if (t === T.FIELD) s *= 0.9; }
      if (u.soldierId) { s *= WEAPONS[u.weapon]!.movementModifier; if (u.firing) s *= 0.88; }
    }
    return s;
  }

  // --- pickups ------------------------------------------------------------------------
  private collect(p: Pickup, u: Unit): void {
    if (p.type === 'medkit') {
      const hurt = this.players().filter((x) => Math.hypot(x.x - u.x, x.y - u.y) < 120 && x.hp < x.maxHp).sort((a, b) => a.hp - b.hp)[0];
      if (!hurt) return;
      hurt.hp = Math.min(hurt.maxHp, hurt.hp + 60);
    } else if (p.type === 'ammo') for (const s of this.players()) {
      const w = WEAPONS[WEAPONS[s.weapon]!.reserve < 0 ? s.spare : s.weapon]!;
      if (w.reserve > 0) s.reserve += Math.ceil(w.reserve * 0.35 * this.diff.ammo);
    } else if (p.type.startsWith('weapon:')) {
      // Swapping guns is a decision: only with F, see takeWeapon.
      return;
    } else {
      this.specials[p.type] = (this.specials[p.type] ?? 0) + Math.ceil((p.type === 'mine' || p.type === 'smoke' ? 2 : 3) * this.diff.heavy);
      if (SPECIALS.every((k) => k === p.type || !this.specials[k])) this.special = p.type;
    }
    p.alive = false;
    this.emit({ t: 'pickup', x: p.x, y: p.y, s: p.type, id: u.id });
  }
  takeWeapon(ids: number[]): boolean {
    for (const id of ids) {
      const u = this.unit(id);
      if (!u?.alive || u.inside) continue;
      const p = this.pickups.find((k) => k.alive && k.type.startsWith('weapon:') && Math.hypot(k.x - u.x, k.y - u.y) < 34);
      if (!p) continue;
      const w = WEAPONS[p.type.slice(7)]!, main = WEAPONS[u.weapon]!.reserve < 0 && u.spare ? u.spare : u.weapon;
      if (w.id === main) continue;
      if (u.weapon !== main) this.doSwap(u);
      p.alive = false;
      if (main !== 'pistol') this.pickups.push({ type: `weapon:${main}`, x: u.x + 14, y: u.y + 10, alive: true });
      u.weapon = w.id; u.mag = w.magazineSize; u.reserve = Math.round(w.reserve * this.diff.ammo * 0.6); u.reloadT = 0;
      this.emit({ t: 'pickup', x: p.x, y: p.y, s: p.type, id: u.id });
      return true;
    }
    return false;
  }

  // --- step ------------------------------------------------------------------------------
  step(): void {
    if (this.outcome !== 'playing') { this.time += STEP; this.physics(); return; }
    this.time += STEP;
    this.specialCool = Math.max(0, this.specialCool - STEP);
    while (this.waves.length && this.waves[0]!.at! <= this.time) this.spawnGroup(this.waves.shift()!);
    while (this.counterAt && this.counters.length && this.time >= this.counterAt + this.counters[0]!.counter!) { const g = this.counters.shift()!; this.spawnGroup({ ...g, at: g.counter! }); }
    for (const u of [...this.units]) {
      if (!u.alive || u.inside) continue;
      u.cool = Math.max(0, u.cool - STEP);
      if (u.reloadT > 0 && (u.reloadT -= STEP) <= 0) {
        const w = WEAPONS[u.weapon]!, need = w.magazineSize - u.mag, got = w.reserve < 0 || u.reserve < 0 ? need : Math.min(need, u.reserve);
        u.reloadT = 0; u.mag += got; if (w.reserve >= 0 && u.reserve >= 0) u.reserve -= got;
      }
      if (u.burn > 0 && this.depth(u) === 2) u.burn = 0;
      if (u.burn > 0) { u.burn -= STEP; this.damage(u, 14 * STEP, 0.2, u.lastHitBy, 0); if (!u.alive) continue; }
      if (u.ai) thinkEnemy(this, u);
      else if (u.team === 0 && !u.firing && u.soldierId) thinkFriend(this, u);
      else if (u.firing && (u.soldierId || u.crew.length)) {
        u.aim = Math.atan2(u.fy - u.y, u.fx - u.x);
        this.fire(u, u.fx, u.fy, this.skill(u).spread * (u.moving && !u.def.veh ? 1.25 : 1));
      }
      if (u.def.id === 'prisoner') this.escort(u);
      if (!u.def.fixed || u.def.veh?.move === 'ground') this.move(u);
      if (u.moving && !u.def.veh && !u.firing && !(u.ai?.state === 'ATTACK')) u.aim = u.dir;
    }
    for (const u of this.units) if (u.inside) { const v = this.unit(u.inside)!; u.x = v.x; u.y = v.y; }
    for (const p of this.map.props) if (p.alive && p.spawns > 0) this.spawner(p);
    for (const p of this.pickups) if (p.alive) for (const u of this.units) if (u.alive && u.team === 0 && Math.hypot(u.x - p.x, u.y - p.y) < 20) { this.collect(p, u.soldierId ? u : this.unit(u.crew[0]!) ?? u); break; }
    this.physics();
    evalObjective(this, this.objective);
    if (this.optional) evalObjective(this, this.optional);
    if (!this.players().length) this.end('failed', 'The whole squad is down.');
    else if (this.objective.failed) this.end('failed', this.objective.failed);
    else if (this.objective.done) this.end('success', '');
  }
  end(o: 'success' | 'failed', why: string): void {
    if (this.outcome !== 'playing') return;
    this.outcome = o; this.failReason = why;
    this.emit({ t: 'end', x: 0, y: 0, s: o });
  }
  private spawner(p: Prop): void {
    if (!this.players().some((u) => Math.hypot(u.x - p.x, u.y - p.y) < 300)) return;
    p.spawnT -= STEP;
    if (p.spawnT > 0) return;
    p.spawnT = p.def.spawn!.every * this.rng.range(0.8, 1.2);
    p.spawns--;
    const [x, y] = this.freeSpot(p.x, p.y + p.def.h * 16 + 10), u = this.addUnit('infantry', 1, x, y), t = this.players()[0]!;
    u.ai!.state = 'ALERT'; u.ai!.t = 8; u.ai!.seen = [t.x + this.rng.range(-70, 70), t.y + this.rng.range(-70, 70)];
    this.emit({ t: 'spawn', x, y });
  }
  private escort(u: Unit): void {
    if (!u.follow) {
      const s = this.players().find((p) => !p.inside && Math.hypot(p.x - u.x, p.y - u.y) < 34);
      if (s) { u.follow = s.id; u.team = 0; this.emit({ t: 'rescue', x: u.x, y: u.y, id: u.id }); }
      return;
    }
    let s = this.unit(u.follow);
    if (!s?.alive) { s = this.players()[0]; if (!s) return; u.follow = s.id; }
    const b = this.body(s), d = Math.hypot(b.x - u.x, b.y - u.y);
    if (d > 40 && (!u.goal || Math.hypot(u.goal[0] - b.x, u.goal[1] - b.y) > 50) && Math.floor(this.time * 60) % 12 === u.id % 12) this.go(u, b.x, b.y);
    else if (d < 26) { u.path = []; u.goal = null; }
  }
  private physics(): void {
    for (const s of this.shots) {
      if (s.left <= 0) continue;
      const d = Math.hypot(s.vx, s.vy) * STEP;
      s.x += s.vx * STEP; s.y += s.vy * STEP; s.left -= d;
      if (s.w.projectileType === 'lob') {
        const k = 1 - Math.max(0, s.left) / s.total;
        s.z = Math.sin(k * Math.PI) * Math.min(46, s.total * 0.28);
        if (s.left <= 0) {
          if (s.w.specialEffect === 'smoke') { this.patches.push({ x: s.x, y: s.y, r: s.w.blastRadius, t: 11, kind: 'smoke' }); this.emit({ t: 'smoke', x: s.x, y: s.y }); }
          else this.explode(s.x, s.y, s.w.blastRadius, s.w.damage, s.src, s.w.pierce);
        }
        continue;
      }
      if (s.w.projectileType === 'flame') { s.vx *= 0.985; s.vy *= 0.985; }
      if (this.collide(s)) s.left = 0;
      else if (s.left <= 0) { if (s.w.blastRadius) this.explode(s.x, s.y, s.w.blastRadius, s.w.damage, s.src, s.w.pierce); else this.emit({ t: 'hit', x: s.x, y: s.y, s: s.w.projectileType }); }
    }
    if (this.shots.some((s) => s.left <= 0)) this.shots = this.shots.filter((s) => s.left > 0);
    for (const m of this.mines) {
      if (!m.alive || this.time < m.arm) continue;
      const owner = this.unit(m.src)?.team ?? 0;
      if (this.units.some((u) => this.hostile(owner, u) && Math.hypot(u.x - m.x, u.y - m.y) < u.def.r + 9)) { m.alive = false; this.explode(m.x, m.y, 50, 190, m.src, 1); }
    }
    const due = this.pendingBooms.filter((b) => b.at <= this.time);
    if (due.length) { this.pendingBooms = this.pendingBooms.filter((b) => b.at > this.time); for (const b of due) this.explode(b.x, b.y, b.r, b.d, b.src); }
    for (const p of this.patches) {
      p.t -= STEP;
      if (p.kind === 'fire') for (const u of this.units) if (u.alive && !u.inside && !u.def.veh && Math.hypot(u.x - p.x, u.y - p.y) < p.r) u.burn = Math.max(u.burn, 0.3);
    }
    if (this.patches.some((p) => p.t <= 0)) this.patches = this.patches.filter((p) => p.t > 0);
  }
  /** For validation: can a soldier walk from the start to this tile? */
  reachable(tx: number, ty: number): boolean {
    const t = findTiles(this.map.w, this.map.h, (x, y) => footPass(this.map, x, y), this.def.start[0], this.def.start[1], tx, ty), l = t?.at(-1);
    return !!t && (!l || Math.hypot(l[0] - tx, l[1] - ty) < 4.5);
  }
}
