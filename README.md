# LANTERN POST: 7 drops, 1 storm

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/z1ef/lantern-post-flight/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/z1ef/lantern-post-flight/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

A dusk mail run in the browser. You fly a little mail plane up a lantern-lit
coast at last light: drop a pouch into each of seven village rings, mind the
wind, your fuel and your hull, stay ahead of the storm front sweeping in
behind you, then land at North Field before dark.

## How to play

- **W / S** or **↑ / ↓** — climb and dive
- **A / D** or **← / →** — bank and turn
- **SHIFT / CTRL** — throttle up and down
- **SPACE** — drop the mail pouch (the reticle predicts where it lands)
- **Hold mouse** — steer toward the pointer
- **P** — pause · **M** — mute

Scoring: a pouch within 25 m of the ring centre is a bullseye (500), with
350 / 200 / 80 for wider bands. Landing, spare fuel, an intact hull and a
fast run all add bonus points. Slow flight stalls, the storm shreds the
hull, and an empty tank means gliding for the nearest strip.

Three difficulties — Calm Dusk, Sea Breeze and Gale Warning — change the
storm's speed and the wind's push.

## Running it

The game is plain static files with no build step and no network requests:
serve the `game/` folder with any static server and open `index.html`.
This repository also carries a small preview server:

```
node serve.ts
```

then open the local address it prints. `main.ts` hands the game in: it
copies `game/` and `screenshots/` to the output directory and writes the
dossier the judge reads.

## Layout

- `game/src/config.js` — tuning, scoring bands, difficulties
- `game/src/terrain.js` — the coast heightfield, villages and strips
- `game/src/flight.js` — throttle, pitch, bank, stall, fuel and hull
- `game/src/pouch.js` — pouch drops, chute physics and scoring
- `game/src/storm.js` — the diagonal storm front and its gusts
- `game/src/render.js` — the 3D projector, terrain, plane and weather
- `game/src/hud.js` — instruments, markers and screens
- `game/src/main.js` — world state, sortie rules and the game loop

MIT licensed. Original code, art and sound (synthesized in WebAudio); no
libraries, no external assets.
