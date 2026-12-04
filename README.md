# WAR HILL

### Small squads. Big trouble.

![The company photograph: after every flash one soldier is replaced by a cross](docs/images/title.png)

![Crosses on the terraces, a steam train in the rain and recruits waiting on the platform](docs/images/hill.png)

**The platform is full. The hill is empty. Both are about to change.**

War Hill is a fast, darkly funny squad shooter for PC, inspired by the small-squad action games of the early nineties. Take up to five tiny soldiers with names like *Biscuit Plum* and *Gravy Fusspot* into 22 short missions. Point, click, blow things up, and try to bring everybody home.

You will not bring everybody home.

## The hill remembers

Recruits wait at the station with their suitcases, dozing, drinking coffee and trying not to look up. The departure board is honest: *Front, one way. Return, cancelled.* Every soldier you lose gets a grave on the terraces above, and nobody ever comes back. Not by retrying, not by reloading.

- **Their rank is on the stone.** Ten ranks, from Recruit to Colonel. Every promotion means straighter shots, faster reloads and longer range. None of it stops bullets.
- **Their service is in the cross.** A rookie gets two planks. A veteran of fourteen missions gets gold and a wreath.
- **Their epitaph is unhelpful.** *"Thought cover was optional."*

Night falls, rain turns to snow, candles burn for the veterans, and the platform slowly empties.

![Night at the station: candles on the graves, few recruits left](docs/images/night.png)

By mission ten you will have a favourite. That is when it starts to hurt.

## Into the field

| | |
|---|---|
| ![Desert firefight beside a watchtower](docs/images/desert.png) | ![A squad under fire from a tank](docs/images/tank.png) |
| ![Snow mission among pines and a frozen lake](docs/images/snow.png) | ![Firefight on a wooden bridge over a reedy river](docs/images/river.png) |

- **Pixel art in real light.** Muzzle flashes, fires and explosions light up the battlefield, everything casts its own shadow, and the night has lanterns. Prefer it plain? One switch in the settings.
- **22 missions in 6 environments:** jungle, desert, snow, countryside, city and military base.
- **14 weapons**, from the trusty SMG to flamethrowers, rockets and mines. *"Remember where you put it."*
- **The dead have opinions.** Keep shooting a body and it loses its hat, its uniform and finally its patience. Wasted ammunition is deducted from your wages, and complaints are posted at the station.
- **Almost everything breaks.** Flatten huts, set off chains of fuel barrels, or drop a bridge from under a tank.
- **Jeeps, light armour, tanks and motorboats**, some of them yours.
- **Enemies that look and listen.** They cannot see through walls, but they do hear gunfire. A quiet gun changes the plan.
- **Formations.** Two walk side by side, three in a wedge, four in a diamond. Where it gets narrow they fall into a column by themselves.
- **Holes worth jumping into.** Trenches and foxholes have a firing step to shoot from and a bottom where no bullet reaches, but nothing gets out either, except a hand grenade. Rockets and exploding fuel dig new holes as you go.
- **Water with consequences.** Wade and shoot in the shallows. In deep water you swim slowly and cannot fire a shot.
- **Three difficulty levels:** Weekend Warrior, Standard Issue and Meat Grinder. The last one advises you to bring a shovel.

No accounts, no ads, no loot boxes and no internet connection needed. Just you, the mouse and the paperwork.

## Play

You need [Node.js](https://nodejs.org) to build the game (developed with version 24).

**Windows game**

```
git clone https://github.com/janti/war-hill.git
cd war-hill
npm install
npm run desktop:build
```

The `release` folder then holds a portable exe (one file, nothing to install) and an installer. The finished game needs neither Node nor a browser. The files are unsigned, so Windows SmartScreen may ask for confirmation on other computers.

**In the browser**

```
npm install
npm run dev
```

Open http://localhost:5199.

## Controls

| Input | Action |
|---|---|
| **Left mouse** (hold) | Move |
| **Right mouse** (hold) | Fire at the cursor |
| **X** | Rocket launcher |
| **G** | Hand grenade |
| C / V / B | Grenade launcher / smoke grenade / mine |
| **Both mouse buttons** or Shift+right | Selected special weapon (yellow frame) |
| 1-5 / Q | One soldier / whole squad |
| T | Change the selected special |
| E, R | Swap gun, reload |
| F | Take a weapon, enter or leave a vehicle |
| WASD, Space, wheel | Camera, centre, zoom |
| Esc | Pause, settings, retreat |
| F11 or Alt+Enter | Full screen or window (Windows game) |
| ✕ in the corner, Ctrl+Q, or Quit in the menu and pause screen | Close the Windows game |

## Good to know

- **Three campaigns.** Pick a slot under Campaigns. Export a campaign to a file to back it up or move it to another computer, then import it there.
- **Saves are automatic.** Deaths are written at once. If you quit during a mission, it restarts with the survivors. The Windows game keeps its saves in `%APPDATA%\War Hill`, separate from the browser.
- **Blood** is on by default and can be turned down or off in the settings.
- **Mouse and keyboard only.** There are no touch controls.
- **Still being tuned.** Mission length and difficulty have so far been balanced mostly with a test bot. Feedback is welcome.

## Under the hood

TypeScript, Phaser 3, Vite and Electron. All pixel art is generated by a script, and all music and sound effects are synthesised while you play. The game rules run without graphics, so a bot can play every mission in the test suite.

<details>
<summary>Developer commands</summary>

| Command | Purpose |
|---|---|
| `npm run typecheck`, `npm test` | Types and unit tests |
| `npm run test:e2e` | Browser tests in Chromium (first `npx playwright install chromium`) |
| `npm run test:desktop` | Tests the packaged Windows game (after `desktop:build`) |
| `npm run build` | Static website in `dist/` |
| `npm run desktop` | Windows game without packaging |
| `npm run assets` | Regenerates the sprite atlas and icon |
| `npm run validate` | Checks all missions |
| `node scripts/balance.ts 20` | Bot results per mission |
| `node scripts/tour.ts m7` | Mission screenshots |

Design rules and project status: [GAME_SPEC](docs/GAME_SPEC.md), [STATE](docs/STATE.md), [TASKS](docs/TASKS.md).

</details>

---

Third-party licences: [THIRD_PARTY_NOTICES](public/THIRD_PARTY_NOTICES.txt).

*Return tickets are non-refundable. Also non-existent.*
