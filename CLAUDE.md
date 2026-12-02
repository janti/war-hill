# WAR HILL - operating manual

Small-squad action game. Small squads, big explosions, permanent death, dark humour.
Everything (art, music, names, maps, code) is original. Ships as a standalone Windows game (Electron) and as a static site: no backend, no accounts, no network.

## Resume protocol
1. Read docs/STATE.md, then the top of docs/TASKS.md. `git status`.
2. Read only the files for the next task. Do not regenerate plans or repeat finished work.
3. Implement, verify, update STATE/TASKS/ACCEPTANCE, commit.

Memory: docs/GAME_SPEC.md (rules), STATE.md (now), TASKS.md (backlog), DECISIONS.md, ACCEPTANCE.md (verification).

## Commands
- `npm run dev` / `build` / `typecheck` / `test` (Vitest) / `test:e2e` (Playwright)
- `npm run assets` regenerates public/assets/atlas.* (only after editing scripts/generate-assets.ts; output is committed)
- `npm run desktop` runs the Electron game; `npm run desktop:build` writes installer and portable exe to release/; then `npm run test:desktop`
- `npm run validate` checks mission structure and reachability

## Conventions
- Strict TypeScript, `erasableSyntaxOnly` (no enums, no parameter properties); imports carry `.ts` so node can run scripts directly.
- src/game/sim is pure TypeScript with no Phaser or DOM: deterministic, fixed 60 Hz step, seeded RNG. It emits events; rendering and audio consume them and never decide gameplay.
- src/game/campaign.ts and save.ts are pure too. Content lives in src/game/data as tables: add rows, not classes.
- DOM for menus and HUD (src/game/ui), Phaser for worlds. Touch the DOM only when a value changes.
- Version bumps: use `npm version X.Y.Z --no-git-tag-version`; never edit package-lock.json by text replacement.

## Non-negotiable
- Max 5 controlled soldiers. Mouse-first. Missions 3-8 min, one primary objective, at most one optional.
- Permanent death, exactly one grave per dead soldier, the crowd on the station platform equals the recruit pool, blood on by default.
- No RTS, RPG trees, base building, monetisation.

## Context rules
Read targeted sections; never dump atlas files, maps or node_modules. Keep reports short. Do not weaken failing tests.

## Definition of done
Implemented, relevant tests pass, seen working in the browser when visual, docs updated. Never claim untested work.
