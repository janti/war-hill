# Tasks
Done: P0 full-loop and refresh browser tests; P1 simulation tests, known defects, biome and vehicle inspection, audio unlock test; README; frame rate.
Done: standalone Windows version with Electron.
Done: graves with rank insignia and six cross tiers; counterattacks; late arrivals in m4, m9, m10.
Done: wading and swimming rules, deep water in 13 missions (m10-m12 have ice, m15-m16 none), darker palette.
Done: railway station menu with train, gravedigger, weather and time of day; third-party notices.
Done: four easy opening missions, gentler m1-m7, own key per special weapon, save version 3.
Done: natural terrain, real bridges, groves, shadows.
Done: hopping bodies, death shouts, full screen, quit from anywhere.
Done: skeleton stages, signs, forms, wage bill, complaints; new death shout (3c).
Done: title screen with company photograph and song.
Done: stronger, visible rank bonuses.
Done: three save slots, export and import.
Done: refined sprites, dynamic light, silhouette shadows, clouds, glints.
Done: repainted station and title backdrops with light, shadows and weather.
Done: formations; trenches, foxholes and blast craters with two depths.
## [P2]
- [ ] The test bot does not use holes; balance of m15/m16 for people may be easier than the bot suggests
- [ ] Run the installer by hand on a clean PC; consider code signing (Windows SmartScreen warns about unsigned programs)
- [ ] npm audit reports development-only findings (vitest, electron-builder); update when compatible versions exist
- [ ] Human playtest: the bot needs 37-180 s per mission, the target for people is 3-8 min. Lengthen missions that feel short (m5, m12, m1, m2, m11 are now the shortest)
- [ ] Balance by feel: bot win rates are lowest in m15, m16, m17 (about 35-45%)
- [ ] Listen to music and effects; adjust levels
- [ ] Firefox and WebKit runs: needs `npx playwright install firefox webkit` (a download, ask first)
## [P3]
- [ ] Daily challenges, cosmetics, more weather, accessibility options
