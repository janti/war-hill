import { rankBonus, RANKS, insignia } from '../data/ranks.ts';
import { SPECIAL_KEYS, SPECIALS, WEAPONS } from '../data/weapons.ts';
import { terrainColor } from '../rendering/terrain.ts';
import type { MissionScene } from '../scenes/mission.ts';
import { TILE } from '../sim/nav.ts';
import { markers, type ObjectiveState } from '../sim/objectives.ts';
import { esc, sprite, type App } from './app.ts';

const SHORT: Record<string, string> = { smg: 'SMG', rifle: 'Rifle', lmg: 'LMG', sniper: 'Sniper', ssmg: 'Quiet SMG', flamer: 'Flamer' };

/** DOM overlay. Every field remembers its last value, so unchanged data never touches the DOM. */
export class Hud {
  private el = document.createElement('div'); private memo = new Map<string, string>(); private s: MissionScene; private map: HTMLCanvasElement; private base: HTMLCanvasElement; private mapAt = 0; private nav = -1; private toastT = 0;
  constructor(s: MissionScene, app: App) {
    this.s = s;
    const w = s.world;
    this.el.id = 'hud';
    this.el.innerHTML = `<div class="top"><b>${esc(w.def.name)}</b><span data-k="obj"></span><span data-k="opt" class="opt"></span></div><div class="bar"><i data-w="prog"></i></div><div data-k="toast" class="toast"></div><div data-k="banner" class="banner"></div><canvas class="mini"></canvas>
      <div class="cards">${w.units.filter((u) => u.soldierId).map((u, i) => `<button class="card" data-c="card${i}" data-i="${i}" aria-label="Select soldier ${i + 1}"><em>${i + 1}</em><span class="face">${sprite('player_0_0', 1.4)}</span><span class="info"><b>${esc(app.nameOf(u.soldierId))}</b><small>${RANKS[u.rank]!.short} <u>${insignia(u.rank)}</u></small><span class="hp"><i data-w="hp${i}"></i></span><small class="gun"><span data-k="gun${i}"></span><span data-k="ammo${i}"></span></small></span></button>`).join('')}
      <div class="specials">${SPECIALS.map((k) => `<button data-c="sp_${k}" data-sp="${k}" title="${WEAPONS[k]!.displayName} (${SPECIAL_KEYS[k]})">${sprite(k === 'rocket' || k === 'gl' ? `w_${k}` : `p_${k}`, k === 'rocket' || k === 'gl' ? 1.5 : 2)}<kbd>${SPECIAL_KEYS[k]}</kbd><b data-k="n_${k}"></b></button>`).join('')}<small data-k="hint"></small></div></div>`;
    document.getElementById('ui')!.append(this.el);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-i],[data-sp]');
      if (t?.dataset.i) s.select(Number(t.dataset.i)); else if (t?.dataset.sp && w.specials[t.dataset.sp]! > 0) w.special = t.dataset.sp;
      t?.blur();
    });
    this.map = this.el.querySelector('canvas')!; this.map.width = w.map.w * 3; this.map.height = w.map.h * 3;
    this.base = document.createElement('canvas'); this.base.width = this.map.width; this.base.height = this.map.height;
    this.update(0);
  }
  private set(k: string, v: string): void { if (this.memo.get(k) === v) return; this.memo.set(k, v); this.el.querySelector(`[data-k="${k}"]`)!.textContent = v; }
  private width(k: string, v: number): void { const p = `${Math.round(v * 100)}%`; if (this.memo.get(k) === p) return; this.memo.set(k, p); const e = this.el.querySelector<HTMLElement>(`[data-w="${k}"]`)!; e.style.width = p; e.style.background = k === 'prog' || v > 0.6 ? '' : v > 0.3 ? '#f0c040' : '#e85040'; }
  private cls(k: string, v: string): void { if (this.memo.get(k) === v) return; this.memo.set(k, v); this.el.querySelector(`[data-c="${k}"]`)!.className = v; }
  toast(t: string): void { this.set('toast', t); this.toastT = this.s.time.now + 2200; }
  banner(t: string): void { this.set('banner', t); this.el.querySelector('.banner')!.classList.add('on'); }
  private line(o: ObjectiveState): string {
    const d = o.def, t = d.text;
    if (o.done) return `✓ ${t}`;
    if (o.failed) return `✗ ${t}`;
    if (d.type === 'survive') return `${t} · ${Math.floor(o.progress / 60)}:${String(Math.floor(o.progress % 60)).padStart(2, '0')}`;
    if (d.type === 'capture') return `${o.progress > 0 ? 'Hold it' : t}${o.progress > 0 ? ` · ${Math.round(o.progress * 100)}%` : ''}`;
    if (d.type === 'rescue') return o.progress ? 'Bring the prisoner to the marked zone' : t;
    const late = this.s.world.waves.find((g) => g.tag && g.tag === d.tag);
    if (late && d.type === 'vehicles') return `${t} · arrives in ${Math.ceil(late.at! - this.s.world.time)} s`;
    return `${t} · ${o.left} left`;
  }
  update(now: number): void {
    const w = this.s.world, sel = new Set(this.s.selected);
    this.set('obj', this.line(w.objective));
    if (w.optional) this.set('opt', `Bonus: ${this.line(w.optional)}`);
    this.width('prog', w.objective.def.type === 'capture' ? w.objective.progress : w.objective.def.type === 'survive' ? 1 - w.objective.progress / w.objective.def.seconds! : 1 - w.objective.left / Math.max(1, w.objective.total));
    if (this.toastT && now > this.toastT) { this.set('toast', ''); this.toastT = 0; }
    w.units.filter((u) => u.soldierId).forEach((u, i) => {
      this.cls(`card${i}`, `card${sel.has(u.id) && u.alive ? ' on' : ''}${u.alive ? '' : ' dead'}${u.alive && u.hp < 35 ? ' low' : ''}`);
      this.width(`hp${i}`, u.hp / u.maxHp);
      const d = WEAPONS[u.weapon]!, v = u.inside ? w.unit(u.inside) : null;
      this.set(`gun${i}`, !u.alive ? 'Killed in action' : w.depth(u) === 2 ? 'Swimming' : w.cover(u) === 2 ? 'Under cover' : v ? `${v.def.name} ${Math.ceil((v.hp / v.maxHp) * 100)}%` : u.reloadT > 0 ? `Reloading ${Math.round((1 - u.reloadT / (d.reloadTime * rankBonus(u.rank).reload)) * 100)}%` : SHORT[d.id] ?? d.displayName);
      this.set(`ammo${i}`, !u.alive || v || w.depth(u) === 2 || w.cover(u) === 2 || u.reloadT > 0 ? '' : `${u.mag}/${d.reserve < 0 ? '∞' : u.reserve}`);
    });
    for (const k of SPECIALS) { this.set(`n_${k}`, String(w.specials[k])); this.cls(`sp_${k}`, `${w.special === k ? 'on' : ''}${w.specials[k] ? '' : ' none'}`); }
    const me = this.s.sel().map((id) => w.unit(id)!);
    const gun = w.pickups.find((p) => p.alive && p.type.startsWith('weapon:') && me.some((u) => Math.hypot(u.x - p.x, u.y - p.y) < 34)), veh = w.units.find((v) => v.def.veh && v.alive && v.team !== 1 && me.some((u) => !u.inside && Math.hypot(u.x - v.x, u.y - v.y) < 70));
    this.set('hint', me.length && me.every((u) => !u.inside && w.depth(u) === 2) ? 'No shooting while swimming' : me.length && me.every((u) => !u.inside && w.cover(u) === 2) ? 'Bottom of the hole: only G works' : this.s.free ? 'Space: back to the squad' : me.some((u) => u.inside) ? 'F: get out' : gun ? `F: take ${WEAPONS[gun.type.slice(7)]!.displayName}` : veh ? `F: use ${veh.def.name.toLowerCase()}` : `Both mouse buttons: ${WEAPONS[w.special]!.displayName.toLowerCase()}${w.specials[w.special] ? '' : ' (none left, T changes)'}`);
    if (now >= this.mapAt) { this.mapAt = now + 180; this.drawMap(now); }
  }
  private drawMap(now: number): void {
    const w = this.s.world, m = w.map, g = this.map.getContext('2d')!, hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
    if (this.nav !== w.navVersion) {
      this.nav = w.navVersion;
      const b = this.base.getContext('2d')!;
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const p = w.propAtTile(x, y); b.fillStyle = p ? (p.def.bridge ? '#a87c48' : p.def.debris === 'leaf' ? '#2c5c34' : p.def.w > 1 ? '#50342c' : '#6c5c50') : hex(terrainColor(m.biome, m.terrain[y * m.w + x]!)); b.fillRect(x * 3, y * 3, 3, 3); }
    }
    g.drawImage(this.base, 0, 0);
    const dot = (x: number, y: number, c: string, s: number): void => { g.fillStyle = c; g.fillRect(Math.round((x / TILE) * 3 - s / 2), Math.round((y / TILE) * 3 - s / 2), s, s); };
    const ps = w.players();
    for (const u of w.units) if (u.alive && u.team === 1 && ps.some((p) => Math.hypot(p.x - u.x, p.y - u.y) < 380)) dot(u.x, u.y, '#ff4030', u.def.veh ? 5 : 3);
    for (const v of w.units) if (v.alive && v.team === 2) dot(v.x, v.y, '#80e0ff', 4);
    if (Math.floor(now / 400) % 2) for (const k of markers(w, w.objective)) dot(k.x, k.y, '#ffe040', 5);
    for (const u of ps) dot(u.x, u.y, '#ffffff', 4);
    const v = this.s.cameras.main.worldView;
    g.strokeStyle = '#ffffffa0'; g.strokeRect((v.x / TILE) * 3, (v.y / TILE) * 3, (v.width / TILE) * 3, (v.height / TILE) * 3);
  }
  /** Holes appear during the fight: repaint the minimap ground. */
  mapDirty(): void { this.nav = -1; }
  destroy(): void { this.el.remove(); }
}
