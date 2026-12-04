import type { MissionDef } from './missionTypes.ts';

/** Coordinates are tiles. Start and targets sit apart; scatter is cleared automatically on the way. */
/** Easy missions put in front of the original eighteen. Saves older than version 3 are shifted by this number. */
export const OPENING_MISSIONS = 4;
const AUTHORED: MissionDef[] = [
  {
    id: 't1', name: 'First Day at Work', biome: 'country', seed: 301, w: 24, h: 18, squad: 2, start: [3, 14], scatter: 0.16, ease: 1.7,
    areas: [{ kind: 'road', pts: [[1, 14], [10, 11], [22, 4]], width: 2 }, { kind: 'field', x: 13, y: 11, w: 7, h: 5 }],
    props: [{ type: 'hay', x: 12, y: 8 }, { type: 'hay', x: 15, y: 13 }, { type: 'fence', x: 12, y: 10, n: 4 }, { type: 'barrel', x: 20, y: 5 }],
    enemies: [{ type: 'infantry', x: 11, y: 6 }, { type: 'infantry', x: 17, y: 13 }, { type: 'infantry', x: 20, y: 7 }, { type: 'infantry', x: 21, y: 3 }],
    pickups: [{ type: 'medkit', x: 14, y: 6 }],
    specials: { grenade: 2 }, objective: { type: 'eliminate', text: 'Eliminate all enemies' },
    briefing: 'Left mouse walks, right mouse shoots. The rest is paperwork.',
  },
  {
    id: 't2', name: 'Return to Sender', biome: 'jungle', seed: 302, w: 26, h: 19, squad: 2, start: [3, 4], scatter: 0.2, ease: 1.5,
    areas: [{ kind: 'road', pts: [[1, 4], [12, 8], [23, 14]], width: 2 }, { kind: 'lake', x: 3, y: 11, w: 7, h: 5 }],
    props: [{ type: 'crate', x: 13, y: 5, tag: 'crate' }, { type: 'crate', x: 16, y: 13, tag: 'crate' }, { type: 'crate', x: 22, y: 10, tag: 'crate' }, { type: 'barrel', x: 23, y: 10 }, { type: 'barrel', x: 17, y: 13 }],
    enemies: [{ type: 'infantry', x: 14, y: 6 }, { type: 'infantry', x: 15, y: 15, n: 2 }, { type: 'infantry', x: 21, y: 12 }, { type: 'infantry', x: 22, y: 6 }],
    pickups: [{ type: 'medkit', x: 11, y: 12 }, { type: 'rocket', x: 18, y: 8 }],
    specials: { rocket: 4, grenade: 4 }, objective: { type: 'destroy', tag: 'crate', text: 'Destroy the supply crates' },
    briefing: 'X fires a rocket, G throws a grenade. Please stand on the correct side of both.',
  },
  {
    id: 't3', name: "Somebody Else's Lunch", biome: 'country', seed: 303, w: 28, h: 19, squad: 2, start: [3, 9], scatter: 0.15, ease: 1.4,
    areas: [{ kind: 'road', pts: [[1, 9], [14, 9], [26, 9]], width: 2 }, { kind: 'field', x: 9, y: 2, w: 8, h: 5 }],
    props: [{ type: 'house', x: 21, y: 5 }, { type: 'sandbag', x: 18, y: 8, n: 2, dx: 0, dy: 1 }, { type: 'hay', x: 12, y: 12 }, { type: 'barrel', x: 24, y: 11 }],
    enemies: [{ type: 'infantry', x: 13, y: 7 }, { type: 'infantry', x: 20, y: 9, n: 2 }, { type: 'infantry', x: 23, y: 10 }, { type: 'infantry', x: 18, y: 14, patrol: [[18, 14], [12, 14]] }],
    pickups: [{ type: 'medkit', x: 15, y: 13 }, { type: 'grenade', x: 10, y: 8 }],
    specials: { rocket: 2, grenade: 4 }, objective: { type: 'capture', seconds: 8, zone: { x: 22, y: 9, r: 2.6 }, text: 'Capture the picnic area' },
    briefing: 'They have sandwiches. Stand among the sandwiches until they are ours.',
  },
  {
    id: 't4', name: 'The Scenic Route', biome: 'jungle', seed: 304, w: 32, h: 20, squad: 3, start: [3, 15], scatter: 0.2, ease: 1.3,
    areas: [{ kind: 'river', pts: [[15, 0], [17, 10], [15, 20]], width: 2.4 }, { kind: 'road', pts: [[1, 15], [11, 10], [22, 10], [29, 5]], width: 2 }],
    props: [{ type: 'bridge', x: 13, y: 9.5, n: 7, wide: 2 }, { type: 'sandbag', x: 21, y: 8, n: 2 }, { type: 'barrel', x: 24, y: 10 }],
    enemies: [{ type: 'infantry', x: 10, y: 7 }, { type: 'infantry', x: 21, y: 11, n: 2 }, { type: 'infantry', x: 25, y: 6, n: 2 }, { type: 'infantry', x: 23, y: 15, patrol: [[23, 15], [28, 12]] }],
    pickups: [{ type: 'medkit', x: 9, y: 13 }, { type: 'medkit', x: 22, y: 14 }, { type: 'rocket', x: 20, y: 5 }],
    specials: { rocket: 3, grenade: 5, smoke: 2 }, objective: { type: 'extract', zone: { x: 28, y: 5, r: 2.4 }, text: 'Everybody to the extraction point' },
    briefing: 'Pale water is fine. Dark water is a swimming lesson without a gun.',
  },
  {
    id: 'm1', name: 'Overtime', biome: 'jungle', seed: 11, w: 32, h: 24, squad: 3, ease: 1.2, start: [4, 19], scatter: 0.2,
    areas: [{ kind: 'road', pts: [[2, 19], [12, 17], [18, 10], [28, 5]], width: 2 }, { kind: 'lake', x: 4, y: 3, w: 8, h: 6 }],
    props: [{ type: 'sandbag', x: 20, y: 9, n: 2 }, { type: 'barrel', x: 25, y: 6 }, { type: 'barrel', x: 26, y: 7 }, { type: 'hut', x: 27, y: 2 }, { type: 'crate', x: 14, y: 13 }],
    enemies: [{ type: 'infantry', x: 14, y: 15 }, { type: 'infantry', x: 19, y: 14, patrol: [[19, 14], [24, 17]] }, { type: 'infantry', x: 21, y: 7, n: 2 }, { type: 'infantry', x: 27, y: 6, n: 2 }, { type: 'infantry', x: 26, y: 17, n: 2 }, { type: 'infantry', x: 13, y: 5 }],
    pickups: [{ type: 'grenade', x: 10, y: 14 }, { type: 'medkit', x: 22, y: 13 }],
    specials: { grenade: 4, rocket: 2 }, objective: { type: 'eliminate', text: 'Eliminate all enemies' },
    briefing: 'Your trial period went well. This is the job.',
  },
  {
    id: 'm2', name: 'Bad Neighbours', biome: 'jungle', seed: 22, w: 36, h: 26, squad: 3, ease: 1.15, start: [4, 4], scatter: 0.22,
    areas: [{ kind: 'road', pts: [[3, 4], [14, 8], [20, 15], [32, 20]], width: 2 }, { kind: 'river', pts: [[0, 18], [8, 17], [12, 25]], width: 2 }],
    props: [{ type: 'hut', x: 17, y: 5, tag: 'hut' }, { type: 'hut', x: 22, y: 18, tag: 'hut' }, { type: 'hut', x: 30, y: 10, tag: 'hut' }, { type: 'fence', x: 15, y: 11, n: 4 }, { type: 'barrel', x: 24, y: 18 }, { type: 'barrel', x: 29, y: 12 }, { type: 'sandbag', x: 21, y: 13, n: 2 }],
    enemies: [{ type: 'infantry', x: 15, y: 7, n: 2 }, { type: 'infantry', x: 24, y: 12, patrol: [[24, 12], [14, 14]] }, { type: 'infantry', x: 21, y: 20, n: 2 }, { type: 'infantry', x: 29, y: 14, n: 2 }, { type: 'grenadier', x: 31, y: 18 }],
    pickups: [{ type: 'rocket', x: 12, y: 13 }, { type: 'grenade', x: 26, y: 15 }, { type: 'medkit', x: 20, y: 9 }],
    specials: { rocket: 5, grenade: 5 }, objective: { type: 'destroy', tag: 'hut', text: 'Destroy all enemy huts' },
    briefing: 'They have guns. You have guns. Try to be the ones who go home.', unlock: ['rifle'],
  },
  {
    id: 'm3', name: 'Bridge Problems', biome: 'jungle', seed: 33, w: 38, h: 26, squad: 3, ease: 1.1, start: [4, 12], scatter: 0.2,
    areas: [{ kind: 'river', pts: [[20, 0], [18, 8], [20, 16], [18, 26]], width: 3.4 }, { kind: 'road', pts: [[2, 12], [18, 12]], width: 2 }, { kind: 'road', pts: [[20, 12], [36, 12]], width: 2 }, { kind: 'foxhole', x: 24.6, y: 9.4, w: 2.4, h: 2.4 }, { kind: 'foxhole', x: 29.5, y: 8, w: 2.4, h: 2.4 }],
    props: [{ type: 'bridge', x: 16, y: 11.5, n: 7, wide: 2 }, { type: 'bridge', x: 15, y: 21, n: 8 }, { type: 'sandbag', x: 24, y: 10, n: 2, dx: 0, dy: 4 }, { type: 'tower', x: 27, y: 8, guard: true }, { type: 'hut', x: 31, y: 14, tag: 'hut' }, { type: 'barrel', x: 26, y: 15 }],
    enemies: [{ type: 'infantry', x: 13, y: 8, n: 2 }, { type: 'infantry', x: 25.6, y: 10.4, n: 2 }, { type: 'gunner', x: 26, y: 13 }, { type: 'infantry', x: 25, y: 20, patrol: [[25, 20], [32, 18]] }, { type: 'officer', x: 32, y: 11 }, { type: 'infantry', x: 30, y: 9, n: 2 }, { type: 'infantry', x: 36, y: 12, n: 2, counter: 4 }],
    pickups: [{ type: 'grenade', x: 9, y: 6 }, { type: 'medkit', x: 12, y: 20 }, { type: 'medkit', x: 28, y: 10 }, { type: 'rocket', x: 28, y: 21 }],
    specials: { rocket: 3, grenade: 5, smoke: 2 }, objective: { type: 'capture', seconds: 20, zone: { x: 27, y: 12, r: 3 }, text: 'Capture the far end of the bridge' },
    optional: { type: 'destroy', tag: 'hut', text: 'Flatten the hut' },
    briefing: 'A perfectly good bridge. Please do not blow it up before crossing it.', unlock: ['shotgun'],
  },
  {
    id: 'm4', name: 'Jungle Fever', biome: 'jungle', seed: 44, w: 40, h: 28, squad: 4, start: [20, 24], scatter: 0.34,
    areas: [{ kind: 'mud', pts: [[4, 14], [16, 16], [30, 12]], width: 3 }, { kind: 'lake', x: 28, y: 18, w: 8, h: 6 }],
    props: [{ type: 'hut', x: 8, y: 4 }, { type: 'sandbag', x: 19, y: 8, n: 3 }, { type: 'barrel', x: 11, y: 6 }],
    enemies: [{ type: 'infantry', x: 12, y: 18, n: 3, tag: 'pat', patrol: [[12, 18], [6, 10], [14, 8]] }, { type: 'infantry', x: 27, y: 16, n: 3, tag: 'pat', patrol: [[27, 16], [34, 10], [24, 6]] }, { type: 'gunner', x: 20, y: 6, tag: 'pat' }, { type: 'grenadier', x: 22, y: 12, tag: 'pat', patrol: [[22, 12], [12, 12]] }, { type: 'sniper', x: 34, y: 4, tag: 'pat' }, { type: 'infantry', x: 2, y: 14, n: 4, tag: 'pat', at: 50 }],
    pickups: [{ type: 'ammo', x: 16, y: 14 }, { type: 'medkit', x: 25, y: 20 }, { type: 'weapon:shotgun', x: 10, y: 22 }],
    specials: { grenade: 6, mine: 3 }, objective: { type: 'eliminate', tag: 'pat', text: 'Eliminate the patrols' },
    briefing: 'Dense jungle, zero visibility. The mosquitoes have the better uniforms.', unlock: ['ssmg'],
  },
  {
    id: 'm5', name: 'Special Delivery', biome: 'jungle', seed: 55, w: 40, h: 28, squad: 4, start: [4, 24], scatter: 0.24,
    areas: [{ kind: 'road', pts: [[2, 24], [16, 22], [22, 14], [34, 6]], width: 2 }, { kind: 'river', pts: [[8, 0], [12, 9], [8, 16], [0, 17]], width: 2.4 }, { kind: 'floor', x: 29, y: 3, w: 8, h: 7 }],
    props: [{ type: 'depot', x: 32, y: 4, tag: 'depot' }, { type: 'fence', x: 28, y: 10, n: 4 }, { type: 'fence', x: 35, y: 10, n: 3 }, { type: 'tower', x: 27, y: 4, guard: true }, { type: 'barrel', x: 31, y: 7 }, { type: 'barrel', x: 36, y: 5 }, { type: 'hut', x: 20, y: 6 }, { type: 'sandbag', x: 24, y: 14, n: 2 }],
    enemies: [{ type: 'infantry', x: 16, y: 18, n: 2 }, { type: 'infantry', x: 25, y: 11, n: 2 }, { type: 'gunner', x: 32, y: 8 }, { type: 'infantry', x: 34, y: 8, n: 2 }, { type: 'rocketeer', x: 30, y: 15 }, { type: 'infantry', x: 18, y: 10, n: 2, patrol: [[18, 10], [26, 20]] }],
    pickups: [{ type: 'rocket', x: 34, y: 20 }, { type: 'gl', x: 14, y: 12 }, { type: 'medkit', x: 22, y: 20 }],
    specials: { rocket: 3, grenade: 5 }, objective: { type: 'destroy', tag: 'depot', text: 'Blow up the ammunition depot' },
    briefing: 'Return their ammunition to them. All of it. At once.', unlock: ['lmg'],
  },
  {
    id: 'm6', name: 'Get Him Out', biome: 'jungle', seed: 66, w: 40, h: 30, squad: 4, start: [4, 4], scatter: 0.24,
    areas: [{ kind: 'river', pts: [[0, 14], [12, 13], [26, 16], [40, 14]], width: 2.6 }, { kind: 'road', pts: [[4, 4], [18, 8], [18, 24], [32, 24]], width: 2 }],
    props: [{ type: 'bridge', x: 17.4, y: 12, n: 6, dx: 0, dy: 1, wide: 2 }, { type: 'cage', x: 33, y: 24, tag: 'cage' }, { type: 'hut', x: 28, y: 20 }, { type: 'hut', x: 34, y: 19 }, { type: 'tower', x: 30, y: 26, guard: true }, { type: 'sandbag', x: 20, y: 20, n: 2 }, { type: 'barrel', x: 30, y: 21 }],
    enemies: [{ type: 'infantry', x: 16, y: 9, n: 2 }, { type: 'infantry', x: 21, y: 21, n: 2 }, { type: 'infantry', x: 32, y: 23, n: 2 }, { type: 'officer', x: 35, y: 25 }, { type: 'grenadier', x: 26, y: 24 }, { type: 'infantry', x: 10, y: 20, n: 2, patrol: [[10, 20], [24, 26]] }],
    pickups: [{ type: 'medkit', x: 12, y: 24 }, { type: 'smoke', x: 24, y: 8 }, { type: 'weapon:ssmg', x: 30, y: 8 }],
    vehicles: [{ type: 'boat', x: 9, y: 13 }],
    specials: { rocket: 2, grenade: 5, smoke: 3 }, objective: { type: 'rescue', tag: 'cage', zone: { x: 4, y: 4, r: 3 }, text: 'Free the prisoner and bring him to the start' },
    briefing: 'He owes the canteen money. Bring him back alive.',
  },
  {
    id: 'm7', name: 'Sand in Your Boots', biome: 'desert', seed: 77, w: 40, h: 28, squad: 4, start: [4, 14], scatter: 0.14,
    areas: [{ kind: 'road', pts: [[2, 14], [20, 15], [38, 12]], width: 2 }, { kind: 'floor', x: 28, y: 8, w: 8, h: 8 }, { kind: 'lake', x: 21, y: 1, w: 7, h: 6 }, { kind: 'foxhole', x: 24.2, y: 12.2, w: 2.4, h: 2.4 }, { kind: 'foxhole', x: 30, y: 15, w: 2.4, h: 2.4 }],
    props: [{ type: 'bunker', x: 33, y: 8 }, { type: 'sandbag', x: 27, y: 9, n: 3, dx: 0, dy: 2 }, { type: 'barracks', x: 29, y: 4 }, { type: 'barrel', x: 30, y: 14 }, { type: 'barrel', x: 31, y: 15 }, { type: 'fuel', x: 34, y: 18, tag: 'fuel' }, { type: 'crate', x: 18, y: 12 }, { type: 'rock', x: 14, y: 11, n: 2 }, { type: 'rock', x: 15, y: 18, n: 2 }],
    enemies: [{ type: 'infantry', x: 16, y: 14, n: 2 }, { type: 'infantry', x: 25, y: 13, n: 3 }, { type: 'gun', x: 28, y: 12 }, { type: 'infantry', x: 31, y: 11, n: 2 }, { type: 'sniper', x: 36, y: 6 }, { type: 'infantry', x: 18, y: 7, n: 2 }, { type: 'grenadier', x: 33, y: 13 }, { type: 'infantry', x: 20, y: 22, n: 2, patrol: [[20, 22], [34, 22]] }, { type: 'infantry', x: 38, y: 12, n: 4, counter: 4 }, { type: 'infantry', x: 31, y: 26, n: 3, counter: 18 }],
    pickups: [{ type: 'ammo', x: 12, y: 6 }, { type: 'medkit', x: 22, y: 8 }, { type: 'gl', x: 12, y: 22 }],
    vehicles: [{ type: 'jeep', x: 7, y: 17 }],
    specials: { rocket: 4, grenade: 5, smoke: 2 }, objective: { type: 'capture', seconds: 35, zone: { x: 31, y: 11, r: 3.2 }, text: 'Capture the desert camp' },
    optional: { type: 'destroy', tag: 'fuel', text: 'Blow up the fuel tank' },
    briefing: 'Sunshine, sand, and people shooting at you. The brochure mentioned two of these.', unlock: ['sniper'],
  },
  {
    id: 'm8', name: 'Boom Business', biome: 'desert', seed: 88, w: 42, h: 28, squad: 4, start: [4, 24], scatter: 0.14,
    areas: [{ kind: 'road', pts: [[2, 24], [12, 14], [24, 13], [40, 13]], width: 2 }, { kind: 'floor', x: 26, y: 5, w: 11, h: 7 }, { kind: 'lake', x: 16, y: 2, w: 6, h: 6 }],
    props: [{ type: 'fuel', x: 27, y: 6, tag: 'fuel' }, { type: 'fuel', x: 31, y: 6, tag: 'fuel' }, { type: 'fuel', x: 35, y: 6, tag: 'fuel' }, { type: 'barrel', x: 30, y: 9, n: 3, dx: 2 }, { type: 'wall', x: 25, y: 4, n: 6, dx: 0, dy: 1 }, { type: 'tower', x: 24, y: 15, guard: true }, { type: 'tower', x: 38, y: 10, guard: true }, { type: 'sandbag', x: 20, y: 11, n: 2 }, { type: 'bunker', x: 33, y: 17 }],
    enemies: [{ type: 'infantry', x: 13, y: 17, n: 2 }, { type: 'infantry', x: 22, y: 12, n: 2 }, { type: 'gunner', x: 29, y: 10 }, { type: 'rocketeer', x: 33, y: 10 }, { type: 'infantry', x: 35, y: 15, n: 3 }, { type: 'jeep', x: 30, y: 13, patrol: [[38, 13], [16, 14]] }],
    pickups: [{ type: 'rocket', x: 14, y: 8 }, { type: 'medkit', x: 20, y: 18 }, { type: 'ammo', x: 28, y: 22 }],
    specials: { rocket: 5, grenade: 5 }, objective: { type: 'destroy', tag: 'fuel', text: 'Destroy the fuel depot' },
    briefing: 'Smoking is permitted from a distance of two hundred metres.', unlock: ['flamer'],
  },
  {
    id: 'm9', name: 'Tank You Very Much', biome: 'desert', seed: 99, w: 42, h: 30, squad: 4, start: [4, 15], scatter: 0.16,
    areas: [{ kind: 'road', pts: [[2, 15], [16, 10], [30, 18], [40, 15]], width: 2 }, { kind: 'lake', x: 12, y: 1, w: 8, h: 6 }],
    props: [{ type: 'rock', x: 12, y: 13, n: 2 }, { type: 'rock', x: 18, y: 17, n: 3 }, { type: 'rock', x: 25, y: 10, n: 3 }, { type: 'wall', x: 30, y: 12, n: 4 }, { type: 'sandbag', x: 22, y: 14, n: 2 }, { type: 'barrel', x: 28, y: 20 }, { type: 'barrel', x: 29, y: 21 }, { type: 'hut', x: 34, y: 20 }],
    enemies: [{ type: 'tank', x: 38, y: 15, tag: 'tank', at: 60 }, { type: 'infantry', x: 18, y: 22, n: 2 }, { type: 'infantry', x: 15, y: 11, n: 2 }, { type: 'infantry', x: 24, y: 17, n: 3 }, { type: 'infantry', x: 34, y: 15, n: 2 }, { type: 'officer', x: 37, y: 14 }, { type: 'grenadier', x: 27, y: 7 }],
    pickups: [{ type: 'rocket', x: 10, y: 24 }, { type: 'rocket', x: 22, y: 5 }, { type: 'mine', x: 9, y: 9 }, { type: 'medkit', x: 20, y: 22 }],
    specials: { rocket: 6, grenade: 4, mine: 3 }, objective: { type: 'vehicles', tag: 'tank', text: 'Destroy the tank' },
    briefing: 'They brought a tank. It is running late. We brought enthusiasm and a tube.',
  },
  {
    id: 'm10', name: 'Cold Reception', biome: 'snow', seed: 110, w: 40, h: 28, squad: 4, start: [20, 25], scatter: 0.28,
    areas: [{ kind: 'icelake', x: 14, y: 10, w: 13, h: 8 }, { kind: 'road', pts: [[20, 26], [10, 18], [10, 6], [32, 4]], width: 2 }],
    props: [{ type: 'barracks', x: 28, y: 6 }, { type: 'hut', x: 6, y: 5 }, { type: 'sandbag', x: 19, y: 7, n: 3 }, { type: 'tower', x: 32, y: 12, guard: true }, { type: 'crate', x: 11, y: 14 }, { type: 'barrel', x: 27, y: 8 }],
    enemies: [{ type: 'infantry', x: 10, y: 16, n: 2 }, { type: 'sniper', x: 20, y: 5 }, { type: 'infantry', x: 9, y: 7, n: 2 }, { type: 'infantry', x: 30, y: 14, n: 2, patrol: [[30, 14], [30, 20]] }, { type: 'gunner', x: 21, y: 8 }, { type: 'officer', x: 30, y: 9 }, { type: 'grenadier', x: 34, y: 8 }, { type: 'infantry', x: 38, y: 3, n: 4, at: 60 }],
    pickups: [{ type: 'medkit', x: 34, y: 22 }, { type: 'ammo', x: 6, y: 21 }, { type: 'weapon:sniper', x: 14, y: 22 }],
    specials: { rocket: 3, grenade: 6, smoke: 2 }, objective: { type: 'eliminate', text: 'Eliminate all enemies' },
    briefing: 'Bring a scarf. The welcome is expected to be frosty and automatic.',
  },
  {
    id: 'm11', name: 'Snow Business', biome: 'snow', seed: 121, w: 42, h: 28, squad: 4, start: [4, 22], scatter: 0.26,
    areas: [{ kind: 'floor', x: 30, y: 4, w: 8, h: 7 }, { kind: 'road', pts: [[3, 22], [20, 20], [26, 12], [34, 9]], width: 2 }, { kind: 'icelake', x: 8, y: 6, w: 10, h: 7 }],
    props: [{ type: 'radar', x: 33, y: 5, tag: 'radar' }, { type: 'radar', x: 22, y: 5, tag: 'radar' }, { type: 'barracks', x: 34, y: 14 }, { type: 'sandbag', x: 29, y: 10, n: 3 }, { type: 'tower', x: 30, y: 4, guard: true }, { type: 'barrel', x: 36, y: 7 }, { type: 'crate', x: 25, y: 7 }],
    enemies: [{ type: 'infantry', x: 18, y: 18, n: 2 }, { type: 'infantry', x: 22, y: 9, n: 2 }, { type: 'gun', x: 31, y: 11 }, { type: 'infantry', x: 35, y: 9 }, { type: 'infantry', x: 33, y: 12 }, { type: 'infantry', x: 12, y: 14, n: 2, patrol: [[12, 14], [24, 14]] }],
    pickups: [{ type: 'rocket', x: 16, y: 24 }, { type: 'medkit', x: 26, y: 22 }, { type: 'medkit', x: 20, y: 15 }, { type: 'gl', x: 6, y: 12 }],
    specials: { rocket: 5, grenade: 5, smoke: 2 }, objective: { type: 'destroy', tag: 'radar', text: 'Destroy both radars' },
    briefing: 'They can see us coming. Fix that, preferably loudly.',
  },
  {
    id: 'm12', name: 'Ice to Meet You', biome: 'snow', seed: 132, w: 46, h: 26, squad: 4, start: [3, 13], scatter: 0.28,
    areas: [{ kind: 'ice', pts: [[14, 0], [17, 12], [14, 26]], width: 5 }, { kind: 'road', pts: [[2, 13], [20, 13], [32, 8], [43, 13]], width: 2 }],
    props: [{ type: 'sandbag', x: 20, y: 11, n: 2 }, { type: 'sandbag', x: 20, y: 15, n: 2 }, { type: 'barracks', x: 30, y: 12 }, { type: 'tower', x: 27, y: 6, guard: true }, { type: 'barricade', x: 36, y: 9, n: 3, dx: 0, dy: 1 }, { type: 'barrel', x: 22, y: 12 }],
    enemies: [{ type: 'infantry', x: 21, y: 14, n: 3 }, { type: 'gunner', x: 22, y: 10 }, { type: 'infantry', x: 29, y: 9, n: 2 }, { type: 'apc', x: 38, y: 12, patrol: [[38, 12], [30, 8]] }, { type: 'sniper', x: 34, y: 18 }, { type: 'infantry', x: 39, y: 14, n: 2 }, { type: 'infantry', x: 4, y: 2, n: 3, at: 45 }],
    pickups: [{ type: 'medkit', x: 25, y: 20 }, { type: 'rocket', x: 24, y: 4 }, { type: 'mine', x: 9, y: 18 }],
    specials: { rocket: 4, grenade: 5, smoke: 3, mine: 2 }, objective: { type: 'extract', zone: { x: 43, y: 13, r: 2.4 }, text: 'Everybody to the extraction point' },
    briefing: 'The helicopter leaves with or without you. Mostly without.',
  },
  {
    id: 'm13', name: 'Unhappy Farmers', biome: 'country', seed: 143, w: 42, h: 30, squad: 4, start: [4, 26], scatter: 0.14,
    areas: [{ kind: 'field', x: 8, y: 6, w: 9, h: 8 }, { kind: 'field', x: 20, y: 19, w: 10, h: 7 }, { kind: 'road', pts: [[3, 26], [18, 16], [40, 14]], width: 2 }, { kind: 'lake', x: 33, y: 19, w: 7, h: 6 }, { kind: 'trench', pts: [[22, 9], [22, 13.5]], width: 1 }, { kind: 'foxhole', x: 25.4, y: 13, w: 2.4, h: 2.4 }],
    props: [{ type: 'barn', x: 30, y: 8 }, { type: 'house', x: 26, y: 6, tag: 'house' }, { type: 'hay', x: 22, y: 12, n: 3, dx: 2 }, { type: 'hay', x: 21, y: 21, n: 3, dx: 3 }, { type: 'fence', x: 7, y: 5, n: 11 }, { type: 'fence', x: 19, y: 18, n: 5 }, { type: 'fence', x: 26, y: 18, n: 5 }, { type: 'barrel', x: 34, y: 10 }, { type: 'barricade', x: 24, y: 15, n: 2, dx: 0, dy: 1 }],
    enemies: [{ type: 'infantry', x: 15, y: 15, n: 2 }, { type: 'infantry', x: 24, y: 22, n: 2 }, { type: 'gunner', x: 26, y: 14 }, { type: 'infantry', x: 29, y: 12, n: 3 }, { type: 'grenadier', x: 35, y: 12 }, { type: 'infantry', x: 12, y: 9, n: 2, patrol: [[12, 9], [20, 8]] }, { type: 'jeep', x: 36, y: 16, patrol: [[37, 15], [18, 16]] }, { type: 'infantry', x: 40, y: 14, n: 4, counter: 4 }, { type: 'infantry', x: 30, y: 28, n: 4, counter: 20 }],
    pickups: [{ type: 'ammo', x: 10, y: 18 }, { type: 'medkit', x: 32, y: 24 }, { type: 'weapon:lmg', x: 6, y: 12 }],
    specials: { rocket: 4, grenade: 6 }, objective: { type: 'capture', seconds: 40, zone: { x: 30, y: 12, r: 3 }, text: 'Capture the farm' },
    briefing: 'Get off my land, they said. With a machine gun.',
  },
  {
    id: 'm14', name: 'Urban Renewal', biome: 'urban', seed: 154, w: 40, h: 30, squad: 4, start: [3, 15], scatter: 0.08,
    areas: [{ kind: 'road', pts: [[0, 15], [40, 15]], width: 3 }, { kind: 'road', pts: [[13, 0], [13, 30]], width: 3 }, { kind: 'road', pts: [[27, 0], [27, 30]], width: 3 }, { kind: 'lake', x: 31, y: 1, w: 6, h: 5 }],
    props: [{ type: 'block', x: 6, y: 7 }, { type: 'house', x: 6, y: 20 }, { type: 'block', x: 17, y: 9 }, { type: 'house', x: 21, y: 4 }, { type: 'block', x: 18, y: 20 }, { type: 'house', x: 31, y: 22 }, { type: 'block', x: 32, y: 8 }, { type: 'bunker', x: 22, y: 10, tag: 'pos' }, { type: 'bunker', x: 22, y: 19, tag: 'pos' }, { type: 'bunker', x: 35, y: 18, tag: 'pos' }, { type: 'wall', x: 16, y: 18, n: 5 }, { type: 'barricade', x: 17, y: 14, n: 3, dx: 0, dy: 1 }, { type: 'car', x: 10, y: 13 }, { type: 'car', x: 29, y: 16 }, { type: 'barrel', x: 24, y: 12 }],
    enemies: [{ type: 'infantry', x: 13, y: 8, n: 2 }, { type: 'infantry', x: 19, y: 15, n: 2 }, { type: 'gun', x: 24, y: 16 }, { type: 'sniper', x: 28, y: 4 }, { type: 'infantry', x: 25, y: 22, n: 3 }, { type: 'rocketeer', x: 30, y: 13 }, { type: 'infantry', x: 36, y: 15, n: 3 }, { type: 'infantry', x: 13, y: 25, n: 2, patrol: [[13, 25], [26, 26]] }],
    pickups: [{ type: 'rocket', x: 15, y: 4 }, { type: 'rocket', x: 15, y: 26 }, { type: 'medkit', x: 28, y: 20 }, { type: 'ammo', x: 26, y: 8 }],
    specials: { rocket: 6, grenade: 6, smoke: 2 }, objective: { type: 'destroy', tag: 'pos', text: 'Destroy the enemy positions' },
    briefing: 'The council has approved your demolition permit. Verbally. Probably.',
  },
  {
    id: 'm15', name: 'Wrong Turn', biome: 'urban', seed: 165, w: 36, h: 28, squad: 4, start: [18, 14], scatter: 0.08,
    areas: [{ kind: 'road', pts: [[0, 14], [36, 14]], width: 3 }, { kind: 'road', pts: [[18, 0], [18, 28]], width: 3 }, { kind: 'foxhole', x: 13, y: 10.6, w: 2.2, h: 2.2 }, { kind: 'foxhole', x: 21.6, y: 16.4, w: 2.2, h: 2.2 }],
    props: [{ type: 'block', x: 8, y: 6 }, { type: 'block', x: 24, y: 6 }, { type: 'house', x: 8, y: 20 }, { type: 'house', x: 25, y: 20 }, { type: 'sandbag', x: 15, y: 12, n: 2, dx: 0 , dy: 1 }, { type: 'sandbag', x: 21, y: 15, n: 2, dx: 0, dy: 1 }, { type: 'car', x: 13, y: 16 }, { type: 'car', x: 22, y: 11 }, { type: 'wall', x: 15, y: 18, n: 2 }, { type: 'wall', x: 20, y: 9, n: 2 }, { type: 'barrel', x: 5, y: 13 }, { type: 'barrel', x: 31, y: 15 }],
    enemies: [{ type: 'infantry', x: 4, y: 14, n: 3, at: 6 }, { type: 'infantry', x: 32, y: 14, n: 3, at: 22 }, { type: 'grenadier', x: 18, y: 2, n: 2, at: 40 }, { type: 'infantry', x: 18, y: 26, n: 4, at: 60 }, { type: 'gunner', x: 3, y: 14, n: 1, at: 78 }, { type: 'infantry', x: 33, y: 14, n: 3, at: 82 }, { type: 'jeep', x: 2, y: 14, at: 105 }, { type: 'rocketeer', x: 18, y: 2, n: 1, at: 120 }, { type: 'infantry', x: 18, y: 26, n: 4, at: 135 }],
    pickups: [{ type: 'medkit', x: 16, y: 16 }, { type: 'medkit', x: 20, y: 13 }, { type: 'ammo', x: 18, y: 17 }, { type: 'rocket', x: 11, y: 11 }],
    vehicles: [{ type: 'gun', x: 18, y: 11 }],
    specials: { rocket: 3, grenade: 6, mine: 4, gl: 4 }, objective: { type: 'survive', seconds: 165, text: 'Survive the ambush' },
    briefing: 'The map was upside down. This has been noted in your file.',
  },
  {
    id: 'm16', name: 'Hold My Helmet', biome: 'base', seed: 176, w: 38, h: 28, squad: 5, start: [19, 14], scatter: 0.1,
    areas: [{ kind: 'floor', x: 13, y: 9, w: 13, h: 11 }, { kind: 'road', pts: [[0, 14], [38, 14]], width: 2 }, { kind: 'road', pts: [[19, 0], [19, 9]], width: 2 }, { kind: 'trench', pts: [[13.5, 10.8], [25, 10.8]], width: 1 }, { kind: 'foxhole', x: 9.5, y: 11, w: 2.4, h: 2.4 }, { kind: 'foxhole', x: 27, y: 11, w: 2.4, h: 2.4 }],
    props: [{ type: 'radio', x: 19, y: 16, tag: 'radio' }, { type: 'sandbag', x: 14, y: 11, n: 3, dx: 0, dy: 1 }, { type: 'sandbag', x: 24, y: 15, n: 3, dx: 0, dy: 1 }, { type: 'sandbag', x: 16, y: 9, n: 3 }, { type: 'warehouse', x: 4, y: 3 }, { type: 'warehouse', x: 30, y: 21 }, { type: 'crate', x: 22, y: 12 }, { type: 'wall', x: 15, y: 20, n: 8 }, { type: 'barrel', x: 8, y: 13 }, { type: 'barrel', x: 30, y: 13 }],
    enemies: [{ type: 'infantry', x: 2, y: 14, n: 3, at: 10 }, { type: 'infantry', x: 35, y: 14, n: 3, at: 28 }, { type: 'grenadier', x: 19, y: 2, n: 2, at: 48 }, { type: 'infantry', x: 35, y: 14, n: 4, at: 68 }, { type: 'gunner', x: 2, y: 14, n: 2, at: 88 }, { type: 'apc', x: 35, y: 14, at: 110 }, { type: 'infantry', x: 19, y: 2, n: 4, at: 130 }, { type: 'infantry', x: 2, y: 14, n: 4, at: 150 }],
    pickups: [{ type: 'medkit', x: 17, y: 13 }, { type: 'medkit', x: 21, y: 18 }, { type: 'medkit', x: 21, y: 11 }, { type: 'ammo', x: 22, y: 14 }, { type: 'rocket', x: 17, y: 18 }],
    vehicles: [{ type: 'gun', x: 16, y: 14 }, { type: 'gun', x: 23, y: 14 }],
    specials: { rocket: 4, grenade: 6, mine: 4, gl: 4 }, objective: { type: 'survive', seconds: 180, protect: 'radio', text: 'Defend the radio' },
    briefing: 'Guard the radio. It is the only thing here anybody likes.',
  },
  {
    id: 'm17', name: 'Big Trouble', biome: 'base', seed: 187, w: 44, h: 30, squad: 5, start: [4, 25], scatter: 0.1,
    areas: [{ kind: 'floor', x: 22, y: 4, w: 18, h: 12 }, { kind: 'road', pts: [[2, 25], [20, 20], [42, 20]], width: 2 }, { kind: 'road', pts: [[14, 0], [14, 22]], width: 2 }, { kind: 'lake', x: 20, y: 23, w: 8, h: 6 }],
    props: [{ type: 'warehouse', x: 24, y: 5 }, { type: 'warehouse', x: 34, y: 5 }, { type: 'wall', x: 21, y: 8, n: 5, dx: 0, dy: 1 }, { type: 'tower', x: 21, y: 16, guard: true }, { type: 'bunker', x: 30, y: 14 }, { type: 'barrel', x: 29, y: 8 }, { type: 'barrel', x: 30, y: 9 }, { type: 'fuel', x: 37, y: 13 }, { type: 'rock', x: 12, y: 17, n: 2 }, { type: 'rock', x: 17, y: 12, n: 2 }, { type: 'sandbag', x: 24, y: 18, n: 3 }],
    enemies: [{ type: 'tank', x: 27, y: 11, tag: 'heavy', patrol: [[27, 11], [26, 20], [16, 20]] }, { type: 'tank', x: 36, y: 11, tag: 'heavy' }, { type: 'apc', x: 32, y: 19, tag: 'heavy', patrol: [[38, 20], [20, 20]] }, { type: 'infantry', x: 18, y: 19, n: 2 }, { type: 'rocketeer', x: 28, y: 17 }, { type: 'infantry', x: 33, y: 12, n: 3 }, { type: 'infantry', x: 25, y: 10, n: 2 }, { type: 'jeep', x: 14, y: 1, n: 1, tag: 'convoy', at: 25, patrol: [[14, 10], [14, 20], [28, 20], [41, 20]] }],
    pickups: [{ type: 'rocket', x: 8, y: 14 }, { type: 'rocket', x: 18, y: 26 }, { type: 'mine', x: 10, y: 21 }, { type: 'medkit', x: 30, y: 25 }, { type: 'medkit', x: 10, y: 6 }, { type: 'medkit', x: 18, y: 22 }],
    vehicles: [{ type: 'tank', x: 6, y: 21 }],
    specials: { rocket: 8, grenade: 6, mine: 4 }, objective: { type: 'vehicles', tag: 'heavy', text: 'Destroy the heavy vehicles' },
    optional: { type: 'convoy', tag: 'convoy', text: 'Stop the supply convoy' },
    briefing: 'Two tanks, one carrier, five idiots. The odds are theirs. The tank outside is yours.',
  },
  {
    id: 'm18', name: 'Going Home', biome: 'base', seed: 198, w: 46, h: 32, squad: 5, start: [4, 28], scatter: 0.1,
    areas: [{ kind: 'floor', x: 24, y: 3, w: 20, h: 16 }, { kind: 'road', pts: [[2, 28], [18, 22], [30, 18], [34, 11]], width: 2 }, { kind: 'river', pts: [[0, 12], [10, 12], [16, 6], [16, 0]], width: 2.4 }, { kind: 'trench', pts: [[26.5, 15.9], [30.2, 15.9]], width: 1 }, { kind: 'trench', pts: [[33.4, 15.9], [38.5, 15.9]], width: 1 }],
    props: [{ type: 'hq', x: 33, y: 5, tag: 'hq' }, { type: 'wall', x: 23, y: 5, n: 10, dx: 0, dy: 1 }, { type: 'wall', x: 24, y: 19, n: 5 }, { type: 'wall', x: 33, y: 19, n: 8 }, { type: 'tower', x: 24, y: 17, guard: true }, { type: 'tower', x: 42, y: 5, guard: true }, { type: 'radar', x: 27, y: 4 }, { type: 'bunker', x: 39, y: 12 }, { type: 'barracks', x: 26, y: 12 }, { type: 'barrel', x: 31, y: 8 }, { type: 'barrel', x: 38, y: 8 }, { type: 'sandbag', x: 30, y: 14, n: 2 }, { type: 'sandbag', x: 36, y: 14, n: 2 }, { type: 'depot', x: 40, y: 16, tag: 'depot' }],
    enemies: [{ type: 'infantry', x: 16, y: 21, n: 2 }, { type: 'infantry', x: 28, y: 22, n: 3 }, { type: 'gun', x: 33, y: 15 }, { type: 'gunner', x: 37, y: 11 }, { type: 'officer', x: 35, y: 10 }, { type: 'infantry', x: 32, y: 11, n: 3 }, { type: 'rocketeer', x: 38, y: 17 }, { type: 'tank', x: 30, y: 17, patrol: [[30, 17], [30, 22], [20, 22]] }, { type: 'sniper', x: 42, y: 10 }, { type: 'infantry', x: 30, y: 22, n: 3, counter: 6 }, { type: 'infantry', x: 43, y: 21, n: 2, counter: 22 }],
    pickups: [{ type: 'rocket', x: 10, y: 22 }, { type: 'rocket', x: 34, y: 26 }, { type: 'medkit', x: 20, y: 27 }, { type: 'medkit', x: 20, y: 15 }, { type: 'medkit', x: 30, y: 25 }, { type: 'ammo', x: 26, y: 25 }],
    vehicles: [{ type: 'apc', x: 7, y: 25 }],
    specials: { rocket: 8, grenade: 8, smoke: 3, gl: 4 }, objective: { type: 'capture', seconds: 40, zone: { x: 34, y: 11, r: 3 }, text: 'Capture the headquarters' },
    optional: { type: 'destroy', tag: 'depot', text: 'Blow up the last depot' },
    briefing: 'One more and you can go home. They said that last time, too.',
  },
];

const K = 1.5;
/** Layouts are authored on a compact grid and stretched, so distances suit walking speed while buildings keep their size. */
function expand(m: MissionDef, index: number): MissionDef {
  const s = (v: number): number => Math.floor(v * K), pt = ([x, y]: [number, number]): [number, number] => [s(x), s(y)];
  const more = index >= OPENING_MISSIONS + 3 && index < OPENING_MISSIONS + 13 ? 1.2 : 1;
  const zone = (o: MissionDef['objective']): MissionDef['objective'] => (o.zone ? { ...o, zone: { x: s(o.zone.x), y: s(o.zone.y), r: o.zone.r * 1.2 } } : o);
  return {
    ...m, w: s(m.w), h: s(m.h), start: pt(m.start), objective: zone(m.objective), ...(m.optional ? { optional: zone(m.optional) } : {}),
    areas: m.areas.map((a) => ('pts' in a ? { ...a, pts: a.pts.map(pt), width: a.kind === 'road' ? a.width : a.width * 1.2 } : { ...a, x: s(a.x), y: s(a.y), w: s(a.w), h: s(a.h) })),
    props: m.props.flatMap((p) => {
      const row = p.n && Math.max(Math.abs(p.dx ?? 1), Math.abs(p.dy ?? 0)) === 1, q = { ...p, x: s(p.x), y: s(p.y) };
      if (row) q.n = Math.ceil(p.n! * K);
      else if (p.n) { q.dx = Math.ceil((p.dx ?? 1) * K); q.dy = Math.ceil((p.dy ?? 0) * K); }
      return Array.from({ length: p.wide ?? 1 }, (_, i) => (p.dy ? { ...q, x: q.x + i } : { ...q, y: q.y + i }));
    }),
    enemies: m.enemies.map((e) => ({ ...e, x: s(e.x), y: s(e.y), ...(e.type === 'infantry' && e.n && !e.at && !e.counter ? { n: Math.ceil(e.n * more) } : {}), ...(e.patrol ? { patrol: e.patrol.map(pt) } : {}) })),
    pickups: m.pickups.map((p) => ({ ...p, x: s(p.x), y: s(p.y) })),
    ...(m.vehicles ? { vehicles: m.vehicles.map((v) => ({ ...v, x: s(v.x), y: s(v.y) })) } : {}),
  };
}
export const MISSIONS: MissionDef[] = AUTHORED.map(expand);

export function unlockedWeapons(mission: number): string[] {
  const out = ['smg', 'pistol'];
  for (const m of MISSIONS.slice(0, mission + 1)) out.push(...(m.unlock ?? []));
  return out;
}
