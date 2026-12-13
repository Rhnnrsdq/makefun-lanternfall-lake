# Lanternfall Lake

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Rhnnrsdq/makefun-lanternfall-lake/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Rhnnrsdq/makefun-lanternfall-lake/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

One dock, one mountain lake, one day from first light to lanternfall. Fill
your log before dark.

A complete, original fishing game that plays offline in a desktop browser
from its own static files. A six-minute day from dawn to dusk with the palette
and sun shifting as the clock runs; nine original species swimming as shadows
under the surface (the golden Duskcrown Goldfin only rises near dusk); a
charged cast with a sweet spot that scares fish when overcharged; nibbles
before the real bite; a tension-and-stamina fight where lingering in the red
snaps the line; a catch card and lake log for every landing; and a dock shop
where rods, lines, baits and buckets each change how you play.

## Play

Serve the `game/` folder with any static HTTP server and open it in a
desktop browser:

```sh
python3 -m http.server -d game 8080
# then open http://localhost:8080
```

Hold `Space` / mouse to charge the cast, release in the green zone; tap to
hook on the bite; hold to reel, release to give line. Arrow keys nudge the
aim. `B` opens the dock shop, `L` the lake log, `P` pause, `M` mute, `R`
restart the day. Add `?seed=N` to the URL for another lake.

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/`
  (config, seeded random, lake/fish behaviour, game state, renderer, HUD/log/
  shop, input, audio synth, screenshot staging). No libraries, no network,
  everything drawn in code.
- `main.ts` — Node 22 program that hands the entry in: copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json` with the
  vendored make.fun game library.
- `tools/check-fishing.mjs` — headless simulation across 40 seeds: catches,
  line snaps, species spawning, and log/coin math.

MIT licensed; see `LICENSE`.
