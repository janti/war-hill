# State (2026-12-02)
CURRENT PHASE: P0 and P1 done. Release candidate; human playtesting is what remains.
LAST VERIFIED BUILD: production build passes and was opened in Chromium (mission 16 started, no errors, no test handle).
PLAYABLE FEATURES: complete campaign loop, 22 missions, 6 biomes, all weapons, 10 enemy types, 4 vehicles plus mounted gun, saves, synthesised audio.
CURRENT WORK ITEM: none.
NEXT ACTION: top of docs/TASKS.md.
RELEVANT FILES: src/game/sim (rules), src/game/scenes, src/game/ui/app.ts, scripts/balance.ts (bot report), scripts/tour.ts and scripts/hill-shots.ts (screenshots).
KNOWN DEFECTS: none known. Audio runs (context state checked) but nobody has judged it by ear.
TEST STATUS: 82 unit tests, 10 browser tests, 1 desktop test, 22/22 missions valid. The bot finishes every mission on at least one of 14 seeds.
PERFORMANCE: 1920x1080, Intel UHD, headless Chromium: 143-145 fps in m4 and m17 with and without dynamic light (display limit), 144 fps on the hill with 130 graves. Game script up to about 2 ms per frame.
BLOCKERS: none.
DESKTOP: release/ (not in git) holds War-Hill-Setup-1.11.0.exe and War-Hill-Portable-1.11.0.exe. Packaged game tested: full screen, start, play, quit prompt, save after restart, quit, no outside requests. Portable exe opened and closed cleanly. The installer itself has not been run. Unsigned.
NOTES: e2e uses port 5197 and wipes test-results/ (temporary scripts go to .tmp/), tour 5198, `npm run dev` 5199 (the user plays there; do not kill it). Very long Bash heredocs fail on this machine: use Write.
