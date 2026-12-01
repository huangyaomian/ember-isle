// Ember Isle — everything the eye sees: the island, the survivor, the
// wolves, the night and its fires, and the HUD and screens. All drawn with
// the canvas 2D API, in the game's own flat, warm palette.

import { TILE, WORLD_TILES, DAY_LENGTH, NIGHT_START, LIGHT_CAMPFIRE, LIGHT_TORCH, LIGHT_PYRE, RECIPES, TOOLS } from './config.js';
import {
  TILE_WATER, TILE_SAND, TILE_GRASS, TILE_POND, RES_TREE, RES_ROCK, RES_BUSH, RES_BERRY,
  STRUCT_CAMPFIRE, STRUCT_WALL, STRUCT_SPIKES, STRUCT_PYRE, tileAt, lightSources,
} from './world.js';
import { goalText } from './crafting.js';
import { nearPond } from './player.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_DEAD = 'dead';
export const SCREEN_WIN = 'win';
export const SCREEN_PAUSE = 'pause';

/** A stable speck of variation for a tile, from its coordinates alone. */
function tileHash(tx, ty) {
  let h = (tx * 374761393 + ty * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** How dark the world is, 0 at noon to 1 at midnight. */
export function darknessAt(timeOfDay) {
  if (timeOfDay < NIGHT_START) {
    // Dusk settles over the last 10 seconds of daylight.
    const dusk = Math.max(0, (timeOfDay - (NIGHT_START - 10)) / 10);
    return dusk * 0.55;
  }
  const nightT = (timeOfDay - NIGHT_START) / (DAY_LENGTH - NIGHT_START);
  // Deep night in the middle, lightening toward dawn.
  return 0.55 + 0.4 * Math.sin(Math.min(1, nightT) * Math.PI);
}

/** The camera: centred on the player, clamped inside the island. */
export function cameraFor(state, viewW, viewH) {
  const worldPx = WORLD_TILES * TILE;
  const x = Math.max(0, Math.min(worldPx - viewW, state.player.x - viewW / 2));
  const y = Math.max(0, Math.min(worldPx - viewH, state.player.y - viewH / 2));
  return { x, y };
}

/** Draw one frame of the game. */
export function render(ctx, state, viewW, viewH, now) {
  const cam = cameraFor(state, viewW, viewH);
  drawWorld(ctx, state, cam, viewW, viewH, now);
  drawStructures(ctx, state, cam, now);
  drawPickups(ctx, state, cam, now);
  drawResources(ctx, state, cam, now);
  drawStructureLabels(ctx, state, cam);
  drawEnemies(ctx, state, cam, now);
  drawPlayer(ctx, state, cam, now);
  drawParticles(ctx, state, cam);
  drawDarkness(ctx, state, cam, viewW, viewH);
  if (state.world.weather === 'rain') drawRain(ctx, viewW, viewH, now);
  if (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSE) {
    drawHud(ctx, state, viewW, viewH, now);
    if (state.craftOpen) drawCraftPanel(ctx, state, viewW, viewH);
    if (state.buildOpen) drawBuildPanel(ctx, state, viewW, viewH);
    if (state.buildChoice) drawBuildGhost(ctx, state, cam, viewW, viewH);
    drawToast(ctx, state, viewW, viewH);
    drawInteractHint(ctx, state, viewW, viewH);
    if (state.screen === SCREEN_PAUSE) drawPause(ctx, viewW, viewH);
  } else if (state.screen === SCREEN_TITLE) {
    drawTitle(ctx, state, viewW, viewH, now);
  } else if (state.screen === SCREEN_DEAD) {
    drawEnd(ctx, state, viewW, viewH, false);
  } else if (state.screen === SCREEN_WIN) {
    drawEnd(ctx, state, viewW, viewH, true);
  }
}

function drawWorld(ctx, state, cam, viewW, viewH, now) {
  const world = state.world;
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(WORLD_TILES - 1, Math.ceil((cam.x + viewW) / TILE));
  const y1 = Math.min(WORLD_TILES - 1, Math.ceil((cam.y + viewH) / TILE));
  for (let ty = y0; ty <= y1; ty += 1) {
    for (let tx = x0; tx <= x1; tx += 1) {
      const tile = world.tiles[ty * WORLD_TILES + tx];
      const px = tx * TILE - cam.x;
      const py = ty * TILE - cam.y;
      const v = tileHash(tx, ty);
      if (tile === TILE_WATER) {
        ctx.fillStyle = '#1e4f6e';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(255,255,255,0.10)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const wob = Math.sin(now * 0.0012 + (tx + ty) * 1.7) * 3;
        ctx.moveTo(px + 5, py + 12 + wob);
        ctx.quadraticCurveTo(px + 16, py + 8 + wob, px + 27, py + 12 + wob);
        ctx.stroke();
      } else if (tile === TILE_SAND) {
        ctx.fillStyle = v < 0.5 ? '#dcc288' : '#d6bb7f';
        ctx.fillRect(px, py, TILE, TILE);
        if (v > 0.75) {
          ctx.fillStyle = 'rgba(120,90,40,0.25)';
          ctx.fillRect(px + 8 + v * 10, py + 10, 3, 2);
        }
      } else if (tile === TILE_POND) {
        ctx.fillStyle = '#3f8ab5';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 16 + Math.sin(now * 0.002 + tx) * 2);
        ctx.lineTo(px + 26, py + 16 + Math.sin(now * 0.002 + tx) * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = v < 0.33 ? '#5f8f4b' : v < 0.66 ? '#5a8a46' : '#648f4e';
        ctx.fillRect(px, py, TILE, TILE);
        if (v > 0.6) {
          ctx.fillStyle = 'rgba(30,70,25,0.35)';
          ctx.fillRect(px + 6 + v * 14, py + 8 + v * 12, 2, 5);
          ctx.fillRect(px + 10 + v * 8, py + 16, 2, 4);
        }
      }
    }
  }
  // The pond's shore sparkle: a soft ring where the water is fresh.
  const pond = world.pond;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(pond.x - cam.x, pond.y - cam.y, 52 + Math.sin(now * 0.001) * 3, 0, Math.PI * 2);
  ctx.stroke();
}

function drawResources(ctx, state, cam, now) {
  for (const r of state.world.resources) {
    if (!r.alive) continue;
    const px = r.x - cam.x;
    const py = r.y - cam.y;
    if (px < -60 || py < -60 || px > 1400 || py > 1000) continue;
    const sway = Math.sin(now * 0.001 + r.sway) * 2;
    if (r.kind === RES_TREE) {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(px - 4, py - 6, 8, 22);
      ctx.fillStyle = '#3e7a34';
      ctx.beginPath();
      ctx.arc(px + sway, py - 22, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4c8a3f';
      ctx.beginPath();
      ctx.arc(px - 10 + sway, py - 12, 13, 0, Math.PI * 2);
      ctx.arc(px + 11 + sway, py - 12, 13, 0, Math.PI * 2);
      ctx.fill();
      if (r.hp < r.maxHp) drawMiniBar(ctx, px, py - 48, 30, r.hp / r.maxHp, '#e8b23a');
    } else if (r.kind === RES_ROCK) {
      ctx.fillStyle = '#8d99a3';
      ctx.beginPath();
      ctx.moveTo(px - 15, py + 8);
      ctx.lineTo(px - 10, py - 12);
      ctx.lineTo(px + 8, py - 14);
      ctx.lineTo(px + 16, py + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#aab6bf';
      ctx.beginPath();
      ctx.moveTo(px - 10, py - 12);
      ctx.lineTo(px + 8, py - 14);
      ctx.lineTo(px + 2, py - 2);
      ctx.closePath();
      ctx.fill();
      if (r.hp < r.maxHp) drawMiniBar(ctx, px, py - 24, 30, r.hp / r.maxHp, '#e8b23a');
    } else if (r.kind === RES_BUSH) {
      ctx.fillStyle = '#4c8a3f';
      ctx.beginPath();
      ctx.arc(px - 7, py, 9, 0, Math.PI * 2);
      ctx.arc(px + 7, py - 3, 10, 0, Math.PI * 2);
      ctx.arc(px, py + 3, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c9e265';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px - 5, py - 8);
      ctx.lineTo(px - 2, py - 14);
      ctx.moveTo(px + 4, py - 8);
      ctx.lineTo(px + 7, py - 13);
      ctx.stroke();
    } else if (r.kind === RES_BERRY) {
      ctx.fillStyle = '#3e7a34';
      ctx.beginPath();
      ctx.arc(px - 8, py, 10, 0, Math.PI * 2);
      ctx.arc(px + 8, py - 2, 11, 0, Math.PI * 2);
      ctx.arc(px, py + 4, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e11d48';
      for (const [ox, oy] of [[-8, -2], [6, -6], [2, 4], [-1, -8]]) {
        ctx.beginPath();
        ctx.arc(px + ox, py + oy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawStructures(ctx, state, cam, now) {
  for (const s of state.world.structures) {
    const px = s.x - cam.x;
    const py = s.y - cam.y;
    if (s.kind === STRUCT_CAMPFIRE) {
      ctx.fillStyle = '#7f8c8d';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * 16, py + Math.sin(a) * 10, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(px - 10, py + 4);
      ctx.lineTo(px + 10, py - 4);
      ctx.moveTo(px + 10, py + 4);
      ctx.lineTo(px - 10, py - 4);
      ctx.stroke();
      if (s.lit) drawFlame(ctx, px, py - 6, 16 + Math.sin(now * 0.02) * 3, now);
    } else if (s.kind === STRUCT_PYRE) {
      ctx.fillStyle = '#5d3a1a';
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(px - 26, py + i * 7 - 8, 52, 5);
      }
      ctx.fillStyle = '#8b5a2b';
      ctx.fillRect(px - 20, py - 26, 40, 6);
      if (s.lit) {
        drawFlame(ctx, px, py - 24, 34 + Math.sin(now * 0.02) * 6, now);
        // Smoke rising from the signal fire.
        ctx.fillStyle = 'rgba(200,200,200,0.35)';
        for (let i = 0; i < 4; i += 1) {
          const t = ((now * 0.00004 + i * 0.25) % 1);
          ctx.beginPath();
          ctx.arc(px + Math.sin(t * 9) * 12, py - 60 - t * 90, 6 + t * 10, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (s.kind === STRUCT_WALL) {
      ctx.fillStyle = '#8b5a2b';
      ctx.fillRect(px - 16, py - 18, 32, 34);
      ctx.fillStyle = '#a06a35';
      ctx.fillRect(px - 16, py - 18, 32, 6);
      ctx.strokeStyle = '#5d3a1a';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(px + i * 11, py - 18);
        ctx.lineTo(px + i * 11, py + 16);
        ctx.stroke();
      }
      if (s.hp < 40) drawMiniBar(ctx, px, py - 28, 32, s.hp / 40, '#e74c3c');
    } else if (s.kind === STRUCT_SPIKES) {
      ctx.fillStyle = '#d8c9a3';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(px + i * 11 - 5, py + 8);
        ctx.lineTo(px + i * 11, py - 10);
        ctx.lineTo(px + i * 11 + 5, py + 8);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

/** Labels over structures, drawn after the trees so a canopy never hides one. */
function drawStructureLabels(ctx, state, cam) {
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const s of state.world.structures) {
    if (s.kind !== STRUCT_PYRE || s.lit) continue;
    const px = s.x - cam.x;
    const py = s.y - cam.y;
    const label = 'SIGNAL PYRE — light it with E';
    const lw = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(px - lw / 2, py - 60, lw, 22);
    ctx.fillStyle = '#f5f0e1';
    ctx.fillText(label, px, py - 44);
  }
}

function drawFlame(ctx, x, y, size, now) {
  const flick = Math.sin(now * 0.03) * 0.15 + Math.sin(now * 0.057) * 0.1;
  ctx.fillStyle = '#f39c12';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.55, y);
  ctx.quadraticCurveTo(x - size * 0.3, y - size * (1 + flick), x, y - size * (1.2 + flick));
  ctx.quadraticCurveTo(x + size * 0.3, y - size * (1 + flick), x + size * 0.55, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.28, y);
  ctx.quadraticCurveTo(x, y - size * 0.7, x + size * 0.28, y);
  ctx.closePath();
  ctx.fill();
}

function drawPickups(ctx, state, cam, now) {
  for (const p of state.world.pickups) {
    const px = p.x - cam.x;
    const py = p.y - cam.y + Math.sin(now * 0.004 + p.bob) * 3;
    if (p.kind === 'rawMeat') {
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.ellipse(px, py, 9, 6, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5f0e1';
      ctx.beginPath();
      ctx.arc(px + 8, py - 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawEnemies(ctx, state, cam, now) {
  for (const w of state.enemies) {
    const px = w.x - cam.x;
    const py = w.y - cam.y;
    const run = Math.sin(now * 0.02) * 3;
    ctx.save();
    ctx.translate(px, py);
    // Body, low and long, built to run.
    ctx.fillStyle = w.flash > 0 ? '#f5f0e1' : '#6b7280';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head toward the player.
    const ang = Math.atan2(state.player.y - w.y, state.player.x - w.x);
    ctx.rotate(ang);
    ctx.fillStyle = w.flash > 0 ? '#f5f0e1' : '#5b6470';
    ctx.beginPath();
    ctx.arc(18, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(14, -7);
    ctx.lineTo(18, -15);
    ctx.lineTo(22, -6);
    ctx.moveTo(14, 7);
    ctx.lineTo(18, 15);
    ctx.lineTo(22, 6);
    ctx.fill();
    // Snout.
    ctx.fillStyle = '#4b5563';
    ctx.beginPath();
    ctx.arc(26, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Eyes: red at night, amber by day. At night they glow in the dark.
    if (state.isNight) {
      ctx.fillStyle = 'rgba(239,68,68,0.35)';
      ctx.beginPath();
      ctx.arc(20, -3.5, 5, 0, Math.PI * 2);
      ctx.arc(20, 3.5, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = state.isNight ? '#ef4444' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(20, -3.5, 1.8, 0, Math.PI * 2);
    ctx.arc(20, 3.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Tail.
    ctx.strokeStyle = w.flash > 0 ? '#f5f0e1' : '#5b6470';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px - Math.cos(ang) * 18, py - Math.sin(ang) * 18);
    ctx.lineTo(px - Math.cos(ang) * 30, py - Math.sin(ang) * 30 + run);
    ctx.stroke();
    if (w.hp < w.maxHp) drawMiniBar(ctx, px, py - 26, 34, w.hp / w.maxHp, '#ef4444');
  }
}

function drawPlayer(ctx, state, cam, now) {
  const p = state.player;
  const px = p.x - cam.x;
  const py = p.y - cam.y;
  const bob = p.moving ? Math.sin(p.steps) * 2 : Math.sin(now * 0.002) * 1;
  ctx.save();
  ctx.translate(px, py + bob * 0.4);
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + Math.sin(now * 0.05) * 0.4;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(13, -4, 11, 12);
  ctx.quadraticCurveTo(0, 16, -11, 12);
  ctx.quadraticCurveTo(-13, -4, 0, -16);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#115e59';
  ctx.beginPath();
  ctx.arc(0, -12, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5d0a9';
  ctx.beginPath();
  ctx.arc(Math.cos(p.facing) * 3, -12 + Math.sin(p.facing) * 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // The tool in hand, swinging toward the mouse.
  const tool = TOOLS[p.selectedTool] || TOOLS.fists;
  const swingAngle = p.swingAnim > 0 ? (0.28 - p.swingAnim) / 0.28 : 0;
  const armAngle = p.facing + (p.swingAnim > 0 ? -0.9 + swingAngle * 1.8 : 0);
  const hx = Math.cos(armAngle) * 16;
  const hy = Math.sin(armAngle) * 16 - 4;
  ctx.strokeStyle = tool === TOOLS.spear ? '#8b5a2b' : '#6b4423';
  ctx.lineWidth = p.selectedTool === 'spear' ? 3 : 4;
  ctx.beginPath();
  ctx.moveTo(Math.cos(p.facing) * 8, Math.sin(p.facing) * 8 - 4);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  if (p.selectedTool === 'axe' || p.selectedTool === 'pickaxe') {
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.arc(hx, hy, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.selectedTool === 'spear') {
    ctx.fillStyle = '#d1d5db';
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(armAngle) * 10, hy + Math.sin(armAngle) * 10);
    ctx.lineTo(hx + Math.cos(armAngle + 2.6) * 6, hy + Math.sin(armAngle + 2.6) * 6);
    ctx.lineTo(hx + Math.cos(armAngle - 2.6) * 6, hy + Math.sin(armAngle - 2.6) * 6);
    ctx.closePath();
    ctx.fill();
  }
  // A lit torch in the other hand.
  if (p.torchTime > 0) {
    const tx = Math.cos(p.facing + 2.2) * 14;
    const ty = Math.sin(p.facing + 2.2) * 14 - 4;
    drawFlame(ctx, tx, ty - 4, 8 + Math.sin(now * 0.03) * 1.5, now);
  }
  ctx.restore();
}

function drawParticles(ctx, state, cam) {
  for (const p of state.world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - cam.x - p.size / 2, p.y - cam.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawDarkness(ctx, state, cam, viewW, viewH) {
  const dark = darknessAt(state.timeOfDay);
  if (dark <= 0.02) return;
  const off = state.darkCanvas;
  const octx = off.getContext('2d');
  if (off.width !== viewW || off.height !== viewH) {
    off.width = viewW;
    off.height = viewH;
  }
  octx.clearRect(0, 0, viewW, viewH);
  octx.fillStyle = `rgba(6,12,34,${Math.min(0.82, dark)})`;
  octx.fillRect(0, 0, viewW, viewH);
  octx.globalCompositeOperation = 'destination-out';
  for (const light of lightSources(state.world, state.player)) {
    const gx = light.x - cam.x;
    const gy = light.y - cam.y;
    const grad = octx.createRadialGradient(gx, gy, 10, gx, gy, light.r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = grad;
    octx.beginPath();
    octx.arc(gx, gy, light.r, 0, Math.PI * 2);
    octx.fill();
  }
  // A faint ring of sight around the player even without fire.
  const px = state.player.x - cam.x;
  const py = state.player.y - cam.y;
  const grad = octx.createRadialGradient(px, py, 10, px, py, 90);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  octx.fillStyle = grad;
  octx.beginPath();
  octx.arc(px, py, 90, 0, Math.PI * 2);
  octx.fill();
  octx.globalCompositeOperation = 'source-over';
  ctx.drawImage(off, 0, 0);
}

function drawRain(ctx, viewW, viewH, now) {
  ctx.strokeStyle = 'rgba(180,210,235,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 70; i += 1) {
    const x = ((i * 173 + now * 0.25) % (viewW + 40)) - 20;
    const y = ((i * 97 + now * 0.55) % (viewH + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 14);
  }
  ctx.stroke();
}

function drawMiniBar(ctx, x, y, width, frac, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, 6);
  ctx.fillStyle = color;
  ctx.fillRect(x - width / 2, y, width * Math.max(0, frac), 4);
}

// ---- HUD ----

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${Math.ceil(value)}`, x + 6, y + h - 4);
}

function drawHud(ctx, state, viewW, viewH, now) {
  const p = state.player;
  // Vital bars, top left.
  ctx.textAlign = 'left';
  bar(ctx, 16, 16, 210, 18, p.health / 100, '#e74c3c', '♥', p.health);
  bar(ctx, 16, 40, 210, 18, p.hunger / 100, '#e8a13a', '🍖', p.hunger);
  bar(ctx, 16, 64, 210, 18, p.thirst / 100, '#3aa7e8', '💧', p.thirst);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`Day ${state.day}  ·  Wolves slain: ${state.kills}`, 16, 102);
  // Controls, under the vitals so they never cover the pack.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move · Click gather / fight · E drink / light · C craft · B build', 16, 122);
  ctx.fillText('1-4 tools · Click food in your pack to eat · M mute · P pause', 16, 140);

  // The day dial, top centre: a sun or moon travelling an arc.
  const dayFrac = state.timeOfDay / DAY_LENGTH;
  const dialX = viewW / 2;
  const dialY = 34;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(dialX, dialY + 14, 46, Math.PI, Math.PI * 2);
  ctx.stroke();
  const ang = Math.PI + dayFrac * Math.PI;
  const sx = dialX + Math.cos(ang) * 46;
  const sy = dialY + 14 + Math.sin(ang) * 46;
  ctx.fillStyle = state.isNight ? '#e8e4d0' : '#fbbf24';
  ctx.beginPath();
  ctx.arc(sx, sy, 10, 0, Math.PI * 2);
  ctx.fill();
  if (state.isNight) {
    ctx.fillStyle = '#6b7a99';
    ctx.beginPath();
    ctx.arc(sx + 4, sy - 3, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.isNight ? 'NIGHT' : 'DAY', dialX, dialY + 40);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  const remaining = Math.ceil((state.isNight ? DAY_LENGTH - state.timeOfDay : NIGHT_START - state.timeOfDay));
  ctx.fillText(state.isNight ? `${remaining}s until dawn` : `${remaining}s until night`, dialX, dialY + 58);

  // The goal, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  const goal = goalText(state);
  const gw = ctx.measureText(goal).width + 20;
  ctx.fillRect(viewW - gw - 16, 12, gw, 26);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`★ ${goal}`, viewW - 26, 30);

  // Weather note.
  if (state.world.weather === 'rain') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText('🌧 Rain — hunger drains a little faster', viewW - 16, 58);
  }

  // Inventory, bottom centre.
  drawInventory(ctx, state, viewW, viewH);
}

const INV_ITEMS = [
  { key: 'wood', label: 'Wood', color: '#8b5a2b' },
  { key: 'stone', label: 'Stone', color: '#9ca3af' },
  { key: 'fiber', label: 'Fiber', color: '#a3e635' },
  { key: 'berries', label: 'Berries', color: '#e11d48' },
  { key: 'rawMeat', label: 'Raw meat', color: '#c0392b' },
  { key: 'cookedMeat', label: 'Cooked', color: '#d97706' },
  { key: 'torch', label: 'Torch', color: '#f59e0b' },
  { key: 'bandage', label: 'Bandage', color: '#f5f0e1' },
];

function drawInventory(ctx, state, viewW, viewH) {
  const p = state.player;
  const slot = 54;
  const total = INV_ITEMS.length * slot;
  const x0 = (viewW - total) / 2;
  const y0 = viewH - 64;
  ctx.textAlign = 'center';
  for (let i = 0; i < INV_ITEMS.length; i += 1) {
    const item = INV_ITEMS[i];
    const x = x0 + i * slot;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y0, slot - 4, 46);
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(x + (slot - 4) / 2, y0 + 14, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(String(p.inv[item.key] || 0), x + (slot - 4) / 2, y0 + 34);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(item.label, x + (slot - 4) / 2, y0 + 44);
  }
  // Tool in hand, left of the pack.
  const tool = TOOLS[p.selectedTool] || TOOLS.fists;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x0 - 116, y0, 108, 46);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(tool.name, x0 - 62, y0 + 20);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillText('1-4 to switch', x0 - 62, y0 + 36);
}

function drawToast(ctx, state, viewW, viewH) {
  if (!state.toast || state.toastTimer <= 0) return;
  ctx.globalAlpha = Math.min(1, state.toastTimer);
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = ctx.measureText(state.toast).width + 28;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect((viewW - w) / 2, viewH - 118, w, 30);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(state.toast, viewW / 2, viewH - 98);
  ctx.globalAlpha = 1;
}

function drawInteractHint(ctx, state, viewW, viewH) {
  let hint = null;
  const p = state.player;
  if (nearPond(state) && p.thirst < 99) hint = 'E — Drink from the pond';
  const pyre = state.world.structures.find((s) => s.kind === STRUCT_PYRE && !s.lit);
  if (pyre && Math.hypot(pyre.x - p.x, pyre.y - p.y) < 90) {
    hint = p.torchTime > 0 ? 'E — Light the signal pyre!' : 'E — Light the pyre (needs a lit torch or campfire)';
  }
  const fire = state.world.structures.find((s) => s.kind === STRUCT_CAMPFIRE && s.lit);
  if (fire && Math.hypot(fire.x - p.x, fire.y - p.y) < 110 && p.inv.rawMeat > 0) {
    hint = 'Cooking raw meat over the fire…';
  }
  if (!hint) return;
  ctx.font = 'bold 14px system-ui, sans-serif';
  const w = ctx.measureText(hint).width + 24;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect((viewW - w) / 2, viewH - 160, w, 28);
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'center';
  ctx.fillText(hint, viewW / 2, viewH - 141);
}

// ---- Crafting and building panels ----

function drawCraftPanel(ctx, state, viewW, viewH) {
  const ids = ['axe', 'pickaxe', 'spear', 'torch', 'bandage'];
  const panelW = 460;
  const panelH = 60 + ids.length * 52;
  const x0 = (viewW - panelW) / 2;
  const y0 = (viewH - panelH) / 2;
  ctx.fillStyle = 'rgba(10,16,28,0.92)';
  ctx.fillRect(x0, y0, panelW, panelH);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0, y0, panelW, panelH);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Craft — click to make (C to close)', x0 + 16, y0 + 30);
  state.craftRects = [];
  ids.forEach((id, i) => {
    const recipe = RECIPES[id];
    const ry = y0 + 48 + i * 52;
    const owned = (id === 'axe' && state.player.tools.axe) || (id === 'pickaxe' && state.player.tools.pickaxe) || (id === 'spear' && state.player.tools.spear);
    const afford = canAffordLocal(state.player, id);
    ctx.fillStyle = afford && !owned ? 'rgba(245,158,11,0.18)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0 + 10, ry, panelW - 20, 44);
    ctx.fillStyle = owned ? '#9ca3af' : afford ? '#fff' : '#9ca3af';
    ctx.font = 'bold 14px system-ui, sans-serif';
    const cost = Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(`${recipe.name} — ${cost}${owned ? ' (owned)' : ''}`, x0 + 22, ry + 18);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(recipe.desc, x0 + 22, ry + 35);
    state.craftRects.push({ id, x: x0 + 10, y: ry, w: panelW - 20, h: 44 });
  });
}

function canAffordLocal(player, recipeId) {
  const recipe = RECIPES[recipeId];
  for (const [item, cost] of Object.entries(recipe.cost)) {
    if ((player.inv[item] || 0) < cost) return false;
  }
  return true;
}

function drawBuildPanel(ctx, state, viewW, viewH) {
  const ids = ['campfire', 'wall', 'spikes', 'pyre'];
  const panelW = 460;
  const panelH = 60 + ids.length * 52;
  const x0 = (viewW - panelW) / 2;
  const y0 = (viewH - panelH) / 2;
  ctx.fillStyle = 'rgba(10,16,28,0.92)';
  ctx.fillRect(x0, y0, panelW, panelH);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0, y0, panelW, panelH);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Build — pick one, then click the ground (B to close)', x0 + 16, y0 + 30);
  state.buildRects = [];
  ids.forEach((id, i) => {
    const recipe = RECIPES[id];
    const ry = y0 + 48 + i * 52;
    const afford = canAffordLocal(state.player, id);
    ctx.fillStyle = afford ? 'rgba(245,158,11,0.18)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0 + 10, ry, panelW - 20, 44);
    ctx.fillStyle = afford ? '#fff' : '#9ca3af';
    ctx.font = 'bold 14px system-ui, sans-serif';
    const cost = Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(`${recipe.name} — ${cost}`, x0 + 22, ry + 18);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(recipe.desc, x0 + 22, ry + 35);
    state.buildRects.push({ id, x: x0 + 10, y: ry, w: panelW - 20, h: 44 });
  });
}

function drawBuildGhost(ctx, state, cam, viewW, viewH) {
  const choice = state.buildChoice;
  const mx = state.input.mouseX + cam.x;
  const my = state.input.mouseY + cam.y;
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = choice === 'campfire' ? '#f39c12' : choice === 'pyre' ? '#e8b23a' : choice === 'wall' ? '#8b5a2b' : '#d8c9a3';
  if (choice === 'wall') ctx.fillRect(mx - 16, my - 18, 32, 34);
  else if (choice === 'spikes') {
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(mx + i * 11 - 5, my + 8);
      ctx.lineTo(mx + i * 11, my - 10);
      ctx.lineTo(mx + i * 11 + 5, my + 8);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(mx, my, choice === 'pyre' ? 26 : 18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  const recipe = RECIPES[choice];
  const cost = Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
  ctx.fillText(`Placing ${recipe.name} (${cost}) — click to build, right-click / Esc to cancel`, viewW / 2, 96);
}

// ---- Screens ----

function drawTitle(ctx, state, viewW, viewH, now) {
  ctx.fillStyle = 'rgba(6,12,28,0.55)';
  ctx.fillRect(0, 0, viewW, viewH);
  const cx = viewW / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBER ISLE', cx, viewH * 0.3);
  ctx.fillStyle = '#fde68a';
  ctx.font = '20px Georgia, serif';
  ctx.fillText('Shipwrecked. Alone. One way home.', cx, viewH * 0.3 + 36);
  ctx.fillStyle = '#fff';
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    'Gather wood, stone and fiber by day. Craft an axe, a torch, a campfire.',
    'At night the wolves come out — fire keeps them back, a spear keeps them down.',
    'Build the Signal Pyre on the sand, light it, and survive the night until dawn.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, viewH * 0.46 + i * 24));
  const pulse = 0.7 + Math.sin(now * 0.004) * 0.3;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Click to begin', cx, viewH * 0.66);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD move · Mouse gather & fight · E drink / light · C craft · B build · 1-4 tools · M mute', cx, viewH * 0.72);
  ctx.fillText('Health, hunger and thirst all matter. Eat berries, drink at the pond, cook meat at a fire.', cx, viewH * 0.72 + 22);
}

function drawPause(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(6,12,28,0.6)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Paused', viewW / 2, viewH / 2 - 10);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press P or Esc to keep surviving', viewW / 2, viewH / 2 + 26);
}

function drawEnd(ctx, state, viewW, viewH, won) {
  ctx.fillStyle = won ? 'rgba(20,30,8,0.72)' : 'rgba(30,6,6,0.72)';
  ctx.fillRect(0, 0, viewW, viewH);
  const cx = viewW / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#fde68a' : '#fca5a5';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'RESCUED AT DAWN' : 'THE ISLAND KEEPS YOU', cx, viewH * 0.36);
  ctx.fillStyle = '#fff';
  ctx.font = '18px Georgia, serif';
  ctx.fillText(
    won
      ? 'The ship saw your smoke and turned. You made it home.'
      : 'Hunger, thirst or teeth — something got there first.',
    cx, viewH * 0.36 + 36,
  );
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Days survived: ${state.day}  ·  Wolves slain: ${state.kills}  ·  Wood gathered: ${state.stats.wood}`, cx, viewH * 0.52);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Click to play again', cx, viewH * 0.64);
}
