// Ember Isle — crafting and building: turning what the island gives into
// tools, fire and a way home.

import { RECIPES, TILE } from './config.js';
import { STRUCT_CAMPFIRE, STRUCT_WALL, STRUCT_SPIKES, STRUCT_PYRE, tileAt, TILE_SAND } from './world.js';
import { sfx } from './audio.js';

/** Can the player afford this recipe right now? */
export function canAfford(player, recipeId) {
  const recipe = RECIPES[recipeId];
  if (!recipe) return false;
  for (const [item, cost] of Object.entries(recipe.cost)) {
    if ((player.inv[item] || 0) < cost) return false;
  }
  return true;
}

/** Pay a recipe's cost out of the pack. */
function pay(player, recipeId) {
  const recipe = RECIPES[recipeId];
  for (const [item, cost] of Object.entries(recipe.cost)) {
    player.inv[item] -= cost;
  }
}

/**
 * Craft a hand item (tool, torch, bandage). Returns a message for the toast
 * line, or null when it cannot be made.
 */
export function craftItem(state, recipeId) {
  const player = state.player;
  const recipe = RECIPES[recipeId];
  if (!recipe || recipe.needs === 'build') return null;
  if (recipeId === 'axe' && player.tools.axe) return 'You already have a stone axe.';
  if (recipeId === 'pickaxe' && player.tools.pickaxe) return 'You already have a stone pickaxe.';
  if (recipeId === 'spear' && player.tools.spear) return 'You already have a wooden spear.';
  if (!canAfford(player, recipeId)) return `Not enough materials for a ${recipe.name}.`;
  pay(player, recipeId);
  if (recipeId === 'axe') player.tools.axe = true;
  if (recipeId === 'pickaxe') player.tools.pickaxe = true;
  if (recipeId === 'spear') player.tools.spear = true;
  if (recipeId === 'torch') player.inv.torch += 1;
  if (recipeId === 'bandage') player.inv.bandage += 1;
  if (recipeId === 'spear' || recipeId === 'axe' || recipeId === 'pickaxe') {
    player.selectedTool = recipeId;
  }
  sfx.craft(state.audio);
  return `Crafted a ${recipe.name}.`;
}

/** Where a structure may stand: on land, clear of other structures. */
export function buildSpotOk(state, kind, x, y) {
  const tile = tileAt(state.world, x, y);
  if (tile !== 1 && tile !== 2) return 'Build on dry land.';
  if (kind === STRUCT_PYRE && tile !== TILE_SAND) return 'The signal pyre must stand on the sand, by the shore.';
  for (const s of state.world.structures) {
    if (Math.hypot(s.x - x, s.y - y) < TILE * 1.6) return 'Too close to another structure.';
  }
  const player = state.player;
  if (Math.hypot(player.x - x, player.y - y) < TILE) return 'Too close to you. Step back a little.';
  return null;
}

/**
 * Place a structure at (x, y). The pyre starts unlit; the campfire starts
 * lit. Returns a message for the toast line, or null when it cannot be built.
 */
export function buildStructure(state, recipeId, x, y) {
  const player = state.player;
  const recipe = RECIPES[recipeId];
  if (!recipe || recipe.needs !== 'build') return null;
  if (!canAfford(player, recipeId)) return `Not enough materials for a ${recipe.name}.`;
  const problem = buildSpotOk(state, recipeId, x, y);
  if (problem) return problem;
  pay(player, recipeId);
  const kind = recipeId;
  const hp = kind === STRUCT_WALL ? 40 : kind === STRUCT_SPIKES ? 3 : 999;
  state.world.structures.push({
    kind,
    x: Math.round(x / 8) * 8,
    y: Math.round(y / 8) * 8,
    hp,
    lit: kind === STRUCT_CAMPFIRE,
  });
  sfx.build(state.audio);
  if (kind === STRUCT_CAMPFIRE) return 'Campfire built and lit. Warmth, light, and wolves keep away.';
  if (kind === STRUCT_PYRE) return 'Signal pyre built. Light it with E when you are ready — then survive the night.';
  if (kind === STRUCT_WALL) return 'Wooden wall raised.';
  if (kind === STRUCT_SPIKES) return 'Spike trap set. Watch wolves step on it.';
  return `Built a ${recipe.name}.`;
}

/** Light the signal pyre. Lighting it starts the final night. */
export function lightPyre(state) {
  const player = state.player;
  const pyre = state.world.structures.find((s) => s.kind === STRUCT_PYRE);
  if (!pyre) return 'No signal pyre built yet.';
  if (pyre.lit) return 'The pyre is already burning.';
  if (Math.hypot(pyre.x - player.x, pyre.y - player.y) > 90) {
    return 'Stand beside the pyre to light it.';
  }
  if (player.torchTime <= 0 && !nearLitCampfire(state)) {
    return 'You need a flame: light a torch first, or stand by a campfire.';
  }
  pyre.lit = true;
  state.finalNight = true;
  state.timeOfDay = 75; // the final night begins now
  sfx.fire(state.audio);
  sfx.win(state.audio);
  return 'The pyre roars to life! Smoke rises over the island — survive until dawn!';
}

function nearLitCampfire(state) {
  for (const s of state.world.structures) {
    if (s.kind === STRUCT_CAMPFIRE && s.lit) {
      if (Math.hypot(s.x - state.player.x, s.y - state.player.y) < 130) return true;
    }
  }
  return false;
}

/** The goal line the HUD shows, from what the player has done so far. */
export function goalText(state) {
  const hasPyre = state.world.structures.some((s) => s.kind === STRUCT_PYRE);
  const litPyre = state.world.structures.some((s) => s.kind === STRUCT_PYRE && s.lit);
  if (state.finalNight && litPyre) return 'Survive until dawn — the ship is coming!';
  if (litPyre) return 'The pyre burns! Survive the night!';
  if (hasPyre) return 'Light the signal pyre (E beside it, with a torch or fire).';
  const p = state.player.inv;
  return `Build the Signal Pyre: wood ${p.wood}/15 · stone ${p.stone}/8 · fiber ${p.fiber}/6`;
}
