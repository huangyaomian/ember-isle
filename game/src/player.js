// Ember Isle — the survivor: movement, the three vital bars, the pack and
// the hands that gather, eat and swing.

import {
  PLAYER_SPEED, PLAYER_RADIUS, SWING_TIME, GATHER_RANGE, HUNGER_DRAIN, THIRST_DRAIN,
  STARVE_DAMAGE, REGEN_RATE, REGEN_MIN_HUNGER, REGEN_MIN_THIRST, NIGHT_COLD_HUNGER,
  TREE_WOOD, ROCK_STONE, BUSH_FIBER, BERRY_BUSH_BERRIES, BERRY_REGROW, EAT_BERRY, EAT_COOKED,
  EAT_RAW, DRINK_WATER, BANDAGE_HEAL, TOOLS,
} from './config.js';
import {
  RES_TREE, RES_ROCK, RES_BUSH, RES_BERRY,
  tileAt, isWalkable, nearestResource, dropPickup, burst,
} from './world.js';
import { sfx } from './audio.js';

/** A fresh survivor at the island's centre, pockets empty. */
export function createPlayer(x, y) {
  return {
    x, y,
    facing: 0, // radians, toward the mouse
    moving: false,
    health: 100,
    hunger: 100,
    thirst: 100,
    inv: { wood: 0, stone: 0, fiber: 0, berries: 0, rawMeat: 0, cookedMeat: 0, torch: 0, bandage: 0 },
    tools: { axe: false, pickaxe: false, spear: false },
    selectedTool: 'fists',
    torchTime: 0,
    swing: 0, // seconds until the next swing lands
    swingAnim: 0,
    hurtFlash: 0,
    cookTimer: 0,
    steps: 0,
  };
}

/** The tool in hand: the best the player owns for the job, or the selected one. */
export function currentTool(player) {
  return TOOLS[player.selectedTool] || TOOLS.fists;
}

/** Pick the best tool the player owns for a resource kind. */
export function bestToolFor(player, kind) {
  if (kind === RES_TREE && player.tools.axe) return 'axe';
  if (kind === RES_ROCK && player.tools.pickaxe) return 'pickaxe';
  if (player.tools.spear) return 'spear';
  if (player.tools.axe) return 'axe';
  if (player.tools.pickaxe) return 'pickaxe';
  return 'fists';
}

/** Cycle the selected tool with keys 1-4. */
export function selectTool(player, key) {
  const order = ['fists', 'axe', 'pickaxe', 'spear'];
  const want = order[Number(key) - 1];
  if (!want) return;
  if (want === 'fists' || player.tools[want]) player.selectedTool = want;
}

/** Hurt the player; returns true when the hit kills. */
export function hurtPlayer(state, amount) {
  const player = state.player;
  player.health -= amount;
  player.hurtFlash = 0.35;
  sfx.hurt(state.audio);
  burst(state.world, player.x, player.y, '#c0392b', 8, 70);
  if (player.health <= 0) {
    player.health = 0;
    return true;
  }
  return false;
}

/** Eat from the pack. Returns a message for the toast line, or null. */
export function eatFood(state, kind) {
  const player = state.player;
  if (kind === 'berries' && player.inv.berries > 0) {
    player.inv.berries -= 1;
    player.hunger = Math.min(100, player.hunger + EAT_BERRY);
    sfx.eat(state.audio);
    return 'Ate berries. Hunger +22.';
  }
  if (kind === 'cookedMeat' && player.inv.cookedMeat > 0) {
    player.inv.cookedMeat -= 1;
    player.hunger = Math.min(100, player.hunger + EAT_COOKED);
    sfx.eat(state.audio);
    return 'Ate cooked meat. Hunger +48.';
  }
  if (kind === 'rawMeat' && player.inv.rawMeat > 0) {
    player.inv.rawMeat -= 1;
    player.hunger = Math.min(100, player.hunger + EAT_RAW);
    player.health = Math.max(1, player.health - 4);
    sfx.eat(state.audio);
    return 'Raw meat... Hunger +10, and your stomach complains.';
  }
  return null;
}

/** Drink from the pond. The player must be standing close to it. */
export function drinkWater(state) {
  const player = state.player;
  if (Math.hypot(player.x - state.world.pond.x, player.y - state.world.pond.y) > 110) {
    return 'No fresh water here. Find the pond.';
  }
  if (player.thirst >= 99) return 'You are not thirsty.';
  player.thirst = Math.min(100, player.thirst + DRINK_WATER);
  sfx.drink(state.audio);
  return 'Drank from the pond. Thirst +45.';
}

/** Use a bandage from the pack. */
export function useBandage(state) {
  const player = state.player;
  if (player.inv.bandage <= 0) return null;
  if (player.health >= 99) return 'Already at full health.';
  player.inv.bandage -= 1;
  player.health = Math.min(100, player.health + BANDAGE_HEAL);
  sfx.pickup(state.audio);
  return 'Bandaged up. Health +30.';
}

/** Light the torch the player carries, for 90 seconds of light. */
export function lightTorch(state) {
  const player = state.player;
  if (player.inv.torch <= 0) return 'No torch to light. Craft one first.';
  if (player.torchTime > 0) return 'Your torch is already burning.';
  player.inv.torch -= 1;
  player.torchTime = 90;
  sfx.fire(state.audio);
  return 'Torch lit. The dark keeps its distance.';
}

/** One swing of the tool in hand: gather, or fight. */
export function swingTool(state, targetX, targetY) {
  const player = state.player;
  const world = state.world;
  if (player.swing > 0) return;
  player.swing = SWING_TIME;
  player.swingAnim = 0.28;
  player.facing = Math.atan2(targetY - player.y, targetX - player.x);
  const toolName = bestToolFor(player, nearestKind(world, player));
  const tool = TOOLS[toolName];
  const reach = tool.range + 30;

  // A wolf in reach takes the hit instead of a tree — the one nearest the
  // click, so the mouse aims the fight.
  const wolf = nearestWolfAt(state, targetX, targetY, player, reach);
  if (wolf) {
    wolf.hp -= tool.damage;
    wolf.flash = 0.2;
    wolf.x += Math.cos(player.facing) * 14;
    wolf.y += Math.sin(player.facing) * 14;
    burst(world, wolf.x, wolf.y, '#c0392b', 8, 80);
    sfx.chop(state.audio);
    if (wolf.hp <= 0) killWolf(state, wolf);
    return;
  }

  // The resource nearest the click, if it is in reach; else the nearest to
  // the player. The mouse aims the gather, not the feet.
  const res = nearestResourceAt(world, targetX, targetY, player, GATHER_RANGE);
  if (!res) {
    // Swung at air.
    return;
  }
  const dx = res.x - player.x;
  const dy = res.y - player.y;
  if (Math.hypot(dx, dy) > GATHER_RANGE) return;
  player.facing = Math.atan2(dy, dx);
  gatherHit(state, res, tool);
}

function nearestKind(world, player) {
  const res = nearestResource(world, player.x, player.y, GATHER_RANGE, [RES_TREE, RES_ROCK, RES_BUSH, RES_BERRY]);
  return res ? res.kind : null;
}

function nearestWolf(state, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const w of state.enemies) {
    if (w.hp <= 0) continue;
    const d = Math.hypot(w.x - x, w.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best;
}

/** The wolf nearest the click that the player can still reach. */
function nearestWolfAt(state, tx, ty, player, reach) {
  let best = null;
  let bestDist = 60;
  for (const w of state.enemies) {
    if (w.hp <= 0) continue;
    if (Math.hypot(w.x - player.x, w.y - player.y) > reach) continue;
    const d = Math.hypot(w.x - tx, w.y - ty);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best || nearestWolf(state, player.x, player.y, reach);
}

/** The resource nearest the click that the player can still reach. */
function nearestResourceAt(world, tx, ty, player, range) {
  let best = null;
  let bestDist = 60;
  for (const r of world.resources) {
    if (!r.alive) continue;
    if (Math.hypot(r.x - player.x, r.y - player.y) > range) continue;
    const d = Math.hypot(r.x - tx, r.y - ty);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  if (best) return best;
  return nearestResource(world, player.x, player.y, range, [RES_TREE, RES_ROCK, RES_BUSH, RES_BERRY]);
}

function gatherHit(state, res, tool) {
  const player = state.player;
  const world = state.world;
  if (res.kind === RES_TREE) {
    res.hp -= tool.chop;
    sfx.chop(state.audio);
    burst(world, res.x, res.y - 20, '#7fb069', 6, 60);
    if (res.hp <= 0) {
      res.alive = false;
      const gained = TREE_WOOD + (player.tools.axe ? 1 : 0);
      player.inv.wood += gained;
      state.toast = `Chopped a tree. +${gained} wood.`;
      burst(world, res.x, res.y, '#8b5a2b', 14, 90);
      sfx.pickup(state.audio);
    }
    return;
  }
  if (res.kind === RES_ROCK) {
    res.hp -= tool.mine;
    sfx.mine(state.audio);
    burst(world, res.x, res.y - 10, '#95a5a6', 6, 60);
    if (res.hp <= 0) {
      res.alive = false;
      const gained = ROCK_STONE + (player.tools.pickaxe ? 1 : 0);
      player.inv.stone += gained;
      state.toast = `Mined a rock. +${gained} stone.`;
      burst(world, res.x, res.y, '#7f8c8d', 12, 90);
      sfx.pickup(state.audio);
    }
    return;
  }
  if (res.kind === RES_BUSH) {
    res.alive = false;
    player.inv.fiber += BUSH_FIBER;
    state.toast = `Gathered fiber. +${BUSH_FIBER} fiber.`;
    burst(world, res.x, res.y, '#a3e635', 8, 60);
    sfx.pickup(state.audio);
    return;
  }
  if (res.kind === RES_BERRY) {
    res.alive = false;
    res.regrow = BERRY_REGROW;
    player.inv.berries += BERRY_BUSH_BERRIES;
    state.toast = `Picked berries. +${BERRY_BUSH_BERRIES} berries.`;
    burst(world, res.x, res.y, '#e11d48', 8, 60);
    sfx.pickup(state.audio);
  }
}

function killWolf(state, wolf) {
  wolf.hp = 0;
  sfx.wolfDie(state.audio);
  burst(state.world, wolf.x, wolf.y, '#c0392b', 16, 100);
  dropPickup(state.world, 'rawMeat', wolf.x, wolf.y, 1);
  state.toast = 'Wolf down. It dropped raw meat.';
  state.kills += 1;
}

/** Move the player, draining hunger and thirst, healing when well fed. */
export function stepPlayer(state, dt, move, isNight, nearFire) {
  const player = state.player;
  const world = state.world;
  if (player.swing > 0) player.swing -= dt;
  if (player.swingAnim > 0) player.swingAnim -= dt;
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
  if (player.torchTime > 0) player.torchTime -= dt;

  // Movement, blocked by water, the pond and walls.
  const speed = PLAYER_SPEED * (move.x !== 0 || move.y !== 0 ? 1 : 0);
  if (speed > 0) {
    player.moving = true;
    player.steps += dt * 6;
    const nx = player.x + move.x * speed * dt;
    const ny = player.y + move.y * speed * dt;
    if (canStand(state, nx, player.y)) player.x = nx;
    if (canStand(state, player.x, ny)) player.y = ny;
  } else {
    player.moving = false;
  }

  // Vitals.
  const cold = isNight && !nearFire;
  player.hunger -= HUNGER_DRAIN * (cold ? NIGHT_COLD_HUNGER : 1) * dt;
  player.thirst -= THIRST_DRAIN * dt;
  if (player.hunger < 0) player.hunger = 0;
  if (player.thirst < 0) player.thirst = 0;
  if (player.hunger <= 0 || player.thirst <= 0) {
    player.health -= STARVE_DAMAGE * dt;
  } else if (player.hunger > REGEN_MIN_HUNGER && player.thirst > REGEN_MIN_THIRST && player.health < 100) {
    player.health = Math.min(100, player.health + REGEN_RATE * dt);
  }

  // Cooking: raw meat turns to cooked meat beside a lit campfire.
  if (player.inv.rawMeat > 0 && nearFire) {
    player.cookTimer += dt;
    if (player.cookTimer >= 3) {
      player.cookTimer = 0;
      player.inv.rawMeat -= 1;
      player.inv.cookedMeat += 1;
      state.toast = 'Cooked meat over the fire. +1 cooked meat.';
      sfx.pickup(state.audio);
    }
  } else {
    player.cookTimer = 0;
  }

  // Pick up anything on the ground underfoot.
  for (let i = world.pickups.length - 1; i >= 0; i -= 1) {
    const p = world.pickups[i];
    if (Math.hypot(p.x - player.x, p.y - player.y) < 30) {
      player.inv[p.kind] = (player.inv[p.kind] || 0) + p.amount;
      state.toast = `Picked up ${p.amount} ${p.kind === 'rawMeat' ? 'raw meat' : p.kind}.`;
      sfx.pickup(state.audio);
      world.pickups.splice(i, 1);
    }
  }
}

function canStand(state, x, y) {
  if (!isWalkable(state.world, x, y)) return false;
  // Walls block; everything else lets the player pass.
  for (const s of state.world.structures) {
    if (s.kind === 'wall' && Math.hypot(s.x - x, s.y - y) < 26) return false;
  }
  // Trees and rocks are solid trunks.
  for (const r of state.world.resources) {
    if (!r.alive) continue;
    if ((r.kind === RES_TREE || r.kind === RES_ROCK) && Math.hypot(r.x - x, r.y - y) < 20) return false;
  }
  return true;
}

/** True when the player stands beside fresh water. */
export function nearPond(state) {
  return Math.hypot(state.player.x - state.world.pond.x, state.player.y - state.world.pond.y) < 110;
}

/** True when the player stands inside a campfire's warm ring. */
export function nearLitFire(state) {
  for (const s of state.world.structures) {
    if ((s.kind === 'campfire' || s.kind === 'pyre') && s.lit) {
      if (Math.hypot(s.x - state.player.x, s.y - state.player.y) < 130) return true;
    }
  }
  return false;
}

/** The tile under the player's feet, for the "you are here" hints. */
export function playerTile(state) {
  return tileAt(state.world, state.player.x, state.player.y);
}
