import { describe, expect, it } from 'vitest';
import type { MissionDef, ObjectiveDef } from '../../src/game/data/missionTypes.ts';
import { MISSIONS, unlockedWeapons } from '../../src/game/data/missions.ts';
import type { Soldier } from '../../src/game/campaign.ts';
import { RANKS } from '../../src/game/data/ranks.ts';
import { PRIMARIES, SPECIALS, WEAPONS } from '../../src/game/data/weapons.ts';
import { readFileSync } from 'node:fs';
import { CROSS_TIERS, crossTier, graveFrame, graveSlots } from '../../src/game/graves.ts';
import { bridgeRunsEast, buildMap, footPass, holeDistance, pitAt, T, waterDepth } from '../../src/game/sim/map.ts';
import { TILE } from '../../src/game/sim/nav.ts';
import { validateAll, validateMission } from '../../src/game/sim/validate.ts';
import { corpseStage, World, type Unit } from '../../src/game/sim/world.ts';
import { playBot, squadOf } from '../bot.ts';

const lab = (o: Partial<MissionDef> = {}, objective: ObjectiveDef = { type: 'survive', seconds: 999, text: 't' }): MissionDef => ({
  id: 'lab', name: 'Lab', biome: 'base', seed: 5, w: 24, h: 16, squad: 2, start: [3, 8], scatter: 0, areas: [], props: [], enemies: [], pickups: [], specials: { rocket: 9, grenade: 9, gl: 9, smoke: 9, mine: 9 }, objective, briefing: 'b', ...o,
});
const world = (o: Partial<MissionDef> = {}, objective?: ObjectiveDef, weapon = 'smg', n = 2): World => new World(lab(o, objective), squadOf(n, weapon, 0));
const waterDepthRaw = (w: World, x: number, y: number): number => w.map.terrain[y * w.map.w + x]!;
const run = (w: World, s: number): void => { for (let i = 0; i < s * 60; i++) w.step(); };
const px = (t: number): number => (t + 0.5) * TILE;
const dummy = (w: World, type: string, tx: number, ty: number, team: 0 | 1 | 2 = 1): Unit => { const u = w.addUnit(type, team, px(tx), px(ty)); u.ai = null; return u; };

describe('content', () => {
  it('has 22 valid missions, an easy start, never more than five soldiers', () => {
    expect(MISSIONS).toHaveLength(22);
    expect(validateAll(MISSIONS)).toEqual({});
    expect(Math.max(...MISSIONS.map((m) => m.squad))).toBe(5);
    expect(MISSIONS[0]!.squad).toBe(2);
    // Enemies on the map per soldier: the start must stay gentle.
    const odds = MISSIONS.map((m) => (m.enemies.reduce((s, e) => s + (e.n ?? 1), 0) + m.props.filter((p) => p.guard).length) / m.squad);
    for (const o of odds.slice(0, 4)) expect(o).toBeLessThanOrEqual(3);
    for (const o of odds.slice(4, 7)) expect(o).toBeLessThanOrEqual(5);
    expect(new Set(MISSIONS.map((m) => m.biome)).size).toBe(6);
  });
  it('detects broken definitions', () => {
    expect(validateMission(lab({ enemies: [{ type: 'wizard', x: 5, y: 5 }] }))).not.toEqual([]);
    expect(validateMission(lab({}, { type: 'destroy', tag: 'nothing', text: 't' }))).not.toEqual([]);
    expect(validateMission(lab({ squad: 6 }))).not.toEqual([]);
  });
  it('has sane weapons, all of them obtainable', () => {
    for (const w of Object.values(WEAPONS)) {
      expect(w.range * w.fireRate * w.magazineSize * w.reloadTime, w.id).toBeGreaterThan(0);
      if (w.projectileType === 'rocket' || w.projectileType === 'lob' || w.projectileType === 'mine') expect(w.blastRadius, w.id).toBeGreaterThan(0);
    }
    expect([...unlockedWeapons(21)].sort()).toEqual([...PRIMARIES].sort());
    for (const k of SPECIALS) expect(MISSIONS.some((m) => m.specials[k as 'rocket']), k).toBe(true);
  });
  it('has room for every possible grave without stacking', () => {
    const s = graveSlots().slice(0, 150);
    expect(s).toHaveLength(150);
    for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) expect(Math.abs(s[i]!.x - s[j]!.x) > 5 || Math.abs(s[i]!.y - s[j]!.y) > 7).toBe(true);
  });
});

describe('graves', () => {
  it('earn finer crosses with missions and always show the rank', () => {
    expect(CROSS_TIERS.map(crossTier)).toEqual([0, 1, 2, 3, 4, 5]);
    expect([2, 5, 9, 13, 18].map(crossTier)).toEqual([1, 2, 3, 4, 5]);
    const atlas = JSON.parse(readFileSync('public/assets/atlas.json', 'utf8')) as { frames: Record<string, unknown> };
    for (const survived of CROSS_TIERS) for (const r of RANKS) expect(atlas.frames[graveFrame({ survived, xp: r.xp } as Soldier)]).toBeTruthy();
    expect(graveFrame({ survived: 3, xp: 280 } as Soldier)).toBe('grave_2_4');
  });
});

describe('movement', () => {
  it('walks in formation: side by side, wedge, diamond', () => {
    for (const n of [2, 3, 4, 5]) {
      const w = world({}, undefined, 'smg', n), ids = w.players().map((u) => u.id);
      w.orderMove(ids, px(18), px(8));
      run(w, 9);
      const p = w.players(), side = p.map((u) => u.y - px(8)), ahead = p.map((u) => u.x - px(18));
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(Math.hypot(p[i]!.x - p[j]!.x, p[i]!.y - p[j]!.y), `${n} soldiers`).toBeGreaterThan(14);
      if (n === 2) { expect(Math.abs(side[0]! - side[1]!)).toBeGreaterThan(14); expect(Math.abs(ahead[0]! - ahead[1]!)).toBeLessThan(6); }
      else expect(Math.max(...side) - Math.min(...side), `${n} wide`).toBeGreaterThan(26);
    }
  });
  it('falls into a column to cross a one-tile bridge and keeps the slots while the button is held', () => {
    const w = world({ areas: [{ kind: 'river', pts: [[12, 0], [12, 16]], width: 4 }], props: [{ type: 'bridge', x: 8, y: 8, n: 9 }] }, undefined, 'smg', 4), ids = w.players().map((u) => u.id);
    w.players().forEach((u) => { u.y = px(8); });
    let wet = false;
    for (let i = 0; i < 60 * 14; i++) { if (i % 12 === 0) w.orderMove(ids, px(20), px(8)); w.step(); wet ||= w.players().some((u) => w.depth(u) > 0); }
    expect(wet).toBe(false);
    for (const u of w.players()) expect(Math.hypot(u.x - px(20), u.y - px(8))).toBeLessThan(60);
  });
  it('walks around a wall and the whole squad arrives', () => {
    const w = world({ props: [{ type: 'bunker', x: 10, y: 2, n: 5, dx: 0, dy: 2 }] }, undefined, 'smg', 5);
    w.orderMove(w.players().map((u) => u.id), px(18), px(8));
    run(w, 14);
    for (const u of w.players()) expect(Math.hypot(u.x - px(18), u.y - px(8))).toBeLessThan(60);
  });
  it('every bridge tile belongs to a crossing and the river runs under it', () => {
    for (const d of MISSIONS) {
      const w = new World(d, squadOf(d.squad)), b = w.map.props.filter((p) => p.def.bridge);
      for (const p of b) {
        const [dx, dy] = bridgeRunsEast(w.map, p.tx, p.ty) ? [1, 0] : [0, 1], wet = (x: number, y: number): boolean => [3, 4].includes(w.map.terrain[y * w.map.w + x]!);
        const close = [-1, 0, 1].some((s) => [-1, 0, 1].some((k) => wet(p.tx + dx * k + dy * s, p.ty + dy * k + dx * s)));
        expect(close, `${d.id} ${p.tx},${p.ty}`).toBe(true);
      }
      if (['t4', 'm3', 'm6'].includes(d.id)) expect(b.some((p) => waterDepthRaw(w, p.tx, p.ty) === 3), d.id).toBe(true);
    }
  });
  it('opens a path when a wall is destroyed', () => {
    const w = world({ props: [{ type: 'wall', x: 10, y: 0, n: 16, dx: 0, dy: 1 }] }), v = w.navVersion;
    expect(w.reachable(18, 8)).toBe(false);
    w.damageProp(w.propAtTile(10, 8)!, 999, 0);
    expect([footPass(w.map, 10, 8), w.reachable(18, 8), w.navVersion]).toEqual([true, true, v + 1]);
  });
  it('turns a destroyed bridge into water: people swim, vehicles sink', () => {
    const w = world({ areas: [{ kind: 'river', pts: [[12, 0], [12, 16]], width: 2 }], props: [{ type: 'bridge', x: 9, y: 8, n: 6 }] });
    const u = dummy(w, 'infantry', 11, 8), j = dummy(w, 'jeep', 11, 8);
    expect(footPass(w.map, 11, 8)).toBe(true);
    w.damageProp(w.propAtTile(11, 8)!, 999, 0);
    expect([footPass(w.map, 11, 8), u.alive, w.depth(u), j.alive]).toEqual([false, true, 2, false]);
  });
});

describe('water', () => {
  const river = (props: MissionDef['props'] = []): World => world({ areas: [{ kind: 'river', pts: [[12, 0], [12, 16]], width: 4 }], props }, undefined, 'smg', 1);
  const at = (w: World, depth: number): [number, number] => { for (let x = 0; x < 24; x++) if (waterDepth(w.map, x, 8) === depth) return [px(x), px(8)]; throw new Error('no such depth'); };
  it('slows down wading and slows down swimming more', () => {
    const w = river(), u = w.players()[0]!, v = [0, 1, 2].map((d) => { [u.x, u.y] = at(w, d); return w.speedOf(u); });
    expect(v[1]!).toBeLessThan(v[0]! * 0.7);
    expect(v[2]!).toBeLessThan(v[1]! * 0.7);
  });
  it('allows shooting in shallow water but nothing in deep water', () => {
    for (const [depth, can] of [[1, true], [2, false]] as const) {
      const w = river(), u = w.players()[0]!;
      [u.x, u.y] = at(w, depth);
      w.setFire([u.id], u.x - 200, u.y, true);
      run(w, 0.5);
      expect(w.shotsFired > 0).toBe(can);
      expect(w.useSpecial([u.id], u.x - 150, u.y, 'grenade')).toBe(can);
      expect(w.specials.grenade).toBe(can ? 8 : 9);
    }
  });
  it('swims across when there is no bridge and takes the bridge when there is one', () => {
    for (const bridge of [false, true]) {
      const w = river(bridge ? [{ type: 'bridge', x: 8, y: 11, n: 9 }] : []), u = w.players()[0]!;
      let swam = false;
      w.orderMove([u.id], px(20), px(8));
      for (let i = 0; i < 60 * 25; i++) { w.step(); swam ||= w.depth(u) === 2; }
      expect(Math.hypot(u.x - px(20), u.y - px(8))).toBeLessThan(30);
      expect(swam).toBe(!bridge);
    }
  });
  it('enemies cannot shoot while swimming either', () => {
    const w = river(), e = w.addUnit('infantry', 1, ...at(w, 2));
    w.players()[0]!.hp = 1e6;
    let wet = 0;
    for (let i = 0; i < 600; i++) { const n = w.shotsFired, deep = w.depth(e) === 2; w.players()[0]!.mag = 0; w.players()[0]!.reloadT = 9; w.step(); if (deep && w.shotsFired > n) wet++; }
    expect(wet).toBe(0);
    expect(w.depth(e)).toBeLessThan(2);
  });
});

describe('damage', () => {
  it('armour stops bullets but not rockets', () => {
    const w = world(), t = dummy(w, 'tank', 12, 8);
    w.damage(t, 100, 0, 0, 0);
    expect(t.hp).toBeCloseTo(415);
    w.damage(t, 100, 1, 0, 0);
    expect(t.hp).toBeCloseTo(315);
  });
  it('explosions hurt friends, less than enemies', () => {
    const w = world(), a = w.players()[0]!, e = dummy(w, 'gunner', 3, 8);
    e.x = a.x; e.y = a.y; e.hp = 500;
    w.explode(a.x, a.y, 50, 100, 0);
    expect(a.hp).toBeLessThan(60);
    expect(500 - e.hp).toBeGreaterThan(100 - a.hp);
  });
  it('bodies hop when shot, do not stop bullets and earn nothing', () => {
    const w = world({}, undefined, 'rifle', 1), u = w.players()[0]!, dead = dummy(w, 'infantry', 5, 8), behind = dummy(w, 'infantry', 8, 8);
    behind.hp = 200; // lives long enough for several bullets to pass over the body
    w.kill(dead, 0, 0);
    run(w, 0.5);
    const x = dead.x, kills = u.kills;
    w.events.length = 0;
    for (let i = 0; i < 240 && behind.alive; i++) { w.setFire([u.id], behind.x, behind.y, true); w.step(); }
    expect(w.events.filter((e) => e.t === 'jolt' && e.id === dead.id).length).toBeGreaterThan(1);
    expect(dead.x).toBeGreaterThan(x);
    expect([behind.alive, dead.alive, u.kills]).toEqual([false, false, kills + 1]);
    w.setFire([u.id], 0, 0, false);
    run(w, 0.3);
    w.events.length = 0;
    w.explode(dead.x + 10, dead.y, 50, 50, 0);
    expect([dead.hits, w.wasted, w.complaints]).toEqual([7, 0, 1]); // stray bullets did not count, the blast did
    expect(w.events.some((e) => e.t === 'jolt' && e.n! > 3)).toBe(true);
  });
  it('deliberate shots take a body apart stage by stage and end up on the bill', () => {
    expect([0, 1, 2, 3, 5, 7, 8, 9, 30].map(corpseStage)).toEqual([0, 1, 1, 2, 3, 4, 4, 5, 5]);
    const w = world({}, undefined, 'smg', 1), u = w.players()[0]!, dead = dummy(w, 'infantry', 5, 8);
    w.kill(dead, 0, 0);
    run(w, 0.5);
    const seen = new Set<number>();
    for (let i = 0; i < 360; i++) { w.setFire([u.id], dead.x, dead.y, true); w.step(); seen.add(corpseStage(dead.hits)); }
    expect([...seen]).toEqual([0, 1, 2, 3, 4, 5]);
    expect(w.complaints).toBe(1);
    expect(w.wasted).toBeGreaterThanOrEqual(9);
  });
  it('a colonel shoots straighter and farther than a recruit, but dies just as easily', () => {
    const test = (rank: number): { wide: number; reach: number; hp: number } => {
      const w = new World(lab(), squadOf(1, 'smg', rank)), u = w.players()[0]!;
      let wide = 0, n = 0, reach = 0;
      for (let i = 0; i < 400; i++) { u.mag = 30; u.cool = 0; w.shots.length = 0; w.fire(u, u.x + 200, u.y, w.skill(u).spread); const s = w.shots[0]!; wide += Math.abs(Math.atan2(s.vy, s.vx)); reach = s.left; n++; }
      return { wide: wide / n, reach, hp: u.maxHp };
    };
    const a = test(0), b = test(9);
    expect(b.wide / a.wide).toBeGreaterThan(0.45);
    expect(b.wide / a.wide).toBeLessThan(0.65);
    expect(b.reach / a.reach).toBeCloseTo(1.15);
    expect(b.hp).toBe(a.hp);
  });
  it('barrels chain', () => {
    const w = world({ props: [{ type: 'barrel', x: 14, y: 8, n: 4 }] });
    w.damageProp(w.map.props[0]!, 99, 0);
    run(w, 2);
    expect(w.map.props.filter((p) => p.alive)).toHaveLength(0);
  });
  it.each(PRIMARIES)('%s kills an infantryman and credits the shooter', (id) => {
    const w = world({}, undefined, id, 1), u = w.players()[0]!, e = dummy(w, 'infantry', 5, 8);
    for (let i = 0; i < 900 && e.alive; i++) { w.setFire([u.id], e.x, e.y, true); w.step(); }
    expect([e.alive, u.kills]).toEqual([false, 1]);
  });
  it.each(['rocket', 'gl', 'grenade', 'mine'])('%s kills', (id) => {
    const w = world({}, undefined, 'smg', 1), u = w.players()[0]!, e = dummy(w, 'infantry', 7, 8);
    u.ai = null; u.mag = 0; u.reserve = 0; u.spareMag = 0; u.spare = '';
    if (id === 'mine') { e.x = u.x + 60; w.useSpecial([u.id], u.x, u.y, id); u.x -= 80; run(w, 2); e.x = u.x + 80; } else expect(w.useSpecial([u.id], e.x, e.y, id)).toBe(true);
    run(w, 3);
    expect([e.alive, w.specials[id]]).toEqual([false, 8]);
  });
  it('specials fire only what was asked for and never switch by themselves', () => {
    const w = world(), ids = w.players().map((u) => u.id);
    expect(w.special).toBe('rocket');
    w.specials = { rocket: 1, grenade: 3, gl: 0, smoke: 0, mine: 0 };
    expect(w.useSpecial(ids, px(12), px(8), 'grenade')).toBe(true);
    expect([w.specials.rocket, w.specials.grenade, w.special]).toEqual([1, 2, 'rocket']);
    run(w, 2);
    expect(w.useSpecial(ids, px(12), px(8))).toBe(true);
    run(w, 2);
    expect(w.useSpecial(ids, px(12), px(8))).toBe(false);
    expect([w.specials.rocket, w.specials.grenade, w.special]).toEqual([0, 2, 'rocket']);
    w.cycleSpecial();
    expect(w.special).toBe('grenade');
  });
  it('smoke blocks sight, then clears', () => {
    const w = world();
    w.useSpecial([w.players()[0]!.id], px(8), px(8), 'smoke');
    run(w, 3);
    expect(w.los(px(3), px(8), px(13), px(8))).toBe(false);
    run(w, 14);
    expect(w.los(px(3), px(8), px(13), px(8))).toBe(true);
  });
  it('falls back to the pistol when the main weapon is dry', () => {
    const w = world(), u = w.players()[0]!;
    u.mag = 0; u.reserve = 0;
    for (let i = 0; i < 60; i++) { w.setFire([u.id], px(12), px(8), true); w.step(); }
    expect(u.weapon).toBe('pistol');
  });
});

describe('enemies', () => {
  it('do not know where you are behind a wall, but hear loud guns', () => {
    const mk = (weapon: string): string => {
      const w = world({ props: [{ type: 'wall', x: 6, y: 0, n: 16, dx: 0, dy: 1 }], enemies: [{ type: 'guard', x: 9, y: 8 }] }, undefined, weapon, 1), u = w.players()[0]!;
      run(w, 2);
      for (let i = 0; i < 40; i++) { w.setFire([u.id], u.x - 50, u.y, true); w.step(); }
      return w.units.find((e) => e.team === 1)!.ai!.state;
    };
    expect(mk('smg')).toBe('ALERT');
    expect(mk('ssmg')).toBe('IDLE');
  });
  it('attack what they see', () => {
    const w = world({ enemies: [{ type: 'infantry', x: 8, y: 8, n: 3 }] }, undefined, 'smg', 1);
    w.players()[0]!.hp = 9999;
    run(w, 5);
    expect(w.players()[0]!.hp).toBeLessThan(9999);
  });
});

describe('holes', () => {
  const holes = (o: Partial<MissionDef> = {}): World => world({ areas: [{ kind: 'trench', pts: [[10, 2], [10, 14]], width: 1 }], ...o }, undefined, 'smg', 1);
  const at = (w: World, depth: number): [number, number] => { for (let x = 260; x < 380; x++) if (pitAt(w.map, x, px(8)) === depth) return [x + 2, px(8)]; throw new Error('no hole'); };
  it('holes are small real shapes: a trench about a tile wide, a foxhole for two', () => {
    const t = holes(), f = world({ areas: [{ kind: 'foxhole', x: 10, y: 7, w: 2, h: 2 }] });
    const width = (w: World, y: number): number[] => [1, 2].map((k) => Array.from({ length: 200 }, (_, i) => pitAt(w.map, 230 + i, y)).filter((v) => v >= k).length);
    expect(width(t, px(8)).map((v) => Math.abs(v - 0.5)).map(Math.round)).toEqual([27, 11]); // 28 and 12 px measured on whole pixels
    const fw = width(f, 8 * 32);
    expect(fw[0]).toBeLessThanOrEqual(31);
    expect(fw[1]).toBeGreaterThan(8);
  });
  it('no designed foxhole or trench lies on a road (blasts may still dig there)', () => {
    for (const d of MISSIONS) {
      const m = buildMap(d);
      for (const h of m.holes) for (let ty = 0; ty < m.h; ty++) for (let tx = 0; tx < m.w; tx++) {
        if (m.terrain[ty * m.w + tx] !== T.ROAD) continue;
        for (let y = ty * 32 + 2; y < ty * 32 + 32; y += 4) for (let x = tx * 32 + 2; x < tx * 32 + 32; x += 4) expect(holeDistance(h, x, y) >= h.step, `${d.id} road tile ${tx},${ty}`).toBe(true);
      }
    }
  });
  it('a trench has a firing step and a bottom', () => {
    const w = holes(), u = w.players()[0]!;
    [u.x, u.y] = at(w, 1); expect([w.cover(u), w.canUse(u, 'smg')]).toEqual([1, true]);
    [u.x, u.y] = at(w, 2); expect([w.cover(u), w.canUse(u, 'smg'), w.canUse(u, 'rocket'), w.canUse(u, 'grenade')]).toEqual([2, false, false, true]);
    w.setFire([u.id], u.x + 200, u.y, true); run(w, 0.5);
    expect(w.shotsFired).toBe(0);
    expect(w.useSpecial([u.id], u.x + 120, u.y, 'grenade')).toBe(true);
  });
  it('bullets from afar never reach the bottom and often stop at the firing step', () => {
    const hits = (depth: number): number => {
      const w = holes(), e = dummy(w, 'infantry', 10, 8), u = w.players()[0]!;
      [e.x, e.y] = at(w, depth); e.hp = 1e6; u.x = px(3); u.y = e.y;
      for (let i = 0; i < 600; i++) { u.mag = 30; w.setFire([u.id], e.x, e.y, true); w.step(); }
      return 1e6 - e.hp;
    };
    const open = (() => { const w = world({}, undefined, 'smg', 1), e = dummy(w, 'infantry', 8, 8), u = w.players()[0]!; e.hp = 1e6; for (let i = 0; i < 600; i++) { u.mag = 30; w.setFire([u.id], e.x, e.y, true); w.step(); } return 1e6 - e.hp; })();
    expect(hits(2)).toBe(0);
    expect(hits(1)).toBeLessThan(open * 0.6);
    expect(hits(1)).toBeGreaterThan(0);
  });
  it('a grenade inside the hole is worse than out in the open', () => {
    const blast = (inside: boolean): number => { const w = holes(), u = w.players()[0]!; [u.x, u.y] = at(w, 2); if (!inside) u.x = px(3); w.explode(inside ? u.x : u.x + 30, u.y, 54, 60, 0); return 100 - u.hp; };
    expect(blast(true)).toBeGreaterThan(blast(false));
  });
  it('rockets dig holes, fuel tanks dig deep ones, water and concrete stay flat', () => {
    const w = world({ areas: [{ kind: 'floor', x: 18, y: 2, w: 4, h: 4 }, { kind: 'lake', x: 2, y: 2, w: 4, h: 4 }] });
    w.explode(px(12), px(10), 58, 150, 0);
    expect([pitAt(w.map, px(12), px(10)), pitAt(w.map, px(12) + 14, px(10))]).toEqual([1, 0]);
    w.explode(px(14), px(12) + 40, 92, 160, 0);
    expect([pitAt(w.map, px(14), px(12) + 40), pitAt(w.map, px(14) + 14, px(12) + 40), pitAt(w.map, px(14) + 24, px(12) + 40)]).toEqual([2, 1, 0]);
    w.explode(px(19), px(3), 58, 150, 0); w.explode(px(4), px(4), 58, 150, 0); w.explode(px(8), px(12), 54, 100, 0);
    expect([pitAt(w.map, px(19), px(3)), pitAt(w.map, px(4), px(4)), pitAt(w.map, px(8), px(12))]).toEqual([0, 0, 0]);
  });
  it('an enemy at the bottom climbs to the firing step to fight', () => {
    const w = holes(), e = w.addUnit('infantry', 1, ...at(w, 2)), u = w.players()[0]!;
    u.x = e.x + 30; u.y = e.y; u.hp = 1e6; u.mag = 0; u.reloadT = 99;
    run(w, 4);
    expect(w.cover(e)).toBe(1);
  });
  it('vehicles cannot drive into the bottom of a trench', () => {
    const w = holes({ vehicles: [{ type: 'jeep', x: 4, y: 8 }] }), v = w.units.find((u) => u.def.veh)!;
    expect(w.passFor(v)(...at(w, 2).map((n) => Math.floor(n / TILE)) as [number, number])).toBe(false);
  });
});

describe('vehicles', () => {
  it('can be boarded, driven and left', () => {
    const w = world({ vehicles: [{ type: 'jeep', x: 4, y: 9 }] }), ids = w.players().map((u) => u.id), v = w.units.find((u) => u.def.veh)!;
    w.interact(ids);
    expect([v.crew.length, v.team]).toEqual([2, 0]);
    w.orderMove(ids, px(19), px(9));
    run(w, 7);
    expect(v.x).toBeGreaterThan(px(16));
    w.interact(ids);
    expect([v.crew.length, v.team, w.players()[0]!.inside]).toEqual([0, 2, 0]);
    expect(Math.hypot(w.players()[0]!.x - v.x, w.players()[0]!.y - v.y)).toBeLessThan(70);
  });
  it('boats need water, crews survive or die once', () => {
    const w = world({ areas: [{ kind: 'lake', x: 6, y: 2, w: 16, h: 12 }], vehicles: [{ type: 'boat', x: 9, y: 8 }] }), v = w.units.find((u) => u.def.veh)!, p = w.players();
    p.forEach((u) => { u.x = v.x - 50; u.y = v.y; });
    w.interact(p.map((u) => u.id));
    expect(v.crew).toHaveLength(2);
    w.orderMove([p[0]!.id], px(17), px(8));
    run(w, 5);
    expect(v.x).toBeGreaterThan(px(14));
    w.kill(v, 0, 0);
    run(w, 1);
    expect(p.every((u) => u.inside === 0)).toBe(true);
    expect(w.events.filter((e) => e.t === 'death' && p.some((u) => u.id === e.id)).length).toBeLessThanOrEqual(2);
  });
});

describe('objectives', () => {
  const foe = { type: 'guard', x: 20, y: 2, tag: 'a' };
  it('eliminate, vehicles, destroy', () => {
    const a = world({ enemies: [foe] }, { type: 'eliminate', text: 't' });
    run(a, 0.1);
    expect(a.outcome).toBe('playing');
    a.kill(a.units.find((u) => u.team === 1)!, 0, 0); run(a, 0.1);
    expect(a.outcome).toBe('success');
    const b = world({ enemies: [{ type: 'tank', x: 20, y: 2, tag: 't' }, foe] }, { type: 'vehicles', tag: 't', text: 't' });
    b.kill(b.units.find((u) => u.tag === 't')!, 0, 0); run(b, 0.1);
    expect(b.outcome).toBe('success');
    const c = world({ props: [{ type: 'hut', x: 18, y: 10, tag: 'h' }] }, { type: 'destroy', tag: 'h', text: 't' });
    c.damageProp(c.map.props[0]!, 999, 0); run(c, 0.1);
    expect(c.outcome).toBe('success');
  });
  it('capture needs a clear zone, extract needs everybody', () => {
    const zone = { x: 3, y: 8, r: 3 }, a = world({}, { type: 'capture', zone, text: 't' }), e = dummy(a, 'infantry', 4, 8);
    e.hp = 1e9; run(a, 6);
    expect(a.outcome).toBe('playing');
    a.kill(e, 0, 0); run(a, 6);
    expect(a.outcome).toBe('success');
    const b = world({}, { type: 'extract', zone: { x: 18, y: 8, r: 2 }, text: 't' });
    b.players()[0]!.x = px(18); run(b, 0.1);
    expect(b.outcome).toBe('playing');
    b.players()[1]!.x = px(18); run(b, 0.1);
    expect(b.outcome).toBe('success');
  });
  it('holding a zone triggers the counterattack once', () => {
    const w = world({ enemies: [{ type: 'infantry', x: 20, y: 8, n: 2, counter: 1 }] }, { type: 'capture', seconds: 20, zone: { x: 3, y: 8, r: 3 }, text: 't' });
    run(w, 0.5);
    expect(w.units.filter((u) => u.team === 1)).toHaveLength(0);
    run(w, 2);
    expect(w.units.filter((u) => u.team === 1)).toHaveLength(2);
  });
  it('survive and protect', () => {
    const o: ObjectiveDef = { type: 'survive', seconds: 2, protect: 'r', text: 't' }, props = [{ type: 'radio', x: 12, y: 8, tag: 'r' }], a = world({ props }, o), b = world({ props }, o);
    run(a, 2.2);
    expect(a.outcome).toBe('success');
    b.damageProp(b.map.props[0]!, 9999, 0); run(b, 0.1);
    expect(b.outcome).toBe('failed');
  });
  it('rescue: follows home, fails when the prisoner dies', () => {
    const o: ObjectiveDef = { type: 'rescue', tag: 'c', zone: { x: 3, y: 8, r: 2 }, text: 't' }, props = [{ type: 'cage', x: 12, y: 8, tag: 'c' }], a = world({ props }, o), ids = a.players().map((u) => u.id);
    a.orderMove(ids, px(12), px(8)); run(a, 6);
    expect(a.units.find((u) => u.def.id === 'prisoner')!.follow).toBeGreaterThan(0);
    a.orderMove(ids, px(3), px(8)); run(a, 8);
    expect(a.outcome).toBe('success');
    const b = world({ props }, o);
    b.kill(b.units.find((u) => u.def.id === 'prisoner')!, 0, 0); run(b, 0.1);
    expect(b.outcome).toBe('failed');
  });
  it('convoy: escapes or burns', () => {
    const o: ObjectiveDef = { type: 'convoy', tag: 'v', text: 't' }, enemies = [{ type: 'jeep', x: 16, y: 2, tag: 'v', at: 0.5, patrol: [[20, 2], [20, 5]] as [number, number][] }], a = world({ enemies }, o), b = world({ enemies }, o);
    a.players().forEach((u) => { u.hp = 1e9; }); run(a, 12);
    expect(a.outcome).toBe('failed');
    run(b, 1);
    b.kill(b.units.find((u) => u.tag === 'v')!, 0, 0); run(b, 0.1);
    expect(b.outcome).toBe('success');
  });
  it('losing the squad fails the mission', () => {
    const w = world();
    for (const u of w.players()) w.kill(u, 0, 0);
    run(w, 0.1);
    expect(w.outcome).toBe('failed');
  });
});

describe('bot', () => {
  it.each(MISSIONS.map((m) => [m.id, m] as const))('can finish %s', (_id, m) => {
    let won = false;
    for (let s = 1; s <= 14 && !won; s++) won = playBot(m, { seed: s, rank: 2, weapon: s % 2 && m.squad > 2 ? 'rifle' : 'smg', limit: 320 }).outcome === 'success';
    expect(won).toBe(true);
  });
});
