# vale-lantern-crossing

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/CherlyLucy/vale-lantern-crossing/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/CherlyLucy/vale-lantern-crossing/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

# 🏮 Lantern Vale — Courier of the Flooded Vale

An open-world delivery game in one static folder. You are the lantern courier
of a flooded valley: carry five parcels between seven named landmarks — on
foot along the Lantern Road, or under sail across the lakes — and relight the
Ember Lighthouse.

![Cover](screenshots/1-cover.jpg)

## The world

- **3.6 km × 2.6 km of open vale** — rolling hills, pine forest, marsh, a
  great lake, a harbour bay and a ring of border mountains, all generated
  from one heightfield that the 3D view, the minimap and the full map share,
  so the map always matches the world.
- **Seven landmarks on the horizon**: Port Lumen, the Windmill of Three
  Sails, the Sunken Bell Tower, the Arch of Tides, the Crystal Spire, the
  Ember Lighthouse and the Skyroot — each labelled in-world and on the map.
- **Two ways to cross**: run the causeway road (sprint, stamina, jump, swim)
  or board your skiff — far faster in deep water, dragging in the shallows,
  aground on the bank, and burning lantern oil under sail. Route choice is
  the game.
- **A five-delivery quest chain** with named givers and receivers, a tracker
  HUD, a gold objective beacon, coin and oil rewards, and a finale that
  lights the lighthouse.
- **Detours that pay**: 24 glowmotes and 3 hidden shrines off the road.
- **Alive**: villagers with something to say, birds wheeling over the lakes,
  leaping fish, fireflies, a full day/night cycle, rolling rain fronts, and
  synthesised WebAudio music and weather (no audio files).

## Controls

| Key | Action |
|---|---|
| W A S D | Move / sail (throttle + rudder aboard) |
| Shift | Sprint (drains stamina) |
| Space | Jump |
| E | Talk · collect / deliver · board / leave the skiff |
| Mouse drag / ← → | Look around |
| Wheel | Camera distance |
| M | Full map |
| H / Esc | Help / pause |
| F | Mute |

## Run it

No build step, no dependencies, no network. Either open `game/index.html`
in a desktop browser, or serve the folder:

```sh
node serve.ts          # then open http://localhost:8080
```

Screenshot scenes (deterministic): `?shot=1` cover vista, `?shot=2` under
sail, `?shot=3` full map, `?shot=4` night at Port Lumen.

Logic tests (movement, sailing, quest chain, map/route maths):

```sh
node tests/logic.test.mjs
```

## How it's built

Plain ES modules, a tiny software 3D renderer on Canvas2D (flat-shaded
polygons, painter's sort, distance fog) — no library, no external assets.

| File | One clear job |
|---|---|
| `game/src/config.js` | Every tuning number, landmark, route and delivery |
| `game/src/world.js` | Heightfield, biomes, road maths, scattered props, critters |
| `game/src/player.js` | Courier + skiff movement physics |
| `game/src/quests.js` | Delivery chain, coin/oil/mote/shrine economies |
| `game/src/render3d.js` | Camera, projection, polygon soup, shape builders |
| `game/src/render.js` | Sky/day cycle, terrain, water, landmarks, people, boat |
| `game/src/hud.js` | Quest tracker, compass, minimap, full map, screens |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/audio.js` | Synthesised music, weather and chimes |
| `game/src/shots.js` | The four deterministic screenshot scenes |
| `game/src/main.js` | State, game loop, rules wiring |
| `main.ts` / `serve.ts` | make.fun hand-in / local static server |

MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
