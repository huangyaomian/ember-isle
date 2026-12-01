// Ember Isle — the game's heart: the state, the loop, the day that turns
// into night, and every key and click the player makes.

import { DAY_LENGTH, NIGHT_START, TILE } from './config.js';
import { createWorld, stepWorld, spawnPoint, STRUCT_PYRE } from './world.js';
import { createPlayer, stepPlayer, swingTool, eatFood, drinkWater, useBandage, lightTorch, selectTool, nearLitFire } from './player.js';
import { spawnNightPack, stepEnemies } from './enemies.js';
import { craftItem, buildStructure, lightPyre } from './crafting.js';
import { createAudio, unlockAudio, toggleMute } from './audio.js';
import { createInput, moveVector, keyPressed, mouseClicked, endFrame } from './input.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_DEAD, SCREEN_WIN, SCREEN_PAUSE } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

/** The whole game in one object. */
export function createState(seed) {
  const world = createWorld(seed);
  const spawn = spawnPoint(world);
  return {
    seed,
    world,
    worldSize: 64 * TILE,
    player: createPlayer(spawn.x, spawn.y),
    enemies: [],
    day: 1,
    timeOfDay: 8, // morning: the sun is barely up
    isNight: false,
    packSpawned: false,
    finalNight: false,
    screen: SCREEN_TITLE,
    toast: '',
    toastTimer: 0,
    kills: 0,
    stats: { wood: 0 },
    craftOpen: false,
    craftRects: [],
    buildOpen: false,
    buildRects: [],
    buildChoice: null,
    input: createInput(canvas),
    audio: createAudio(),
    darkCanvas: document.createElement('canvas'),
  };
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7);
const state = createState(seed);
// Exposed for play-testing and debugging; the game never reads it.
window.__ember = state;
let fixedNow = null;

if (shotName) {
  fixedNow = stageShot(shotName, state);
}

function resize() {
  canvas.width = Math.max(960, window.innerWidth);
  canvas.height = Math.max(600, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

function setStatus(text) {
  if (statusLine) statusLine.textContent = text;
}

/** Interact: drink at the pond, or light the signal pyre. */
function interact(state) {
  const pyre = state.world.structures.find((s) => s.kind === STRUCT_PYRE && !s.lit);
  const player = state.player;
  if (pyre && Math.hypot(pyre.x - player.x, pyre.y - player.y) < 90) {
    state.toast = lightPyre(state);
    state.toastTimer = 4;
    return;
  }
  const msg = drinkWater(state);
  if (msg) {
    state.toast = msg;
    state.toastTimer = 3;
  }
}

/** A click inside a panel rectangle. Returns the rect hit, or null. */
function hitRect(rects, x, y) {
  for (const r of rects) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

/** Inventory slots on screen, for click-to-use. */
function inventorySlots(viewW, viewH) {
  const slot = 54;
  const total = 8 * slot;
  const x0 = (viewW - total) / 2;
  const y0 = viewH - 64;
  return ['wood', 'stone', 'fiber', 'berries', 'rawMeat', 'cookedMeat', 'torch', 'bandage'].map((key, i) => ({
    key, x: x0 + i * slot, y: y0, w: slot - 4, h: 46,
  }));
}

function handleClick(state, viewW, viewH) {
  const input = state.input;
  const mx = input.mouseX;
  const my = input.mouseY;
  if (state.screen === SCREEN_TITLE) {
    unlockAudio(state.audio);
    state.screen = SCREEN_PLAY;
    state.toast = 'Day 1. Gather wood and stone before dark — the wolves come out at night.';
    state.toastTimer = 5;
    setStatus('Playing Ember Isle. Day 1.');
    return;
  }
  if (state.screen === SCREEN_DEAD || state.screen === SCREEN_WIN) {
    // A fresh island, a fresh survivor.
    const fresh = createState((Math.random() * 1e9) | 0);
    Object.assign(state, fresh);
    state.screen = SCREEN_PLAY;
    setStatus('Playing Ember Isle. Day 1.');
    return;
  }
  if (state.screen !== SCREEN_PLAY) return;

  if (state.craftOpen) {
    const hit = hitRect(state.craftRects, mx, my);
    if (hit) {
      const msg = craftItem(state, hit.id);
      if (msg) {
        state.toast = msg;
        state.toastTimer = 3;
      }
      return;
    }
    state.craftOpen = false;
    return;
  }
  if (state.buildOpen) {
    const hit = hitRect(state.buildRects, mx, my);
    if (hit) {
      if (state.player.inv.wood >= 0) {
        state.buildChoice = hit.id;
        state.buildOpen = false;
        state.toast = `Placing a ${hit.id}. Click the ground to build it.`;
        state.toastTimer = 3;
      }
      return;
    }
    state.buildOpen = false;
    return;
  }
  if (state.buildChoice) {
    const camX = Math.max(0, Math.min(state.worldSize - viewW, state.player.x - viewW / 2));
    const camY = Math.max(0, Math.min(state.worldSize - viewH, state.player.y - viewH / 2));
    const msg = buildStructure(state, state.buildChoice, mx + camX, my + camY);
    if (msg) {
      state.toast = msg;
      state.toastTimer = 3;
      if (!msg.startsWith('Not enough') && !msg.startsWith('Too close') && !msg.startsWith('Build on') && !msg.startsWith('The signal')) {
        state.buildChoice = null;
      }
    }
    return;
  }

  // Clicking the pack uses what is there: food, torch, bandage.
  const slot = inventorySlots(viewW, viewH).find((s) => mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h);
  if (slot) {
    let msg = null;
    if (slot.key === 'berries') msg = eatFood(state, 'berries');
    if (slot.key === 'cookedMeat') msg = eatFood(state, 'cookedMeat');
    if (slot.key === 'rawMeat') msg = eatFood(state, 'rawMeat');
    if (slot.key === 'torch') msg = lightTorch(state);
    if (slot.key === 'bandage') msg = useBandage(state);
    if (msg) {
      state.toast = msg;
      state.toastTimer = 3;
    }
    return;
  }

  // Otherwise the click is a swing, toward the mouse.
  const camX = Math.max(0, Math.min(state.worldSize - viewW, state.player.x - viewW / 2));
  const camY = Math.max(0, Math.min(state.worldSize - viewH, state.player.y - viewH / 2));
  swingTool(state, mx + camX, my + camY);
}

function handleKeys(state) {
  const input = state.input;
  if (keyPressed(input, 'm')) {
    const muted = toggleMute(state.audio);
    state.toast = muted ? 'Sound off.' : 'Sound on.';
    state.toastTimer = 2;
  }
  if (state.screen === SCREEN_PLAY) {
    if (keyPressed(input, 'p') || keyPressed(input, 'Escape')) {
      state.screen = SCREEN_PAUSE;
      state.craftOpen = false;
      state.buildOpen = false;
      state.buildChoice = null;
      setStatus('Paused.');
      return;
    }
    if (keyPressed(input, 'c') || keyPressed(input, 'Tab')) {
      state.craftOpen = !state.craftOpen;
      state.buildOpen = false;
      state.buildChoice = null;
      return;
    }
    if (keyPressed(input, 'b')) {
      state.buildOpen = !state.buildOpen;
      state.craftOpen = false;
      state.buildChoice = null;
      return;
    }
    if (keyPressed(input, 'e')) interact(state);
    if (keyPressed(input, 'q')) {
      const msg = eatFood(state, 'berries');
      if (msg) {
        state.toast = msg;
        state.toastTimer = 3;
      }
    }
    for (const k of ['1', '2', '3', '4']) {
      if (keyPressed(input, k)) selectTool(state.player, k);
    }
    if (keyPressed(input, 'Escape') && state.buildChoice) state.buildChoice = null;
  } else if (state.screen === SCREEN_PAUSE) {
    if (keyPressed(input, 'p') || keyPressed(input, 'Escape')) {
      state.screen = SCREEN_PLAY;
      setStatus('Playing Ember Isle.');
    }
  }
}

/** Advance the world one step. */
function step(state, dt) {
  if (state.screen !== SCREEN_PLAY) return;
  state.timeOfDay += dt;
  state.isNight = state.timeOfDay >= NIGHT_START;
  state.audio.isNight = state.isNight;

  // Night falls: the pack comes out.
  if (state.isNight && !state.packSpawned) {
    state.packSpawned = true;
    spawnNightPack(state);
  }

  // Dawn: a new day, or the rescue.
  if (state.timeOfDay >= DAY_LENGTH) {
    state.timeOfDay = 0;
    state.day += 1;
    state.packSpawned = false;
    state.enemies.length = 0;
    if (state.finalNight) {
      state.screen = SCREEN_WIN;
      setStatus('Rescued at dawn. You survived Ember Isle.');
      return;
    }
    state.toast = `Day ${state.day}. The island is quiet again — for now.`;
    state.toastTimer = 4;
  }

  const move = moveVector(state.input);
  const nearFire = nearLitFire(state);
  stepPlayer(state, dt, move, state.isNight, nearFire);
  stepEnemies(state, dt);
  stepWorld(state.world, dt);

  // Face the mouse while standing still; face the walk while moving.
  if (move.x !== 0 || move.y !== 0) {
    state.player.facing = Math.atan2(move.y, move.x);
  } else {
    const camX = Math.max(0, Math.min(state.worldSize - canvas.width, state.player.x - canvas.width / 2));
    const camY = Math.max(0, Math.min(state.worldSize - canvas.height, state.player.y - canvas.height / 2));
    state.player.facing = Math.atan2(state.input.mouseY + camY - state.player.y, state.input.mouseX + camX - state.player.x);
  }

  // Holding the mouse keeps swinging.
  if (state.input.mouseDown && !state.craftOpen && !state.buildOpen && !state.buildChoice) {
    const camX = Math.max(0, Math.min(state.worldSize - canvas.width, state.player.x - canvas.width / 2));
    const camY = Math.max(0, Math.min(state.worldSize - canvas.height, state.player.y - canvas.height / 2));
    swingTool(state, state.input.mouseX + camX, state.input.mouseY + camY);
  }

  // Starvation or thirst can kill, too.
  if (state.player.health <= 0) {
    state.player.health = 0;
    state.screen = SCREEN_DEAD;
    setStatus('You did not survive Ember Isle.');
  }
  if (state.toastTimer > 0) state.toastTimer -= dt;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mouseClicked(state.input)) handleClick(state, canvas.width, canvas.height);
  handleKeys(state);
  step(state, dt);
  render(ctx, state, canvas.width, canvas.height, fixedNow ?? now);
  endFrame(state.input);
  if (!shotName) requestAnimationFrame(frame);
}

if (shotName) {
  // One deterministic frame: the screenshot.
  render(ctx, state, canvas.width, canvas.height, fixedNow);
  document.title = `Ember Isle — shot ${shotName}`;
} else {
  setStatus('Ember Isle. Click to begin.');
  requestAnimationFrame(frame);
}
