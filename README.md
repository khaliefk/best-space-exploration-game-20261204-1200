# HOLLOW CHART

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/khaliefk/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/khaliefk/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

A cartographer run through the Hollow Deep. You fly a survey ship across a seeded sector of planets, stations, wrecks and worse, charting what you find in a survey log that never leaves the screen. The reactor window stays open for five minutes. Recover five artifact fragments, chart at least eight sites, and take the Exit Gate before the window closes.

Fuel is route money. Sites near the home beacon pay modestly. Sites at the rim pay two to three times as much, and getting there costs the fuel you just earned. Every discovery changes the next leg: a deep scan exposes a hidden site, the derelict carries a chart that names three more, and the black hole will throw you across the sector if you ride it well.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files with no network requests and no libraries. Add `?seed=N` to the URL for a fixed sector. The same seed always builds the same Deep.

## Controls

- WASD or arrow keys: thrust. The ship drifts, so brake with thrust against your slide.
- Shift: boost. Faster, and the tank empties at triple rate.
- Space: scan pulse. Costs 2 fuel and names every site the ring touches.
- E: survey the site you are near. Choices cost or pay, and the reactor clock holds while you decide.
- Mouse click on a detected site: set a waypoint with a fuel estimate. Click empty space for a nav point.
- C or Tab: chart map. The clock keeps running while you read it.
- F: emergency burn. Turns 20 scrap into 16 fuel.
- P: pause. R: new run. M: mute.

## The sector

About eighteen sites per run: rocky, gas, ice, jungle and lava planets with surfaces you can read at a glance, two stations with fuel, repairs and a workshop, a derelict, a pulsar whose beams sweep on a beat, a black hole with real pull, a nebula, an asteroid field that bites fast ships, and a comet on a long ellipse you have to intercept. Two sites stay hidden until a deep scan or the derelict chart gives them away.

Fragments wait on the derelict, a lava world, an ice world, the pulsar cache and the comet. Stations sell four upgrades with scrap: tank, engine, scanner and plating. You can lose three ways. The tank runs dry with no scrap to burn, the hull gives out, or the reactor window closes with the gate still ahead.

## Screenshots

- `screenshots/1-play.jpg`: mid-flight beside a gas giant, waypoint set, survey log filling.
- `screenshots/2-discovery.jpg`: the derelict discovery card and its choices.
- `screenshots/3-chart.jpg`: the chart map with range rings and a waypoint to the gate.
- `screenshots/4-title.jpg`: title screen with a pulsar sweeping its beams beside the panel.

Shots stage deterministically with `?shot=play|discovery|chart|title&seed=1`. The staging autopilot flies the real ship through the real mechanics, so each frame shows the game as a player meets it. The same autopilot flies a full winning route in the headless test: five fragments, nine charted sites, gate taken with time to spare on seed 1.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library in `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/` splits one job per file. `config.js` holds the tuning, `world.js` builds the sector, `ship.js` flies it, `discovery.js` runs site choices and upgrades, `render.js` draws the Deep, `ui.js` draws the HUD, log, cards and chart, `audio.js` synthesizes every sound, and `shots.js` holds the autopilot and screenshot staging. MIT licensed; see `LICENSE`.
