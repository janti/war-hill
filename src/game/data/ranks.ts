export interface Rank { name: string; short: string; xp: number; pips: number; glyph: string }
export const RANKS: readonly Rank[] = [
  { name: 'Recruit', short: 'RCT', xp: 0, pips: 0, glyph: '' },
  { name: 'Private', short: 'PVT', xp: 30, pips: 1, glyph: '▲' },
  { name: 'Private First Class', short: 'PFC', xp: 90, pips: 2, glyph: '▲' },
  { name: 'Corporal', short: 'CPL', xp: 170, pips: 3, glyph: '▲' },
  { name: 'Sergeant', short: 'SGT', xp: 280, pips: 4, glyph: '▲' },
  { name: 'Staff Sergeant', short: 'SSG', xp: 420, pips: 1, glyph: '▮' },
  { name: 'Lieutenant', short: 'LT', xp: 600, pips: 2, glyph: '▮' },
  { name: 'Captain', short: 'CPT', xp: 820, pips: 3, glyph: '▮' },
  { name: 'Major', short: 'MAJ', xp: 1080, pips: 1, glyph: '★' },
  { name: 'Colonel', short: 'COL', xp: 1400, pips: 2, glyph: '★' },
];
export const XP = { participation: 10, survival: 20, kill: 4, objective: 25, optional: 15 } as const;

export function rankForXp(xp: number): number {
  let r = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i]!.xp) r = i;
  return r;
}
/** Grows evenly and is capped at Colonel: 45% tighter aim, 30% faster reload, 25% faster reaction, 15% longer range. Never health or damage: veterans must stay mortal. */
export function rankBonus(rank: number): { spread: number; reload: number; reaction: number; range: number } {
  const k = Math.min(Math.max(rank, 0), 9) / 9;
  return { spread: 1 - 0.45 * k, reload: 1 - 0.3 * k, reaction: 1 - 0.25 * k, range: 1 + 0.15 * k };
}
/** The bonuses in words, for the barracks and promotions. */
export function rankPerks(rank: number): string {
  const b = rankBonus(rank), pc = (v: number): string => `${Math.round(Math.abs(1 - v) * 100)}%`;
  return rank <= 0 ? 'No bonuses yet' : `${pc(b.spread)} tighter aim, ${pc(b.reload)} faster reload, ${pc(b.range)} longer range`;
}
export function insignia(rank: number): string {
  const r = RANKS[rank]!;
  return r.glyph.repeat(r.pips);
}
