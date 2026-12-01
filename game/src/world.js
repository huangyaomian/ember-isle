// Ember Isle — the island itself: terrain, resources, structures and the
// things the player drops and picks up. Generation is seeded, so one seed
// always grows the same island.

import { TILE, WORLD_TILES, WORLD_SIZE, TREE_HITS, ROCK_HITS, BERRY_REGROW } from './config.js';
import { mulberry32, randInt, randChance } from './random.js';

// Tile kinds. Water surrounds the island; the pond is fresh water you drink.
export const TILE_WATER = 0;
export const TILE_SAND = 1;
export const TILE_GRASS = 2;
export const TILE_POND = 3;

// Resource kinds.
export const RES_TREE = 'tree';
export const RES_ROCK = 'rock';
export const RES_BUSH = 'bush';
export const RES_BERRY = 'berry';

// Structure kinds.
export const STRUCT_CAMPFIRE = 'campfire';
export const STRUCT_WALL = 'wall';
export const STRUCT_SPIKES = 'spikes';
export const STRUCT_PYRE = 'pyre';

/** Grow a fresh island from a seed. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(WORLD_TILES * WORLD_TILES);
  const centre = WORLD_TILES / 2;
  // A wobbly shoreline: the island's radius varies with direction.
  const shore = [];
  for (let a = 0; a < 16; a += 1) shore.push(24 + rng() * 5);
  for (let ty = 0; ty < WORLD_TILES; ty += 1) {
    for (let tx = 0; tx < WORLD_TILES; tx += 1) {
      const dx = tx - centre;
      const dy = ty - centre;
      const dist = Math.hypot(dx, dy);
      const angle = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
      const edge = shore[Math.floor(angle * 16) % 16];
      let tile = TILE_WATER;
      if (dist < edge - 4) tile = TILE_GRASS;
      else if (dist < edge) tile = TILE_SAND;
      tiles[ty * WORLD_TILES + tx] = tile;
    }
  }
  // One pond, inland, for drinking.
  const pondX = centre + randInt(rng, -8, 8);
  const pondY = centre + randInt(rng, -8, 8);
  for (let ty = pondY - 3; ty <= pondY + 3; ty += 1) {
    for (let tx = pondX - 3; tx <= pondX + 3; tx += 1) {
      if (Math.hypot(tx - pondX, ty - pondY) <= 2.6) {
        tiles[ty * WORLD_TILES + tx] = TILE_POND;
      }
    }
  }

  const world = {
    seed,
    tiles,
    resources: [],
    structures: [],
    pickups: [],
    particles: [],
    weather: 'clear',
    weatherTimer: 40 + rng() * 40,
    pond: { x: (pondX + 0.5) * TILE, y: (pondY + 0.5) * TILE },
  };

  const scatter = (kind, count, onGrassOnly) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const tx = randInt(rng, 4, WORLD_TILES - 5);
      const ty = randInt(rng, 4, WORLD_TILES - 5);
      const tile = tiles[ty * WORLD_TILES + tx];
      if (tile !== TILE_GRASS && !(kind === RES_ROCK && tile === TILE_SAND)) continue;
      if (onGrassOnly && tile !== TILE_GRASS) continue;
      const x = (tx + 0.25 + rng() * 0.5) * TILE;
      const y = (ty + 0.25 + rng() * 0.5) * TILE;
      if (Math.hypot(x - world.pond.x, y - world.pond.y) < 3 * TILE) continue;
      let clear = true;
      for (const r of world.resources) {
        if (Math.hypot(r.x - x, r.y - y) < TILE * 1.2) { clear = false; break; }
      }
      if (!clear) continue;
      const hp = kind === RES_TREE ? TREE_HITS : kind === RES_ROCK ? ROCK_HITS : 1;
      world.resources.push({ kind, x, y, hp, maxHp: hp, alive: true, regrow: 0, sway: rng() * Math.PI * 2 });
      placed += 1;
    }
  };
  scatter(RES_TREE, 46, true);
  scatter(RES_ROCK, 26, false);
  scatter(RES_BUSH, 22, true);
  scatter(RES_BERRY, 16, true);
  return world;
}

/** Tile kind at a world position, in pixels. */
export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_TILES || ty >= WORLD_TILES) return TILE_WATER;
  return world.tiles[ty * WORLD_TILES + tx];
}

/** True when the player can stand at (x, y): land, not water or pond. */
export function isWalkable(world, x, y) {
  const t = tileAt(world, x, y);
  return t === TILE_GRASS || t === TILE_SAND;
}

/** The centre of the island, where the player wakes up. */
export function spawnPoint(world) {
  return { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2 + 3 * TILE };
}

/** Find the nearest living resource of the wanted kinds within range. */
export function nearestResource(world, x, y, range, kinds) {
  let best = null;
  let bestDist = range;
  for (const r of world.resources) {
    if (!r.alive || !kinds.includes(r.kind)) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

/** Drop an item pickup on the ground. */
export function dropPickup(world, kind, x, y, amount) {
  world.pickups.push({ kind, x, y, amount, bob: Math.random() * Math.PI * 2 });
}

/** Little visual burst: leaves, chips, blood, sparks. */
export function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = (speed || 60) * (0.4 + Math.random() * 0.8);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 30,
      life: 0.5 + Math.random() * 0.4,
      maxLife: 0.9,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

/** Advance particles, regrowing berry bushes, and the weather. */
export function stepWorld(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 140 * dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (const r of world.resources) {
    if (r.kind === RES_BERRY && !r.alive) {
      r.regrow -= dt;
      if (r.regrow <= 0) {
        r.alive = true;
        r.hp = 1;
      }
    }
  }
  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0) {
    world.weatherTimer = 35 + Math.random() * 45;
    world.weather = world.weather === 'clear' && Math.random() < 0.35 ? 'rain' : 'clear';
  }
}

/** A campfire's light, a torch's light and the pyre's light, as circles. */
export function lightSources(world, player) {
  const lights = [];
  for (const s of world.structures) {
    if (s.kind === STRUCT_CAMPFIRE && s.lit) lights.push({ x: s.x, y: s.y, r: 230 });
    if (s.kind === STRUCT_PYRE && s.lit) lights.push({ x: s.x, y: s.y, r: 300 });
  }
  if (player.torchTime > 0) lights.push({ x: player.x, y: player.y, r: 165 });
  return lights;
}
