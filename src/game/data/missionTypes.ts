export type Biome = 'jungle' | 'desert' | 'snow' | 'country' | 'urban' | 'base';
export type ObjectiveType = 'eliminate' | 'destroy' | 'vehicles' | 'rescue' | 'capture' | 'extract' | 'survive' | 'convoy';
/** All coordinates are tiles. */
export interface Zone { x: number; y: number; r: number }
export interface ObjectiveDef {
  type: ObjectiveType; text: string;
  /** Units or props with this tag are the targets. eliminate without a tag means everybody. */ tag?: string;
  zone?: Zone; seconds?: number;
  /** Props with this tag must survive. */ protect?: string;
}
export interface EnemyGroup { type: string; x: number; y: number; n?: number; tag?: string; patrol?: [number, number][]; /** Seconds into the mission; later groups arrive already hunting. */ at?: number; /** Seconds after the squad first holds the capture zone: the counterattack. */ counter?: number }
export interface PropPlace { type: string; x: number; y: number; tag?: string; /** Repeat: count and step. */ n?: number; dx?: number; dy?: number; /** Parallel rows. */ wide?: number; guard?: boolean }
export interface PickupPlace { type: PickupType; x: number; y: number }
export type PickupType = 'ammo' | 'medkit' | 'rocket' | 'grenade' | 'gl' | 'smoke' | 'mine' | `weapon:${string}`;
export type Area =
  | { kind: 'river' | 'road' | 'ice' | 'mud' | 'trench'; pts: [number, number][]; width: number }
  | { kind: 'lake' | 'icelake' | 'field' | 'floor' | 'foxhole'; x: number; y: number; w: number; h: number };
export interface MissionDef {
  id: string; name: string; biome: Biome; seed: number; w: number; h: number;
  squad: number; start: [number, number];
  areas: Area[]; props: PropPlace[]; enemies: EnemyGroup[]; pickups: PickupPlace[];
  vehicles?: { type: string; x: number; y: number }[];
  specials: Partial<Record<'rocket' | 'grenade' | 'gl' | 'smoke' | 'mine', number>>;
  objective: ObjectiveDef; optional?: ObjectiveDef;
  briefing: string; /** Primary weapons that become available from this mission on. */ unlock?: string[];
  /** Above 1: enemies react slower and aim worse. Used by the opening missions. */ ease?: number;
  /** Scatter density 0..1. */ scatter: number;
}
