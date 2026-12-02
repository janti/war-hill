import { describe, expect, it } from 'vitest';
import { beginMission, fallen, fillSquad, finishMission, isOver, living, newCampaign, rankOf, recordDeath, recruitReplacements, toggleSquad, vacancies } from '../../src/game/campaign.ts';
import { RANKS, rankBonus, rankForXp, rankPerks } from '../../src/game/data/ranks.ts';
import { currentSlot, importCampaign, KEYS, loadCampaign, parse, peekSlot, selectSlot, saveCampaign, serialize, type Store } from '../../src/game/save.ts';

const start = (n = 3) => { const c = newCampaign('standard', 42); recruitReplacements(c, n); return c; };
const die = (c: ReturnType<typeof start>, id: number) => recordDeath(c, id, 2, 'm1', 'First Day at Work');
const mem = (): Store & { d: Map<string, string> } => {
  const d = new Map<string, string>();
  return { d, getItem: (k) => d.get(k) ?? null, setItem: (k, v) => void d.set(k, v), removeItem: (k) => void d.delete(k) };
};

describe('recruits', () => {
  it('starts with the difficulty pool and consumes one per soldier', () => {
    expect([newCampaign('weekend', 1).recruits, newCampaign('standard', 1).recruits, newCampaign('grinder', 1).recruits]).toEqual([150, 100, 60]);
    const c = start(3);
    expect(c.recruits).toBe(97);
    expect(new Set(c.soldiers.map((s) => s.id)).size).toBe(3);
  });
  it('replaces only casualties, never returns the dead, ends when nobody is left', () => {
    const c = start(3);
    die(c, 1);
    expect(vacancies(c, 3)).toBe(1);
    recruitReplacements(c, 3);
    expect([c.recruits, living(c).length, c.soldiers.length]).toEqual([96, 3, 4]);
    expect(c.recruits + c.soldiers.length).toBe(100);
    c.recruits = 0;
    for (const s of living(c)) die(c, s.id);
    expect(isOver(c)).toBe(true);
    expect(recruitReplacements(c, 3)).toEqual([]);
  });
  it('never exceeds five and keeps the player picks', () => {
    const c = start(8);
    expect(living(c)).toHaveLength(5);
    c.squad = [4];
    fillSquad(c, 9);
    expect(c.squad).toHaveLength(5);
    expect(c.squad[0]).toBe(4);
    c.squad = [1, 2];
    expect(toggleSquad(c, 3, 2)).toBe(false);
  });
});

describe('ranks', () => {
  it('follows thresholds with capped bonuses', () => {
    expect(RANKS).toHaveLength(10);
    RANKS.forEach((r, i) => { expect(rankForXp(r.xp)).toBe(i); if (i) expect(rankForXp(r.xp - 1)).toBe(i - 1); });
    expect(rankBonus(50)).toEqual(rankBonus(9));
    expect(Object.values(rankBonus(0))).toEqual([1, 1, 1, 1]);
    const top = rankBonus(9);
    expect([top.spread, top.reload, top.reaction, top.range].map((v) => Math.round(v * 100))).toEqual([55, 70, 75, 115]);
    expect(rankPerks(9)).toBe('45% tighter aim, 30% faster reload, 15% longer range');
  });
});

describe('missions and death', () => {
  it('awards experience once and advances', () => {
    const c = start(2), run = beginMission(c)!;
    const r = { success: true, seconds: 60, kills: { 1: 5 }, optional: false };
    const d = finishMission(c, run.runId, r)!;
    expect(d.promotions.map((p) => p.id)).toContain(1);
    const xp = c.soldiers[0]!.xp;
    expect(xp).toBe(10 + 20 + 25 + 20);
    expect(finishMission(c, run.runId, r)).toBeNull();
    expect([c.soldiers[0]!.xp, c.mission]).toEqual([xp, 1]);
  });
  it('records a death and its grave exactly once, and failure resurrects nobody', () => {
    const c = start(2), run = beginMission(c)!;
    expect(die(c, 1)).toBe(true);
    expect(die(c, 1)).toBe(false);
    expect(c.soldiers[0]!.kills).toBe(2);
    const d = finishMission(c, run.runId, { success: false, seconds: 9, kills: { 1: 2 }, optional: false })!;
    expect(d.casualties).toEqual([1]);
    expect(c.soldiers[0]!.kills).toBe(2);
    expect(fallen(c).map((s) => s.death!.order)).toEqual([0]);
    expect([c.mission, rankOf(c.soldiers[1]!)]).toEqual([0, 0]);
  });
  it('collects complaints, and old saves simply have none', () => {
    const c = start(2), run = beginMission(c)!;
    finishMission(c, run.runId, { success: true, seconds: 1, kills: {}, optional: false, complaints: 3 });
    expect(c.stats.complaints).toBe(3);
    expect(parse(serialize(c))!.stats.complaints).toBe(3);
    expect(parse(serialize(start(1)))!.stats.complaints).toBeUndefined();
  });
  it('resumes an interrupted run with survivors and no second attempt', () => {
    const c = start(3), run = beginMission(c)!;
    die(c, 2);
    const back = parse(serialize(c))!;
    const again = beginMission(back)!;
    expect([again.runId, again.participants]).toEqual([run.runId, [1, 3]]);
    expect(back.soldiers[0]!.attempted).toBe(1);
    expect(back.stats.attempts).toBe(1);
  });
});

describe('saves', () => {
  it('round-trips and keeps a backup', () => {
    const s = mem(), c = start();
    saveCampaign(s, c);
    die(c, 1);
    saveCampaign(s, c);
    expect(loadCampaign(s).campaign).toEqual(c);
    expect(fallen(parse(s.d.get(KEYS.backup)!)!)).toHaveLength(0);
  });
  it('migrates version 1', () => {
    const c = JSON.parse(JSON.stringify(start())) as Record<string, unknown>;
    delete c.stats; delete c.nextRun;
    expect(parse(JSON.stringify({ version: 1, campaign: c }))?.stats.attempts).toBe(0);
  });
  it('moves version 2 campaigns past the new opening missions', () => {
    const at = (mission: number): number => parse(JSON.stringify({ version: 2, campaign: { ...start(), mission } }))!.mission;
    expect([at(0), at(1), at(9), at(18)]).toEqual([0, 5, 13, 22]);
    const c = { ...start(), mission: 3, active: { runId: 1, mission: 3, participants: [1] } };
    expect(parse(JSON.stringify({ version: 2, campaign: c }))!.active!.mission).toBe(7);
    expect(parse(serialize(c))!.mission).toBe(3);
  });
  it('keeps a corrupted save and falls back', () => {
    const s = mem();
    saveCampaign(s, start());
    const good = s.d.get(KEYS.save)!;
    s.d.set(KEYS.backup, good);
    s.d.set(KEYS.save, '{broken');
    const r = loadCampaign(s);
    expect(r.campaign).not.toBeNull();
    expect(r.notice).toBeTruthy();
    expect(s.d.get(KEYS.corrupt)).toBe('{broken');
    s.d.delete(KEYS.backup);
    expect(loadCampaign(s).campaign).toBeNull();
  });
  it('keeps three slots apart; old saves are slot 1', () => {
    const s = mem(), a = start(2), b = start(3);
    saveCampaign(s, a);
    expect([currentSlot(s), peekSlot(s, 1)?.soldiers.length, peekSlot(s, 2)]).toEqual([1, 2, null]);
    saveCampaign(s, b, 2);
    selectSlot(s, 2);
    expect([currentSlot(s), loadCampaign(s).campaign!.soldiers.length, loadCampaign(s, 2).campaign!.soldiers.length]).toEqual([2, 2, 3]);
    s.d.set('warhill.save.2', 'junk');
    expect(loadCampaign(s, 2).campaign).toBeNull();
    expect(loadCampaign(s, 1).campaign).toEqual(a);
    s.d.set('warhill.slot', '99');
    expect(currentSlot(s)).toBe(1);
  });
  it('imports what it exports and refuses everything else', () => {
    const c = start(3);
    die(c, 1);
    expect(importCampaign(serialize(c))).toEqual(c);
    for (const bad of ['', '[]', '{}', 'MZ\u0000', JSON.stringify({ version: 99, campaign: c }), JSON.stringify({ version: 3, campaign: { ...c, mission: 999 } }), JSON.stringify({ version: 3, campaign: { ...c, difficulty: 'toString' } }), ' '.repeat(2_000_001)]) expect(importCampaign(bad)).toBeNull();
  });
  it('rejects duplicated soldiers and graves', () => {
    const c = start();
    die(c, 1); die(c, 2);
    c.soldiers[1]!.death!.order = 0;
    expect(parse(serialize(c))).toBeNull();
    const d = start();
    d.soldiers.push({ ...d.soldiers[0]! });
    expect(parse(serialize(d))).toBeNull();
  });
});
