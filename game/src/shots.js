// Ember Isle — the screenshot scenes behind ?shot=cover|craft|night|start.
// Each one sets up a real game state with the game's own objects (a seeded
// island, a lit campfire, wolves on the hunt) and renders one frame of it,
// so the picture is what a short game really looks like and the same seed
// always gives the same frame.

import { RES_TREE } from './world.js';
import { spawnWolf } from './enemies.js';

/** The fixed clock every screenshot renders at, for identical pixels. */
const SHOT_NOW = 1200;

/** Put the player beside the nearest tree to where they woke up. */
function standByTree(state) {
  let best = null;
  let bestDist = Infinity;
  for (const r of state.world.resources) {
    if (!r.alive || r.kind !== RES_TREE) continue;
    const d = Math.hypot(r.x - state.player.x, r.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  if (best) {
    state.player.x = best.x - 52;
    state.player.y = best.y + 30;
    state.player.facing = Math.atan2(best.y - state.player.y, best.x - state.player.x);
  }
}

/** A campfire and a wall, as a player would have built them by day two. */
function homestead(state, withWall) {
  const p = state.player;
  state.world.structures.push({ kind: 'campfire', x: p.x + 120, y: p.y - 60, hp: 999, lit: true });
  if (withWall) {
    state.world.structures.push({ kind: 'wall', x: p.x + 60, y: p.y - 130, hp: 40, lit: false });
    state.world.structures.push({ kind: 'wall', x: p.x + 130, y: p.y - 130, hp: 40, lit: false });
  }
}

/**
 * Set `state` to the named scene and return the clock to render it at.
 * cover: a bright day, gathering by the campfire. craft: the crafting panel
 * open at dusk. night: torch lit, wolves closing in, the pyre waiting.
 * start (or anything else): the title screen over the island.
 */
export function stageShot(name, state) {
  const player = state.player;
  state.screen = 'play';
  if (name === 'cover') {
    state.timeOfDay = 32;
    state.isNight = false;
    state.day = 2;
    standByTree(state);
    homestead(state, true);
    player.inv = { wood: 8, stone: 5, fiber: 4, berries: 6, rawMeat: 1, cookedMeat: 1, torch: 1, bandage: 1 };
    player.tools.axe = true;
    player.selectedTool = 'axe';
    player.swingAnim = 0.14;
    state.toast = 'Chopped a tree. +3 wood.';
    state.toastTimer = 5;
    state.kills = 1;
    return SHOT_NOW;
  }
  if (name === 'craft') {
    state.timeOfDay = 62;
    state.isNight = false;
    state.day = 1;
    standByTree(state);
    homestead(state, false);
    state.craftOpen = true;
    player.inv = { wood: 6, stone: 6, fiber: 4, berries: 3, rawMeat: 0, cookedMeat: 2, torch: 1, bandage: 0 };
    state.toast = '';
    state.toastTimer = 0;
    return SHOT_NOW;
  }
  if (name === 'night') {
    state.timeOfDay = 96;
    state.isNight = true;
    state.day = 2;
    standByTree(state);
    homestead(state, true);
    state.world.structures.push({ kind: 'pyre', x: player.x + 190, y: player.y + 90, hp: 999, lit: false });
    player.inv = { wood: 15, stone: 8, fiber: 6, berries: 2, rawMeat: 1, cookedMeat: 0, torch: 1, bandage: 1 };
    player.tools.axe = true;
    player.tools.spear = true;
    player.selectedTool = 'spear';
    player.torchTime = 60;
    player.health = 78;
    player.hunger = 55;
    player.thirst = 62;
    const w1 = spawnWolf(state, player.x - 110, player.y - 50);
    const w2 = spawnWolf(state, player.x - 105, player.y + 85);
    w1.hp = 22;
    w2.hp = 30;
    state.toast = 'Night falls. 2 wolves come out of the trees.';
    state.toastTimer = 5;
    return SHOT_NOW;
  }
  // start, and anything else: the title screen.
  state.screen = 'title';
  state.timeOfDay = 10;
  state.isNight = false;
  return SHOT_NOW;
}
