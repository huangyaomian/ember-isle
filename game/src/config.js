// Ember Isle — tuning, recipes and world constants. One place for every number
// the rest of the game plays by, so a balance change never means hunting
// through the simulation code.

// World: a square island of tiles, drawn at 32 pixels a tile.
export const TILE = 32;
export const WORLD_TILES = 64;
export const WORLD_SIZE = WORLD_TILES * TILE;

// A full day is 120 seconds: 75 of daylight, 45 of night.
export const DAY_LENGTH = 120;
export const NIGHT_START = 75;

// The player walks at 170 px/s and swings a tool every 0.45 s.
export const PLAYER_SPEED = 170;
export const PLAYER_RADIUS = 14;
export const SWING_TIME = 0.45;
export const GATHER_RANGE = 92;
export const ATTACK_RANGE = 58;

// Hunger and thirst drain per second; at zero, health drains instead.
export const HUNGER_DRAIN = 0.32;
export const THIRST_DRAIN = 0.45;
export const STARVE_DAMAGE = 2.5;
// Well fed and watered, the player slowly recovers.
export const REGEN_RATE = 2.0;
export const REGEN_MIN_HUNGER = 50;
export const REGEN_MIN_THIRST = 50;
// Out in the dark with no fire nearby, hunger drains twice as fast.
export const NIGHT_COLD_HUNGER = 2.0;

// Gathering: hits to fell, and what each hit yields.
export const TREE_HITS = 3;
export const TREE_WOOD = 2;
export const ROCK_HITS = 4;
export const ROCK_STONE = 2;
export const BUSH_FIBER = 2;
export const BERRY_BUSH_BERRIES = 3;
export const BERRY_REGROW = 60;

// Wolves: how many hunt, how fast, how hard they bite.
export const WOLF_HP = 30;
export const WOLF_SPEED = 118;
export const WOLF_DAMAGE = 8;
export const WOLF_BITE_COOLDOWN = 1.0;
export const WOLF_MEAT_DROP = 1;
// Wolves will not step within this distance of a lit campfire.
export const FIRE_SCARE_RADIUS = 150;
// A wolf pack at night: 1 + the day number, capped.
export const WOLVES_PER_NIGHT = (day) => Math.min(1 + day, 5);

// Tools: what each one changes. Fists are the fallback.
export const TOOLS = {
  fists: { name: 'Fists', damage: 8, range: 52, chop: 1, mine: 1 },
  axe: { name: 'Stone Axe', damage: 12, range: 58, chop: 2, mine: 1 },
  pickaxe: { name: 'Stone Pickaxe', damage: 12, range: 58, chop: 1, mine: 2 },
  spear: { name: 'Wooden Spear', damage: 26, range: 84, chop: 1, mine: 1 },
};

// Crafting recipes. cost: inventory items spent. needs: where it can be made.
export const RECIPES = {
  axe: { name: 'Stone Axe', cost: { wood: 2, stone: 2 }, needs: null, desc: 'Chops trees twice as fast. +1 wood per tree.' },
  pickaxe: { name: 'Stone Pickaxe', cost: { wood: 2, stone: 2 }, needs: null, desc: 'Mines rock twice as fast. +1 stone per rock.' },
  spear: { name: 'Wooden Spear', cost: { wood: 3, fiber: 1 }, needs: null, desc: 'Long reach, heavy damage. Your best friend at night.' },
  torch: { name: 'Torch', cost: { wood: 1, fiber: 1 }, needs: null, desc: 'Light that follows you for 90 seconds. Wolves hate the dark less than you do.' },
  bandage: { name: 'Bandage', cost: { fiber: 2 }, needs: null, desc: 'Woven fiber. Restores 30 health when used.' },
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, needs: 'build', desc: 'Warmth, light and a place to cook. Wolves keep their distance.' },
  wall: { name: 'Wooden Wall', cost: { wood: 3 }, needs: 'build', desc: 'A stout wall. Wolves must chew through it to reach you.' },
  spikes: { name: 'Spike Trap', cost: { wood: 3, stone: 1 }, needs: 'build', desc: 'Hidden spikes. A wolf that steps on one regrets it.' },
  pyre: { name: 'Signal Pyre', cost: { wood: 15, stone: 8, fiber: 6 }, needs: 'build', desc: 'Your way home. Light it on the sand and survive the night until dawn.' },
};

// What food and drink restore.
export const EAT_BERRY = 22;
export const EAT_COOKED = 48;
export const EAT_RAW = 10;
export const DRINK_WATER = 45;
export const BANDAGE_HEAL = 30;

// Light radii, in pixels.
export const LIGHT_CAMPFIRE = 230;
export const LIGHT_TORCH = 165;
export const LIGHT_PYRE = 300;

// The signal pyre must stand on sand, near the shore.
export const PYRE_NEEDS_SAND = true;

// Screen sizes the game lays itself out for.
export const VIEW_MIN_WIDTH = 960;
export const VIEW_MIN_HEIGHT = 600;
