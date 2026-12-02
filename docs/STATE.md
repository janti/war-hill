# State (2026-12-02)
CURRENT PHASE: Code for milestones A-C is in place; verification and polish (D) barely started.
LAST VERIFIED BUILD: typecheck clean; production build passed before the last small audio edit and the e2e files were added.
PLAYABLE FEATURES: hill, queue, graves, barracks, 18 missions in 6 biomes, 13 player weapons plus mounted gun, 10 enemy types, vehicles, destruction, ranks, saves, synthesised audio.
CURRENT WORK ITEM: verify the full loop in a browser.
NEXT ACTION: top of docs/TASKS.md.
RELEVANT FILES: src/game/sim (rules), src/game/scenes, src/game/ui/app.ts (menus, lifecycle), scripts/balance.ts (bot report).
KNOWN DEFECTS:
- HUD card cuts off the ammo reserve ("23/3..."); specials wrap to a second row.
- A new campaign's recruits walk in from far right, so the queue looks nearly empty for some seconds.
- Vite warns about importing /public/assets/atlas.png from CSS; the atlas is shipped twice.
TEST STATUS: 11 unit tests passed (campaign, ranks, saves). 1 Playwright smoke test passed (new campaign, recruit, enter mission, move, fire). 18/18 missions structurally valid. Bot (10 seeds) won every mission at least 3 times out of 10 in the latest runs; m11, m15-m18 are the hardest.
NOT VERIFIED: casualty -> grave -> replacement in the browser, refresh mid-mission, debrief, vehicles on screen, audio by ear, frame rate, missions 2-18 visually, human mission duration (the bot needs 16-180 s; the target is 3-8 min).
BLOCKERS: none. Browser pane: preview_start may pick the futsal project's launch.json; use `npm run test:e2e` or port 5199.
