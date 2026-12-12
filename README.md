# Emberchart — Chart the Sunken Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/akbar9696/emberchart-sunken-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/akbar9696/emberchart-sunken-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the make.fun bounty **best-maze-game-20261212-1200**:
https://make.fun/bounty/best-maze-game-20261212-1200

You are the cartographer of a drowned maze. Your lantern charts every room
it touches, so the minimap fills in as you walk — and only where you have
been. Grab cyan keys to open violet doors, dodge the patrolling sentries
(a touch costs +5 seconds and sends you back to the entrance), collect
coins if the detour is worth it, and reach the golden gate fast. Every run
is timed and step-counted against par, and rated up to three stars.

**Tools that change the route:** a Compass that lights the true path for
4 seconds, a Stone Hammer that breaks one wall into a shortcut, and a
Lantern Flare that blazes nearby halls into your map.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

No build step, no network requests, no external assets — every sound is
synthesised with WebAudio.

- **WASD / arrow keys** — walk (hold to keep going)
- **Click** a charted room — walk there
- **C** compass · **H** hammer · **F** flare · **R** restart

Eight levels grow for a reason: bigger halls, then locked doors, then
sentries, then twin locks under heavier patrols.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: board, HUD, legend |
| `game/style.css` | Chart-room theme and layout |
| `game/main.js` | Run orchestration: movement, tools, sentries, scoring |
| `game/maze-generator.js` | Seeded maze carving and feature placement |
| `game/pathfinding.js` | Grid walking and breadth-first routes |
| `game/renderer.js` | Lantern-lit board, fog, filling minimap |
| `game/input.js` | Keyboard and mouse |
| `game/audio.js` | WebAudio-synthesised sound |
| `game/levels.js` | The eight expeditions, par times, star ratings |
| `main.ts` | Hand-in: copies game + screenshots, writes the dossier |

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed.
