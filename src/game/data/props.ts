export type Debris = 'wood' | 'stone' | 'metal' | 'leaf' | 'sand';
export interface PropDef {
  id: string; name: string; /** footprint in tiles */ w: number; h: number;
  /** 0 = cannot be destroyed */ hp: number;
  blocks: boolean; /** 0 open, 1 low cover, 2 stops bullets and sight */ shot: 0 | 1 | 2;
  /** Damage multipliers. */ bullet: number; fire: number;
  debris: Debris; boom?: { r: number; d: number };
  /** Infantry come out when the squad is near. */ spawn?: { every: number; max: number };
  /** Tanks and light armour drive straight through. */ crush?: boolean;
  bridge?: boolean;
}
type Def = Partial<Omit<PropDef, 'id' | 'name'>>;
const p = (id: string, name: string, o: Def): PropDef => ({ w: 1, h: 1, hp: 0, blocks: true, shot: 2, bullet: 0.1, fire: 1, debris: 'wood', ...o, id, name });

const list: PropDef[] = [
  p('hut', 'hut', { w: 2, h: 2, hp: 140, bullet: 0.12, fire: 2, spawn: { every: 8, max: 3 } }),
  p('barracks', 'barracks', { w: 3, h: 2, hp: 280, bullet: 0.05, debris: 'stone', spawn: { every: 8, max: 4 } }),
  p('bunker', 'bunker', { w: 2, h: 2, hp: 260, bullet: 0.03, fire: 0.2, debris: 'stone' }),
  p('depot', 'ammunition depot', { w: 3, h: 2, hp: 260, bullet: 0.06, debris: 'metal', boom: { r: 95, d: 170 } }),
  p('fuel', 'fuel tank', { w: 2, h: 2, hp: 170, bullet: 0.15, fire: 2, debris: 'metal', boom: { r: 92, d: 160 } }),
  p('radar', 'radar', { w: 2, h: 2, hp: 240, bullet: 0.06, debris: 'metal' }),
  p('warehouse', 'warehouse', { w: 4, h: 3, hp: 420, bullet: 0.03, debris: 'metal' }),
  p('house', 'house', { w: 3, h: 2, hp: 330, bullet: 0.04, debris: 'stone' }),
  p('block', 'town block', { w: 3, h: 3, hp: 460, bullet: 0.03, debris: 'stone' }),
  p('barn', 'barn', { w: 3, h: 3, hp: 260, bullet: 0.08, fire: 2 }),
  p('hq', 'headquarters', { w: 4, h: 3, hp: 900, bullet: 0.02, debris: 'stone' }),
  p('tower', 'watchtower', { hp: 130, bullet: 0.15, fire: 2, shot: 1 }),
  p('radio', 'field radio', { hp: 420, bullet: 0.5, debris: 'metal', shot: 1 }),
  p('cage', 'cage', { hp: 60, bullet: 0.3, shot: 0, blocks: false }),
  p('sandbag', 'sandbags', { hp: 110, bullet: 0.12, fire: 0, shot: 1, debris: 'sand', crush: true }),
  p('fence', 'fence', { hp: 22, bullet: 0.5, shot: 0, crush: true }),
  p('wall', 'wall', { hp: 120, bullet: 0.06, fire: 0, debris: 'stone' }),
  p('barricade', 'barricade', { hp: 90, bullet: 0.2, shot: 1, crush: true }),
  p('barrel', 'fuel barrel', { hp: 24, bullet: 1, fire: 3, shot: 1, debris: 'metal', boom: { r: 62, d: 115 } }),
  p('crate', 'crate', { hp: 45, bullet: 0.6, shot: 1 }),
  p('car', 'abandoned car', { w: 2, hp: 110, bullet: 0.4, shot: 1, debris: 'metal', boom: { r: 55, d: 80 } }),
  p('hay', 'hay bale', { hp: 50, bullet: 0.3, fire: 4, shot: 1, debris: 'leaf', crush: true }),
  p('bridge', 'bridge', { hp: 150, bullet: 0, fire: 0.5, blocks: false, shot: 0, bridge: true }),
  p('palm', 'palm', { hp: 45, bullet: 0.25, shot: 1, debris: 'leaf', crush: true }),
  p('bush', 'bush', { hp: 18, bullet: 0.3, fire: 4, blocks: false, shot: 0, debris: 'leaf' }),
  p('pine', 'pine', { hp: 45, bullet: 0.25, shot: 1, debris: 'leaf', crush: true }),
  p('oak', 'tree', { hp: 50, bullet: 0.25, shot: 1, debris: 'leaf', crush: true }),
  p('cactus', 'cactus', { hp: 25, bullet: 0.5, shot: 1, debris: 'leaf', crush: true }),
  p('rock', 'rock', { debris: 'stone' }),
  p('lamp', 'street lamp', { hp: 30, bullet: 0.3, shot: 0, debris: 'metal', crush: true }),
];
export const PROPS: Record<string, PropDef> = Object.fromEntries(list.map((x) => [x.id, x]));
