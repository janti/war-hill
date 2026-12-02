import { DIFFICULTIES, type DifficultyId } from './data/difficulty.ts';
import { RANKS, XP, rankForXp } from './data/ranks.ts';
import { EPITAPHS, FIRST, LAST } from './data/text.ts';
import { Rng } from './sim/rng.ts';

/** Pure campaign rules. Every mutation that a page refresh could repeat is idempotent. */
export interface Death { missionId: string; missionName: string; epitaph: string; order: number }
export interface Soldier {
  id: number; name: string; xp: number; weapon: string; personality: number;
  attempted: number; survived: number; kills: number;
  status: 'active' | 'dead'; death?: Death;
}
export interface ActiveRun { runId: number; mission: number; participants: number[] }
export interface Campaign {
  id: string; difficulty: DifficultyId; seed: number;
  /** Index of the next mission; equals the mission count when the campaign is won. */
  mission: number;
  recruits: number; nextId: number; nextRun: number;
  soldiers: Soldier[]; squad: number[];
  active: ActiveRun | null;
  stats: { attempts: number; wins: number; seconds: number; /** Letters from the dead. */ complaints?: number };
}
export interface RunResult { success: boolean; seconds: number; kills: Record<number, number>; optional: boolean; complaints?: number }
export interface Promotion { id: number; from: number; to: number }
export interface Debrief { success: boolean; survivors: number[]; casualties: number[]; promotions: Promotion[]; kills: number; seconds: number; optional: boolean; recruits: number }

export const MAX_SQUAD = 5;
export const rankOf = (s: Soldier): number => rankForXp(s.xp);
export const rankName = (s: Soldier): string => RANKS[rankOf(s)]!.name;
export const living = (c: Campaign): Soldier[] => c.soldiers.filter((s) => s.status === 'active');
export const fallen = (c: Campaign): Soldier[] => c.soldiers.filter((s) => s.status === 'dead').sort((a, b) => a.death!.order - b.death!.order);
export const soldier = (c: Campaign, id: number): Soldier | undefined => c.soldiers.find((s) => s.id === id);
export const isOver = (c: Campaign): boolean => living(c).length === 0 && c.recruits === 0;

export function newCampaign(difficulty: DifficultyId, seed: number): Campaign {
  return {
    id: `c${seed.toString(36)}`, difficulty, seed, mission: 0, recruits: DIFFICULTIES[difficulty].recruits,
    nextId: 1, nextRun: 1, soldiers: [], squad: [], active: null, stats: { attempts: 0, wins: 0, seconds: 0 },
  };
}

export function recruit(c: Campaign): Soldier | null {
  if (c.recruits <= 0) return null;
  const id = c.nextId++;
  c.recruits--;
  const rng = new Rng(c.seed + id * 7919);
  const used = new Set(c.soldiers.map((s) => s.name));
  let name = '';
  for (let i = 0; i < 40 && (!name || used.has(name)); i++) name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
  const s: Soldier = { id, name, xp: 0, weapon: 'smg', personality: rng.int(0, 7), attempted: 0, survived: 0, kills: 0, status: 'active' };
  c.soldiers.push(s);
  return s;
}

/** Soldiers missing before the next mission can be fully staffed. */
export function vacancies(c: Campaign, size: number): number {
  return Math.min(c.recruits, Math.max(0, Math.min(size, MAX_SQUAD) - living(c).length));
}
export function recruitReplacements(c: Campaign, size: number): Soldier[] {
  const out: Soldier[] = [];
  for (let n = vacancies(c, size); n > 0; n--) { const s = recruit(c); if (s) out.push(s); }
  fillSquad(c, size);
  return out;
}
/** Keep the player's picks, then add the most experienced soldiers available. */
export function fillSquad(c: Campaign, size: number): void {
  const max = Math.min(size, MAX_SQUAD);
  const picks = [...new Set(c.squad)].filter((id) => soldier(c, id)?.status === 'active').slice(0, max);
  for (const s of living(c).sort((a, b) => b.xp - a.xp || a.id - b.id)) if (picks.length < max && !picks.includes(s.id)) picks.push(s.id);
  c.squad = picks;
}
export function toggleSquad(c: Campaign, id: number, size: number): boolean {
  if (c.squad.includes(id)) { c.squad = c.squad.filter((x) => x !== id); return true; }
  if (c.squad.length >= Math.min(size, MAX_SQUAD) || soldier(c, id)?.status !== 'active') return false;
  c.squad = [...c.squad, id];
  return true;
}

/**
 * Starts a mission, or resumes the run interrupted by a closed browser: same run id,
 * surviving participants only, no second "attempted" credit.
 */
export function beginMission(c: Campaign): ActiveRun | null {
  if (c.active) {
    c.active.participants = c.active.participants.filter((id) => soldier(c, id)?.status === 'active');
    if (c.active.participants.length) return c.active;
    c.active = null;
  }
  const ids = c.squad.filter((id) => soldier(c, id)?.status === 'active').slice(0, MAX_SQUAD);
  if (!ids.length) return null;
  for (const id of ids) soldier(c, id)!.attempted++;
  c.stats.attempts++;
  c.active = { runId: c.nextRun++, mission: c.mission, participants: ids };
  return c.active;
}

/** Records a death once. Returns false when it was already recorded. */
export function recordDeath(c: Campaign, id: number, kills: number, missionId: string, missionName: string): boolean {
  const s = soldier(c, id);
  if (!s || s.status === 'dead') return false;
  s.status = 'dead';
  s.kills += kills;
  s.xp += kills * XP.kill;
  const order = c.soldiers.filter((x) => x.status === 'dead').length - 1;
  s.death = { missionId, missionName, order, epitaph: new Rng(c.seed + id * 104729).pick(EPITAPHS) };
  c.squad = c.squad.filter((x) => x !== id);
  return true;
}

/** Closes a run once. A second call for the same run returns null and changes nothing. */
export function finishMission(c: Campaign, runId: number, r: RunResult): Debrief | null {
  if (!c.active || c.active.runId !== runId) return null;
  const run = c.active;
  c.active = null;
  const survivors: number[] = [], casualties: number[] = [], promotions: Promotion[] = [];
  let kills = 0;
  for (const id of run.participants) {
    const s = soldier(c, id)!;
    const k = r.kills[id] ?? 0;
    kills += k;
    if (s.status === 'dead') { casualties.push(id); continue; }
    survivors.push(id);
    const from = rankOf(s);
    s.kills += k;
    s.xp += k * XP.kill;
    if (r.success) {
      s.survived++;
      s.xp += XP.participation + XP.survival + XP.objective + (r.optional ? XP.optional : 0);
    }
    const to = rankOf(s);
    if (to > from) promotions.push({ id, from, to });
  }
  c.stats.seconds += r.seconds;
  if (r.complaints) c.stats.complaints = (c.stats.complaints ?? 0) + r.complaints;
  if (r.success) { c.stats.wins++; c.mission = run.mission + 1; }
  return { success: r.success, survivors, casualties, promotions, kills, seconds: r.seconds, optional: r.optional, recruits: c.recruits };
}
