# Meadowvale — A Cozy Farming Game

![Bounty](https://make.fun/badge/best-gardening-game-20261201-2200.svg)
![Rank](https://make.fun/badge/best-gardening-game-20261201-2200/alucardjajang-droid/meadowvale-20261202/rank.svg)
![Reward](https://make.fun/badge/best-gardening-game-20261201-2200/alucardjajang-droid/meadowvale-20261202/reward.svg)

A cozy open-ended 2D top-down farming sim for the
[best-gardening-game-20261201-2200](https://make.fun) bounty ($100, 50 paid places).
Harvest Moon warmth with a hand-painted pixel-art look: tend your beds through
four 14-day seasons, befriend the villagers, upgrade your tools, and ship your
harvest for gold.

## Play

Open `game/index.html` in a desktop browser — **100% offline**, no server, no
CDN, no network. Double-clicking the file works.

| Key | Action |
|---|---|
| WASD / Arrow keys | Walk |
| Click / Space / E | Use the selected tool, plant, harvest, talk, interact |
| 1–8 / mouse wheel | Change hotbar slot |
| B / I | Backpack (Seeds · Harvest · Materials) |
| C | Season calendar |
| Esc | Settings (volume, mute, save, reset) |

## Features

- **12 crops, 3 per season, 4 growth stages** — Spring Turnip / Potato /
  Strawberry, Summer Radish / Tomato / Golden Corn, Autumn Carrot / Pumpkin /
  Sweet Yam, Winter Snow Turnip / Frost Berry / Crystal Herb. Regrowable crops
  keep producing after harvest; out-of-season crops wither.
- **Tools & upgrades** — Hoe, Watering Can, Scythe, Axe. Bring gold and wood
  to Bram at the Windmill for Copper / Silver / Gold upgrades (wider area,
  bigger can, fewer swings).
- **3 villagers** — Clara (Seed Shop, 8 AM–6 PM), Bram (Windmill workshop),
  Old Finn (fishing at the pier). Give them their favourite crops to raise
  hearts and unlock seed discounts, upgrade discounts, and weather tips.
- **Economy** — Ship harvest in the bin beside the farmhouse and collect the
  gold in the morning ledger; or sell instantly at Clara's shop. Day 7 of
  each season is Market Bonus Day (+20% sell prices).
- **Season calendar, always on screen** — the 14-day strip in the HUD, and a
  full calendar (C) with a 3-day weather forecast and an in-season crops guide.
- **3 zones** — Meadowvale Farm (house, shipping bin, well, fenced field,
  river, windmill), Village Square (seed shop, windmill, plaza, fountain),
  Riverside & Woods (animated river, wooden bridge, pier, choppable trees).
- **Procedural audio** — a gentle pentatonic BGM theme per season plus
  farming SFX, all synthesized live with the Web Audio API. No audio files.
- **Persistence** — auto-save to `localStorage` (`meadowvale_save_v1`);
  manual save & reset in Settings.
- **Stamina** — tools cost stamina; eat harvested crops to recover, or sleep
  at the farmhouse to restore it fully.

## Tech

- Classic `<script>` files under a single `window.MV` namespace (file://
  safe, no modules, no bundler). Entry: `game/index.html`.
- AI-generated sprite art (crops, structures, characters, tools) sliced from
  sprite sheets; terrain, water, fences and particles are drawn in code.
- `main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via
  `vendor/makefun-game.ts`. Run it with `node main.ts`.

## Screenshots

1. `screenshots/01-cover.jpg` — Spring farm overview: beds at all four
   growth stages, the farmer with the watering can, farmhouse, windmill and river.
2. `screenshots/02-watering.jpg` — Watering a bed: droplets, wet soil.
3. `screenshots/03-inventory.jpg` — Backpack: Seeds / Harvest / Materials.
4. `screenshots/04-calendar.jpg` — Season calendar: 14-day grid, forecast,
   in-season crops guide.

## License

MIT — see [LICENSE](LICENSE).
