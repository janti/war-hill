export interface UnitDef {
  id: string; name: string; hp: number; speed: number; r: number;
  /** Sight in pixels. */ sight: number; /** Seconds to react. */ react: number;
  weapon: string; /** Spread multiplier. */ aim: number; burst: number; pause: number;
  /** Second weapon used on its own timer. */ heavy?: string; heavyEvery?: number;
  fixed?: boolean; /** Raises the alarm far and wide. */ alarm?: number;
  sprite: string; veh?: VehicleDef;
}
export interface VehicleDef { cap: number; armor: number; move: 'ground' | 'water' | 'none'; crush: boolean; turret: boolean }

const u = (id: string, name: string, o: Partial<UnitDef>): UnitDef => ({
  hp: 34, speed: 46, r: 7, sight: 215, react: 0.65, weapon: 'smg', aim: 1.9, burst: 0.45, pause: 1.1, sprite: 'enemy', ...o, id, name,
});
const list: UnitDef[] = [
  u('infantry', 'Infantry', {}),
  u('gunner', 'Machine gunner', { hp: 55, speed: 38, weapon: 'lmg', aim: 1.5, burst: 1.1, pause: 1.5, sprite: 'gunner', sight: 235 }),
  u('grenadier', 'Grenadier', { hp: 40, heavy: 'grenade', heavyEvery: 4.5, sprite: 'grenadier' }),
  u('sniper', 'Sniper', { hp: 30, speed: 40, weapon: 'sniper', sight: 360, react: 1.3, aim: 3.5, burst: 0.05, pause: 2.8, sprite: 'sniper' }),
  u('rocketeer', 'Rocket soldier', { hp: 40, speed: 42, weapon: 'pistol', heavy: 'rocket', heavyEvery: 5, sight: 260, sprite: 'rocketeer' }),
  u('officer', 'Officer', { hp: 45, weapon: 'pistol', aim: 1.1, react: 0.45, alarm: 420, sprite: 'officer' }),
  u('guard', 'Tower guard', { hp: 40, weapon: 'rifle', sight: 300, aim: 1.4, fixed: true }),
  u('gun', 'Mounted gun', { hp: 130, speed: 0, r: 11, sight: 285, weapon: 'mounted', aim: 1.2, burst: 1, pause: 1.6, fixed: true, sprite: 'v_gun', veh: { cap: 1, armor: 0.45, move: 'none', crush: false, turret: true } }),
  u('jeep', 'Jeep', { hp: 170, speed: 120, r: 12, sight: 250, weapon: 'mounted', aim: 1.5, burst: 0.7, pause: 1.3, sprite: 'v_jeep', veh: { cap: 4, armor: 0.35, move: 'ground', crush: false, turret: true } }),
  u('apc', 'Light armour', { hp: 300, speed: 74, r: 13, sight: 260, weapon: 'mounted', aim: 1.3, burst: 0.9, pause: 1.3, sprite: 'v_apc', veh: { cap: 5, armor: 0.85, move: 'ground', crush: true, turret: true } }),
  u('tank', 'Tank', { hp: 420, speed: 44, r: 14, sight: 290, weapon: 'mounted', aim: 1.6, burst: 0.6, pause: 2, heavy: 'cannon', heavyEvery: 3.6, sprite: 'v_tank', veh: { cap: 5, armor: 0.95, move: 'ground', crush: true, turret: true } }),
  u('boat', 'Motorboat', { hp: 180, speed: 110, r: 11, sight: 250, weapon: 'mounted', aim: 1.6, burst: 0.7, pause: 1.4, sprite: 'v_boat', veh: { cap: 5, armor: 0.35, move: 'water', crush: false, turret: true } }),
];
export const UNITS: Record<string, UnitDef> = Object.fromEntries(list.map((x) => [x.id, x]));
export const PLAYER_HP = 100;
export const PLAYER_SPEED = 66;
