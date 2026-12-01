// Ember Isle — keyboard and mouse state. The game reads this, never the DOM
// events directly, so the loop, the autopilot and the screenshot stager all
// steer the same way.

/** The live input state: keys held, mouse position and buttons. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    // Edge-triggered presses, consumed by the game each frame.
    pressed: new Set(),
    clicked: false,
  };

  const keyName = (event) => {
    const k = event.key;
    if (k === ' ') return 'space';
    return k.length === 1 ? k.toLowerCase() : k;
  };

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.keys.add(k);
      input.pressed.add(k);
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(keyName(event));
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouseDown = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
    input.mouseDown = true;
    input.clicked = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/** True while the named key is held down. */
export function keyHeld(input, key) {
  return input.keys.has(key);
}

/** True once for a key pressed since the last frame; consumes the press. */
export function keyPressed(input, key) {
  if (input.pressed.has(key)) {
    input.pressed.delete(key);
    return true;
  }
  return false;
}

/** True once for a mouse click since the last frame; consumes the click. */
export function mouseClicked(input) {
  if (input.clicked) {
    input.clicked = false;
    return true;
  }
  return false;
}

/** Forget every edge-triggered press at the end of a frame. */
export function endFrame(input) {
  input.pressed.clear();
  input.clicked = false;
}

/** The movement vector from WASD / arrow keys, normalised. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (keyHeld(input, 'a') || keyHeld(input, 'ArrowLeft')) x -= 1;
  if (keyHeld(input, 'd') || keyHeld(input, 'ArrowRight')) x += 1;
  if (keyHeld(input, 'w') || keyHeld(input, 'ArrowUp')) y -= 1;
  if (keyHeld(input, 's') || keyHeld(input, 'ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const len = Math.hypot(x, y);
    x /= len;
    y /= len;
  }
  return { x, y };
}
