import { DIFFICULTIES } from './data/difficulty.ts';
import { MISSIONS, OPENING_MISSIONS } from './data/missions.ts';
import { WEAPONS } from './data/weapons.ts';
import type { Campaign, Soldier } from './campaign.ts';

export const SAVE_VERSION = 3;
export const KEYS = { save: 'warhill.save', backup: 'warhill.save.prev', corrupt: 'warhill.save.corrupt', settings: 'warhill.settings', slot: 'warhill.slot' } as const;
/** Slot 1 uses the original keys, so campaigns from before the slots simply are in slot 1. */
export const SLOTS = [1, 2, 3] as const;
export type Slot = (typeof SLOTS)[number];
const slotKeys = (n: Slot): { save: string; backup: string; corrupt: string } => { const s = n === 1 ? '' : `.${n}`; return { save: KEYS.save + s, backup: KEYS.backup + s, corrupt: KEYS.corrupt + s }; };
export function currentSlot(store: Store): Slot { try { return SLOTS.find((n) => String(n) === store.getItem(KEYS.slot)) ?? 1; } catch { return 1; } }
export function selectSlot(store: Store, n: Slot): void { try { store.setItem(KEYS.slot, String(n)); } catch { /* not fatal */ } }
/** A look into a slot without repairing or copying anything. */
export function peekSlot(store: Store, n: Slot): Campaign | null { try { const raw = store.getItem(slotKeys(n).save); return raw ? parse(raw) : null; } catch { return null; } }
/** Exported files are the save itself; imports pass the same validation and migrations. */
export const MAX_IMPORT = 2_000_000;
export const importCampaign = (text: string): Campaign | null => (text.length > MAX_IMPORT ? null : parse(text));
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface LoadResult { campaign: Campaign | null; notice: string | null }

const int = (v: unknown, min = 0): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function validSoldier(s: unknown): s is Soldier {
  if (!obj(s)) return false;
  if (!int(s.id, 1) || typeof s.name !== 'string' || !int(s.xp) || !int(s.personality) || !int(s.attempted) || !int(s.survived) || !int(s.kills)) return false;
  if (typeof s.weapon !== 'string' || WEAPONS[s.weapon]?.slot !== 'primary') return false;
  if (s.status === 'active') return s.death === undefined;
  return s.status === 'dead' && obj(s.death) && int(s.death.order) && typeof s.death.epitaph === 'string' && typeof s.death.missionName === 'string';
}

export function validateCampaign(c: unknown): c is Campaign {
  if (!obj(c)) return false;
  if (typeof c.id !== 'string' || typeof c.difficulty !== 'string' || !Object.hasOwn(DIFFICULTIES, c.difficulty)) return false;
  if (!int(c.seed) || !int(c.mission) || c.mission > MISSIONS.length || !int(c.recruits) || !int(c.nextId, 1) || !int(c.nextRun, 1)) return false;
  if (!Array.isArray(c.soldiers) || !c.soldiers.every(validSoldier)) return false;
  const list = c.soldiers as Soldier[];
  if (new Set(list.map((s) => s.id)).size !== list.length || list.some((s) => s.id >= (c.nextId as number))) return false;
  const dead = list.filter((s) => s.status === 'dead');
  if (new Set(dead.map((s) => s.death!.order)).size !== dead.length) return false;
  const ids = (v: unknown): boolean => Array.isArray(v) && v.length <= 5 && v.every((i) => list.some((s) => s.id === i));
  if (!ids(c.squad)) return false;
  if (c.active !== null && !(obj(c.active) && int(c.active.runId, 1) && int(c.active.mission) && ids(c.active.participants))) return false;
  return obj(c.stats) && int(c.stats.attempts) && int(c.stats.wins) && typeof c.stats.seconds === 'number' && (c.stats.complaints === undefined || int(c.stats.complaints));
}

export const serialize = (c: Campaign): string => JSON.stringify({ version: SAVE_VERSION, campaign: c });

/** Upgrades older envelopes step by step. Returns null for anything unusable. */
export function parse(raw: string): Campaign | null {
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!obj(data) || !int(data.version, 1) || data.version > SAVE_VERSION || !obj(data.campaign)) return null;
  const c = data.campaign;
  if (data.version === 1) {
    // v1 had no campaign statistics and no run counter.
    c.stats ??= { attempts: 0, wins: int(c.mission) ? c.mission : 0, seconds: 0 };
    c.nextRun ??= obj(c.active) && int(c.active.runId) ? c.active.runId + 1 : 1;
  }
  if (data.version < 3) {
    // Four easy missions were added in front. Anybody already past the first mission keeps their place.
    const move = (o: Record<string, unknown>): void => { if (int(o.mission, 1)) o.mission += OPENING_MISSIONS; };
    move(c);
    if (obj(c.active)) move(c.active);
  }
  return validateCampaign(c) ? c : null;
}

export function saveCampaign(store: Store, c: Campaign, slot: Slot = 1): boolean {
  const k = slotKeys(slot);
  try {
    const next = serialize(c), prev = store.getItem(k.save);
    if (prev === next) return true;
    if (prev && parse(prev)) store.setItem(k.backup, prev);
    store.setItem(k.save, next);
    return true;
  } catch { return false; }
}

export function loadCampaign(store: Store, slot: Slot = 1): LoadResult {
  const k = slotKeys(slot);
  let raw: string | null = null;
  try { raw = store.getItem(k.save); } catch { return { campaign: null, notice: 'This browser blocks storage. Progress will not be saved.' }; }
  if (!raw) return { campaign: null, notice: null };
  const c = parse(raw);
  if (c) return { campaign: c, notice: null };
  try { store.setItem(k.corrupt, raw); } catch { /* storage full: the original is still under the save key */ }
  const prev = store.getItem(k.backup), old = prev ? parse(prev) : null;
  return old
    ? { campaign: old, notice: 'The save was damaged. The previous save was restored; the damaged one was kept.' }
    : { campaign: null, notice: 'The save was damaged and could not be read. A copy was kept.' };
}

export interface Settings { master: number; music: number; effects: number; mute: boolean; blood: number; shake: boolean; /** Light, cast shadows and glows. */ modern: boolean }
export const DEFAULT_SETTINGS: Settings = { master: 0.7, music: 0.5, effects: 0.8, mute: false, blood: 1, shake: true, modern: true };
export function loadSettings(store: Store): Settings {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const d: unknown = JSON.parse(store.getItem(KEYS.settings) ?? '{}');
    if (!obj(d)) return out;
    for (const k of ['master', 'music', 'effects', 'blood'] as const) {
      const v = d[k];
      if (typeof v === 'number' && v >= 0 && v <= 2) out[k] = v;
    }
    if (typeof d.mute === 'boolean') out.mute = d.mute;
    if (typeof d.shake === 'boolean') out.shake = d.shake;
    if (typeof d.modern === 'boolean') out.modern = d.modern;
  } catch { /* defaults */ }
  return out;
}
export function saveSettings(store: Store, s: Settings): void {
  try { store.setItem(KEYS.settings, JSON.stringify(s)); } catch { /* not fatal */ }
}
