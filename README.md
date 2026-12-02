# War Hill

Small squads. Big trouble. A browser action game in the spirit of the small-squad shooters of the early nineties, with original art, music, maps and code.

```
npm install
npm run dev      # http://localhost:5199
npm run build    # static site in dist/, deploy anywhere
```

Pale water is shallow: slow, but you can shoot. Dark water is deep: soldiers swim very slowly and cannot use any weapon. Bridges and boats are there for a reason.

Recruit soldiers from the queue, keep them alive through 18 missions, bury the ones you could not. Death is permanent.

| Input | Action |
|---|---|
| Left mouse (hold) | Move |
| Right mouse (hold) | Fire at the cursor |
| Both buttons, X or Shift+right | Special weapon |
| 1-5 / Q | One soldier / whole squad |
| E, T, R | Swap gun, next special, reload |
| G / F | Grenade / take weapon, enter or leave a vehicle |
| WASD, Space, wheel | Camera, centre, zoom |
| Esc | Pause, settings, retreat |

## Windows version
`npm run desktop:build` creates two files in `release/`:
- `War-Hill-Setup-1.2.0.exe`: installer with shortcuts and uninstaller.
- `War-Hill-Portable-1.2.0.exe`: one file, no installation. It unpacks itself first, so it starts more slowly.

Neither needs a browser, Node or a network connection. Saves are in `%APPDATA%\War Hill`. F11 or Alt+Enter toggles full screen. The files are unsigned, so Windows SmartScreen may ask for confirmation on other computers. `npm run desktop` starts it without packaging.

## Saves
Progress lives in the browser's LocalStorage. Deaths are written at once. Closing the page during a mission restarts it with the survivors; nobody comes back and nobody is recruited twice. A damaged save is kept aside and the previous one is restored.

## Development
`npm run typecheck`, `npm test`, `npm run test:e2e` (once: `npx playwright install chromium`), `npm run validate`, `npm run assets`, `node scripts/balance.ts 20` (bot report), `node scripts/tour.ts m7` (screenshots). Project memory: CLAUDE.md and docs/.

## Known limitations
- Mouse and keyboard only; no touch controls.
- Balance and length are tuned with a bot, not with a group of players. The bot finishes most missions in under a minute; people take longer.
- Automated browser tests run in Chromium only.
