# WAR HILL - game specification (durable)

Identity: fast, readable small-squad action. Emotional core: cheerful recruits on the platform vs. growing graveyard. Losing a veteran must hurt.

## Title screen
The company photograph (scenes/title.ts): cheerful painted backdrop on a battlefield; after every flash one of ten soldiers is replaced by a cross while the photographer comments; then fresh faces march in. Song: public/assets/rank-and-file.mp3 (supplied by the author, tags removed), loops, fades out on Enlist. Dev and tests skip it with /#hill.

## Loop
Hill -> briefing -> mission -> debrief (promotions, casualties) -> hill (new graves, recruits leave by train) -> replacements -> next mission.

## Memorial hill (main menu)
Terraced cemetery with stone walls, stairs, bell tower and gravedigger above a railway station. One grave per dead soldier, deterministic plots, 150+ supported, candles for veterans (3+ missions). The platform crowd is the recruit pool (up to 36 drawn, exact count on the departure board). Recruits sit, sleep, drink coffee, look at the graves, push. New soldiers board a steam train. Time of day and weather follow campaign progress; dawn for the last mission. Deliberately our own composition: do not turn it back into a round grave hill with a queue in front. Every grave is a cross on a slab: the slab ALWAYS shows the rank insignia, the cross gets finer with missions survived (0 plain wood, 1 carved wood, 3 stone, 6 ringed stone, 10 gilded marble, 14 golden with wreath). Hover shows name and rank. Grave click: name, rank, missions survived, kills, mission of death, epitaph. Actions: New Campaign (confirm if one exists), Continue, Next Mission, Barracks, Memorial, Settings, Credits. Shows active, veterans, fallen, recruits, progress.

## Campaign
Recruits: Weekend Warrior 150, Standard Issue 100, Meat Grinder 60. Every soldier consumes one. Dead never return. Failure resurrects nobody. No living soldiers and no recruits = campaign over.
Ranks: Recruit, Private, PFC, Corporal, Sergeant, Staff Sergeant, Lieutenant, Captain, Major, Colonel. XP: participation, survival, kills, objective. Bonuses grow evenly to Colonel: 45% tighter aim, 30% faster reload, 25% faster reaction, 15% longer range; never health or damage. Shown in barracks and on promotion.
Difficulty changes reactions and ammo, never enemy health.

## Controls
LMB move, RMB (hold) fire, both or Shift+RMB fire the selected special, X rocket, G grenade, C launcher, V smoke, B mine. The selection changes only with T or a HUD click, never by itself, 1-5 select, Q all, E swap weapon, T cycle special, R reload, F interact/vehicle, Space centre (WASD frees the camera; it follows again by itself when the walking squad nears the edge), WASD camera, wheel zoom, Esc pause.

## Weapons (data/weapons.ts)
SMG, assault rifle, shotgun, LMG, sniper, pistol, suppressed SMG, rocket launcher, grenade launcher, flamethrower, hand grenade, smoke grenade, mine, mounted MG. Heavy ammo limited, standard plentiful. Explosions hurt friends.

## Enemies
FSM: idle patrol alert chase attack reposition retreat dead. Infantry, machine gunner, grenadier, sniper, rocket soldier, officer, tower guard, mounted gun, light armour, tank. Sight + line of sight, hearing; no omniscience.

## Bodies and shouts
Enemies shout when they die (voice.ts, variant 3c picked by ear, slightly different speed each time). Bodies twitch when hit, never stop bullets and give no experience. Only shots aimed at the body (cursor within 30 px) count: two hits per stage: skull, ribs, boxer shorts with hearts, skeleton sits up with a sign, heap of bones plus a form stamped DECEASED. AGAIN. A blast goes straight to the skeleton, the next one to bones. Clean cartoon bones, no innards; the joke is on the player. The debrief bills wasted rounds, `stats.complaints` shows on the departure board. The newest 50 stay loose, older ones become part of the ground. Blood follows the blood setting.

## World
Biomes: jungle, desert, snow, countryside, urban, base. Shared tiles and destructibles (huts, fences, sandbags, barrels with chain reactions, vehicles, bridges, towers, walls, small trees). Destruction updates navigation.
Vehicles: jeep, light armour, motorboat, tank; arcade handling.

## Formations
Walking soldiers take slots turned to the direction of travel: 2 side by side (18 px apart), 3 wedge, 4 diamond, 5 wide wedge. Slots are assigned so paths do not cross and kept while the button is held. A soldier whose slot is blocked or clearly farther than the leader's goal walks behind the leader instead (bridges, gaps). Vehicles keep the old spread.

## Holes (trenches, foxholes, craters)
Holes are shapes in pixels (map.holes), not tiles: foxhole round, step radius 15 and bottom 7; trench along a segment, 28 px wide with a 12 px bottom; rocket crater step 12; fuel or depot crater step 20, bottom 9. pitAt() answers for a point, map.pit summarises tiles for path costs and vehicles. Step: 75% speed, weapons work, bullets from more than 70 px stop in the lip 60% of the time, blasts x0.7. Bottom: 60% speed, only the hand grenade works, bullets from more than 40 px never hit, sight in or out only within 40 px, blasts x0.45, but a blast inside the same hole x1.5. Enemies at the bottom climb to the step to fight and prefer steps as cover. Ground vehicles cannot enter the bottom. Blasts with damage 140+ (rocket, cannon, mine, depot, fuel) dig a bowl, radius 85+ a hole with a bottom; never in water, on concrete or under props; at most 40 per mission. Holes are drawn from the same shapes, so what looks like a hole is one. No scatter grows in them. Missions with dug positions: m3, m7, m13, m15, m16, m18. Designed holes never lie on a road (tested); blasts may dig anywhere.

## Water
Shallow (pale): 58% speed, weapons work. Deep (dark): swimming at 32% speed, no guns, grenades or specials, for enemies too; it puts out fire. Paths prefer bridges when they are quicker. Vehicles except boats cannot enter deep water; a collapsing bridge sinks vehicles and leaves people swimming. Ice is dry.

## Terrain
Shores, paths and fields curve (3x3 spline blend in rendering/terrain.ts) with banks, ruts, low relief, reeds and shadows; pavement stays straight. Rivers cut roads, so bridges are real crossings: planks across the direction of travel, rails, piles, straight ends. Plants grow in groves and near water. Still pixel art: no gradients, no blur.

## Light (rendering/lighting.ts)
Pixel art at the same resolution as before, finished by one pass in the asset script (light from the upper left, coloured outlines, cool shade, dithering). Missions get a multiplied light map (ambient colour by campaign mood, snow always cold), lights from shots, fire, explosions, lamps, headlights and lanterns at night, silhouette shadows, cloud shadows and water glints. Setting "Dynamic light and shadows" turns it off. Purely visual: the simulation knows nothing about darkness. Keep it characterful: no high-resolution art, no blur.

## Backdrops (rendering/backdrops.ts)
Station and title are painted once at 480 x 270 with ordered dithering: cloud banks lit by the horizon, hazy ridges, shaded terraces and dry-stone walls, puddles in rain. The station light stands behind the hill, so shadows fall towards the viewer; sun rays, mist and lamp reflections follow the mood. The title has searchlights, gun flashes, embers and a folded, bullet-torn cloth.

## Mood
Slightly dark, cool and desaturated world (src/game/rendering/grade.ts) with a vignette; soldiers, effects and graves keep full colour for readability.

## Objectives
eliminate, destroy (structures), vehicles, rescue, capture, extract, survive, convoy.

Capture missions are held for 20-40 s against a counterattack (`counter` groups).

## Missions (22)
Four easy openers teach the game: t1 First Day at Work (4 enemies), t2 Return to Sender (destroy crates), t3 Somebody Else's Lunch (capture), t4 The Scenic Route (extraction over a river). At most 3 enemies per soldier there, at most 5 in the next three; `ease` makes early enemies slower and less accurate. Then the original eighteen:
1 Overtime (eliminate); 2 Bad Neighbours (huts); 3 Bridge Problems (capture bridge); 4 Jungle Fever (patrols); 5 Special Delivery (ammo depot); 6 Get Him Out (rescue); 7 Sand in Your Boots (capture desert camp); 8 Boom Business (fuel depot); 9 Tank You Very Much (tank); 10 Cold Reception (eliminate); 11 Snow Business (radar); 12 Ice to Meet You (extraction); 13 Unhappy Farmers (capture farm); 14 Urban Renewal (destroy positions); 15 Wrong Turn (survive ambush); 16 Hold My Helmet (defend); 17 Big Trouble (heavy vehicles); 18 Going Home (capture HQ).
Squad: t1-t3 = 2, typical 3-4, max 5. One-line humorous briefings.

## UX
HUD: mission, objective, remaining; soldier cards (portrait, name, rank, health, weapon, ammo, selection; dead = grey + grave); minimap; objective markers. Debrief with humorous rating. Barracks: view, pick squad, assign weapon. Audio: Web Audio synthesis, starts after first input; master/music/effects/mute. Blood intensity setting.

## Platform
Standalone PC game for Windows x64: installer and single-file portable exe. Starts without a browser, server or network. Starts in full screen; F11 or Alt+Enter toggles a window. Quit through the corner ✕, Ctrl+Q, Esc on the hill, the menu or the pause screen, always with a confirmation. One instance at a time. The browser build must keep working from the same source.

## Saves
Versioned LocalStorage, validated, previous save kept as backup, corrupted data preserved under another key.
Three slots (slot 1 = original keys, so old saves stay). Export writes the save as a JSON file; import validates and migrates it like a normal save, asks before replacing, and refuses anything else.
Active-mission policy: participants and confirmed deaths persist immediately. Closing the browser mid-mission restarts that mission with the surviving participants; unconfirmed kills are lost; nothing is duplicated.
