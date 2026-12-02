export type ProjectileType = 'bullet' | 'hitscan' | 'rocket' | 'lob' | 'flame' | 'mine';
export interface Weapon {
  id: string; displayName: string; slot: 'primary' | 'special' | 'mounted';
  damage: number; range: number; /** shots per second */ fireRate: number; /** radians */ spread: number;
  magazineSize: number; reloadTime: number; /** starting reserve rounds, -1 = endless */ reserve: number;
  projectileType: ProjectileType; projectileSpeed: number; blastRadius: number; pelletCount: number;
  movementModifier: number; soundId: string; spriteId: string; specialEffect?: 'smoke' | 'fire';
  /** Distance at which enemies hear it. */ noise: number;
  /** 0..1, how much armour it ignores. */ pierce: number;
  blurb: string;
}
type Optional = 'blastRadius' | 'pelletCount' | 'movementModifier' | 'pierce' | 'projectileSpeed';
type Def = Omit<Weapon, 'id' | Optional> & Partial<Pick<Weapon, Optional>>;
const w = (id: string, o: Def): Weapon => ({ blastRadius: 0, pelletCount: 1, movementModifier: 1, pierce: 0, projectileSpeed: 620, ...o, id });

const list: Weapon[] = [
  w('smg', { displayName: 'Submachine gun', slot: 'primary', damage: 13, range: 215, fireRate: 9, spread: 0.1, magazineSize: 30, reloadTime: 1.2, reserve: 360, projectileType: 'bullet', soundId: 'smg', spriteId: 'w_smg', noise: 260, blurb: 'Fast. Cheerful. Mostly accurate.' }),
  w('rifle', { displayName: 'Assault rifle', slot: 'primary', damage: 18, range: 270, fireRate: 6.5, spread: 0.06, magazineSize: 30, reloadTime: 1.6, reserve: 300, projectileType: 'bullet', projectileSpeed: 720, soundId: 'rifle', spriteId: 'w_rifle', noise: 300, movementModifier: 0.96, blurb: 'Does everything. Excels at nothing.' }),
  w('shotgun', { displayName: 'Shotgun', slot: 'primary', damage: 13, range: 135, fireRate: 1.5, spread: 0.2, magazineSize: 7, reloadTime: 1.9, reserve: 70, projectileType: 'bullet', projectileSpeed: 560, pelletCount: 8, soundId: 'shotgun', spriteId: 'w_shotgun', noise: 300, blurb: 'For close friends.' }),
  w('lmg', { displayName: 'Light machine gun', slot: 'primary', damage: 16, range: 285, fireRate: 12, spread: 0.12, magazineSize: 100, reloadTime: 3.4, reserve: 500, projectileType: 'bullet', projectileSpeed: 700, movementModifier: 0.8, soundId: 'lmg', spriteId: 'w_lmg', noise: 340, pierce: 0.15, blurb: 'Says a lot. Listens very little.' }),
  w('sniper', { displayName: 'Sniper rifle', slot: 'primary', damage: 90, range: 440, fireRate: 0.9, spread: 0.008, magazineSize: 5, reloadTime: 2.3, reserve: 45, projectileType: 'hitscan', movementModifier: 0.88, soundId: 'sniper', spriteId: 'w_sniper', noise: 380, pierce: 0.35, blurb: 'A very long no.' }),
  w('pistol', { displayName: 'Pistol', slot: 'primary', damage: 14, range: 165, fireRate: 3, spread: 0.08, magazineSize: 10, reloadTime: 1, reserve: -1, projectileType: 'bullet', projectileSpeed: 560, movementModifier: 1.06, soundId: 'pistol', spriteId: 'w_pistol', noise: 220, blurb: 'Better than harsh language.' }),
  w('ssmg', { displayName: 'Suppressed SMG', slot: 'primary', damage: 13, range: 200, fireRate: 8, spread: 0.085, magazineSize: 30, reloadTime: 1.3, reserve: 270, projectileType: 'bullet', projectileSpeed: 560, soundId: 'ssmg', spriteId: 'w_ssmg', noise: 80, blurb: 'Shhh.' }),
  w('flamer', { displayName: 'Flamethrower', slot: 'primary', damage: 5, range: 112, fireRate: 20, spread: 0.17, magazineSize: 120, reloadTime: 2.8, reserve: 360, projectileType: 'flame', projectileSpeed: 210, movementModifier: 0.82, soundId: 'flame', spriteId: 'w_flamer', noise: 180, specialEffect: 'fire', pierce: 0.3, blurb: 'Warm regards.' }),
  w('rocket', { displayName: 'Rocket launcher', slot: 'special', damage: 150, range: 400, fireRate: 0.9, spread: 0.01, magazineSize: 1, reloadTime: 1.1, reserve: 6, projectileType: 'rocket', projectileSpeed: 330, blastRadius: 58, soundId: 'rocket', spriteId: 'w_rocket', noise: 420, pierce: 1, blurb: 'Opens doors. And walls.' }),
  w('gl', { displayName: 'Grenade launcher', slot: 'special', damage: 95, range: 300, fireRate: 1.5, spread: 0.02, magazineSize: 1, reloadTime: 0.7, reserve: 8, projectileType: 'lob', projectileSpeed: 290, blastRadius: 52, soundId: 'gl', spriteId: 'w_gl', noise: 320, pierce: 0.6, blurb: 'Thoughtful delivery over fences.' }),
  w('grenade', { displayName: 'Hand grenade', slot: 'special', damage: 100, range: 180, fireRate: 1.3, spread: 0.03, magazineSize: 1, reloadTime: 0.8, reserve: 8, projectileType: 'lob', projectileSpeed: 190, blastRadius: 54, soundId: 'throw', spriteId: 'p_grenade', noise: 60, pierce: 0.6, blurb: 'Pull pin. Discard promptly.' }),
  w('smoke', { displayName: 'Smoke grenade', slot: 'special', damage: 0, range: 190, fireRate: 1.2, spread: 0.02, magazineSize: 1, reloadTime: 0.8, reserve: 3, projectileType: 'lob', projectileSpeed: 190, blastRadius: 62, soundId: 'throw', spriteId: 'p_smoke', noise: 30, specialEffect: 'smoke', blurb: 'If you cannot see them...' }),
  w('mine', { displayName: 'Mine', slot: 'special', damage: 190, range: 30, fireRate: 1, spread: 0, magazineSize: 1, reloadTime: 1, reserve: 3, projectileType: 'mine', projectileSpeed: 0, blastRadius: 50, soundId: 'plant', spriteId: 'p_mine', noise: 20, pierce: 1, blurb: 'Remember where you put it.' }),
  w('mounted', { displayName: 'Mounted machine gun', slot: 'mounted', damage: 19, range: 310, fireRate: 11, spread: 0.075, magazineSize: 999, reloadTime: 1, reserve: -1, projectileType: 'bullet', projectileSpeed: 740, soundId: 'lmg', spriteId: 'w_lmg', noise: 360, pierce: 0.25, blurb: 'Bolted down for a reason.' }),
  w('cannon', { displayName: 'Tank cannon', slot: 'mounted', damage: 150, range: 340, fireRate: 0.4, spread: 0.03, magazineSize: 999, reloadTime: 1, reserve: -1, projectileType: 'rocket', projectileSpeed: 420, blastRadius: 52, soundId: 'cannon', spriteId: 'w_rocket', noise: 480, pierce: 1, blurb: 'Subtle as a brick.' }),
];
export const WEAPONS: Record<string, Weapon> = Object.fromEntries(list.map((x) => [x.id, x]));
/** One key per special; both mouse buttons fire the selected one. */
export const SPECIAL_KEYS: Record<string, string> = { rocket: 'X', grenade: 'G', gl: 'C', smoke: 'V', mine: 'B' };
export const PRIMARIES = list.filter((x) => x.slot === 'primary').map((x) => x.id);
export const SPECIALS = list.filter((x) => x.slot === 'special').map((x) => x.id);
