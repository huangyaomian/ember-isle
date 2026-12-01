// Ember Isle — the wolves. They own the night: they spawn at the treeline
// after dark, hunt the survivor, and keep clear of open flame.

import {
  WOLF_HP, WOLF_SPEED, WOLF_DAMAGE, WOLF_BITE_COOLDOWN, FIRE_SCARE_RADIUS,
  WOLVES_PER_NIGHT,
} from './config.js';
import { STRUCT_CAMPFIRE, STRUCT_PYRE, STRUCT_WALL, STRUCT_SPIKES, burst } from './world.js';
import { hurtPlayer } from './player.js';
import { sfx } from './audio.js';

/** A wolf at the island's edge, hungry. */
export function spawnWolf(state, x, y) {
  const wolf = {
    x, y,
    hp: WOLF_HP,
    maxHp: WOLF_HP,
    speed: WOLF_SPEED * (0.9 + Math.random() * 0.25),
    bite: 0,
    flash: 0,
    state: 'hunt', // hunt | flee | chew
    targetWall: null,
    growled: false,
  };
  state.enemies.push(wolf);
  return wolf;
}

/** Release the night's pack at the treeline, all around the island. */
export function spawnNightPack(state) {
  const count = WOLVES_PER_NIGHT(state.day);
  const cx = state.worldSize / 2;
  const cy = state.worldSize / 2;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const radius = 560 + Math.random() * 160;
    spawnWolf(state, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
  }
  sfx.growl(state.audio);
  state.toast = `Night falls. ${count} ${count === 1 ? 'wolf' : 'wolves'} come out of the trees.`;
}

/** The closest lit fire to a point, or null. */
function nearestLitFire(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const s of state.world.structures) {
    if ((s.kind === STRUCT_CAMPFIRE || s.kind === STRUCT_PYRE) && s.lit) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
  }
  return best ? { fire: best, dist: bestDist } : null;
}

/** Step every wolf: chase, bite, chew walls, or flee the fire. */
export function stepEnemies(state, dt) {
  const player = state.player;
  for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
    const wolf = state.enemies[i];
    if (wolf.hp <= 0) {
      state.enemies.splice(i, 1);
      continue;
    }
    if (wolf.flash > 0) wolf.flash -= dt;
    if (wolf.bite > 0) wolf.bite -= dt;

    const distToPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    const fire = nearestLitFire(state, wolf.x, wolf.y);

    // Open flame scares wolves off, unless the player is right there.
    if (fire && fire.dist < FIRE_SCARE_RADIUS && distToPlayer > 120) {
      wolf.state = 'flee';
    } else if (distToPlayer < 200) {
      wolf.state = 'hunt';
    }

    if (wolf.state === 'flee') {
      const away = Math.atan2(wolf.y - fire.fire.y, wolf.x - fire.fire.x);
      wolf.x += Math.cos(away) * wolf.speed * dt;
      wolf.y += Math.sin(away) * wolf.speed * dt;
      continue;
    }

    // A wall between wolf and player gets chewed.
    const wall = blockingWall(state, wolf, player);
    if (wall) {
      wolf.state = 'chew';
      wolf.targetWall = wall;
      wall.hp -= 12 * dt;
      if (Math.random() < dt * 4) burst(state.world, wall.x, wall.y, '#8b5a2b', 3, 50);
      if (wall.hp <= 0) {
        state.world.structures.splice(state.world.structures.indexOf(wall), 1);
        burst(state.world, wall.x, wall.y, '#8b5a2b', 14, 90);
        state.toast = 'A wolf tore through your wall!';
        wolf.state = 'hunt';
      }
      continue;
    }

    // Spike traps bite back.
    for (const s of state.world.structures) {
      if (s.kind === STRUCT_SPIKES && Math.hypot(s.x - wolf.x, s.y - wolf.y) < 24) {
        wolf.hp -= 22;
        wolf.flash = 0.25;
        burst(state.world, wolf.x, wolf.y, '#c0392b', 10, 80);
        s.hp -= 1;
        if (s.hp <= 0) state.world.structures.splice(state.world.structures.indexOf(s), 1);
        if (wolf.hp <= 0) break;
      }
    }
    if (wolf.hp <= 0) continue;

    // Chase the player and bite when close.
    const angle = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    if (distToPlayer > 26) {
      wolf.x += Math.cos(angle) * wolf.speed * dt;
      wolf.y += Math.sin(angle) * wolf.speed * dt;
    }
    if (distToPlayer < 34 && wolf.bite <= 0) {
      wolf.bite = WOLF_BITE_COOLDOWN;
      if (!wolf.growled) {
        wolf.growled = true;
        sfx.growl(state.audio);
      }
      const died = hurtPlayer(state, WOLF_DAMAGE);
      if (died) state.screen = 'dead';
    }
  }
}

/** A wall on the straight line from wolf to player, within a step of it. */
function blockingWall(state, wolf, player) {
  for (const s of state.world.structures) {
    if (s.kind !== STRUCT_WALL) continue;
    const d = Math.hypot(s.x - wolf.x, s.y - wolf.y);
    if (d > 34) continue;
    // The wall is between the wolf and the player when the player is
    // roughly past it in the same direction.
    const toPlayer = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    const toWall = Math.atan2(s.y - wolf.y, s.x - wolf.x);
    let diff = Math.abs(toPlayer - toWall);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.9) return s;
  }
  return null;
}
