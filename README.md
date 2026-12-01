# ember-isle

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/huangyaomian/ember-isle/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/huangyaomian/ember-isle/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Ember Isle — a complete original top-down 2D survival game for the make.fun bounty
[`best-survival-game-20261130-2200`](https://make.fun/bounty/best-survival-game-20261130-2200) (100 USDC).

Gather wood, stone, fiber and berries by day, craft an axe, pickaxe, spear, torch and
bandages, build a campfire, walls and spike traps — and survive the wolves at night.
Win by building the Signal Pyre on the sand, lighting it with a torch, and living
through the final night until dawn. Health, hunger and thirst, a day/night cycle with
rain weather, synthesized WebAudio sound and music. No libraries, no network, plain
canvas.

## Play it

```sh
node serve.ts   # serves game/ at http://localhost:8080 — open it in desktop Chrome
```

Or open `game/index.html` directly. Controls: WASD/arrows move, mouse click gathers
and fights, E drink/light, C craft, B build, 1–4 tools, click food in your pack to
eat, P pause, M mute.

## Build the entry output

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22.18 or later, standard library only, nothing to install. The program copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`.
