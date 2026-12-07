# First Snow

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600?ref=5548afh3)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Dilslino/first-snow/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600?ref=5548afh3)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Dilslino/first-snow/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600?ref=5548afh3)

A 5-a-side snow soccer game at dawn in the mountains: the **Alpine Wolves**
(ice blue) against the **Highland Rams** (maroon) at **Snowline Bowl**, snow
falling over a white pitch with dark blue markings and a blaze-orange ball
that reads at speed. Pure Canvas 2D, zero dependencies, everything — art,
names and sounds — original and written for this game. No network requests:
it plays fully offline in desktop Chrome.

## The match

Two 60-second halves, a half-time break, and a full-time whistle. You control
the Wolves player nearest the ball; the game auto-switches as play moves.

- **WASD / arrows** — move
- **SPACE tap** — pass to the open teammate · **SPACE hold, release** — charged shot
- **SHIFT** — sprint (drains stamina; tired legs run slower)
- **CLICK** — pass toward the cursor
- **P** — pause · **R** — restart · **ENTER** — kick off

Teammates open space, opponents press and mark, and the goalkeepers hold
their line and dive at hard shots. The ball rolls with friction, bounces off
the posts, rises on a hard shot (watch its shadow), and the crowd erupts —
with confetti over the snow and a GOAL! banner — when it crosses the line.
Throw-ins and goal kicks restart play; after a goal the match kicks off
again. Footprints mark where players have run; snow keeps falling.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Screenshots

The four shots in `screenshots/` are real renders of this game's own code,
taken in a desktop browser at 1280×720:

| file | scene |
| --- | --- |
| `1-kickoff.jpg` | `?shot=start&seed=1` — kickoff formation |
| `2-play.jpg` | `?shot=play&seed=1` — open play, Wolves building an attack |
| `3-goal.jpg` | `?shot=goal&seed=1` — Ash scores, crowd erupts |
| `4-fulltime.jpg` | `?shot=end&seed=1` — the full-time whistle |

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.
- `game/index.html` — the page; `game/src/` holds one job per file:
  `config.js` (tuning, teams, pitch), `audio.js` (synthesized WebAudio
  sounds), `input.js` (keyboard + mouse), `physics.js` (ball, goals,
  restarts), `ai.js` (teammates, pressing, goalkeepers), `players.js`
  (match state, formations, stamina), `render.js` (pitch, crowd, snow,
  HUD, banners), `shots.js` (deterministic screenshot scenes), `main.js`
  (game loop and match phases).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Competition

Built for [Make the best soccer game](https://make.fun/c/best-soccer-game-20261207-1600?ref=5548afh3)
on make.fun — $100 shared by the 50 best entries, judged pairwise by an AI
judge on screenshots and source outline.
