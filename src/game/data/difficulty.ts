export type DifficultyId = 'weekend' | 'standard' | 'grinder';
export interface Difficulty {
  id: DifficultyId; name: string; blurb: string; recruits: number;
  /** Multiplier on enemy reaction time. */ reaction: number;
  enemySpread: number; ammo: number; heavy: number;
}
export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  weekend: { id: 'weekend', name: 'Weekend Warrior', blurb: '150 recruits. The enemy had a late night.', recruits: 150, reaction: 1.45, enemySpread: 1.35, ammo: 1.5, heavy: 1.5 },
  standard: { id: 'standard', name: 'Standard Issue', blurb: '100 recruits. War as advertised.', recruits: 100, reaction: 1, enemySpread: 1, ammo: 1, heavy: 1 },
  grinder: { id: 'grinder', name: 'Meat Grinder', blurb: '60 recruits. Bring a shovel.', recruits: 60, reaction: 0.7, enemySpread: 0.8, ammo: 0.9, heavy: 0.67 },
};
