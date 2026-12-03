// Keyboard and mouse, in one place. Arrow keys and WASD drive; Enter
// confirms, R restarts a race, P pauses, M mutes. The mouse only ever
// clicks buttons the renderer draws (menus and results).

export function createInput() {
  const keys = new Set();
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    mouseX: 0,
    mouseY: 0,
    clicked: null,
    // Edge-triggered presses, consumed by the screens that read them.
    pressedEnter: false,
    pressedR: false,
    pressedP: false,
    pressedM: false,
    pressedEscape: false,
  };
  const update = () => {
    input.up = keys.has('ArrowUp') || keys.has('KeyW');
    input.down = keys.has('ArrowDown') || keys.has('KeyS');
    input.left = keys.has('ArrowLeft') || keys.has('KeyA');
    input.right = keys.has('ArrowRight') || keys.has('KeyD');
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Enter' || e.code === 'NumpadEnter') input.pressedEnter = true;
    if (e.code === 'KeyR') input.pressedR = true;
    if (e.code === 'KeyP') input.pressedP = true;
    if (e.code === 'KeyM') input.pressedM = true;
    if (e.code === 'Escape') input.pressedEscape = true;
    update();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    update();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    update();
  });
  return input;
}

/** Attach mouse tracking to a canvas; coordinates come back in canvas pixels. */
export function attachMouse(input, canvas) {
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('click', (e) => {
    const p = toCanvas(e);
    input.mouseX = p.x;
    input.mouseY = p.y;
    input.clicked = { x: p.x, y: p.y };
  });
}

/** Clear the edge-triggered presses after a frame has read them. */
export function clearPresses(input) {
  input.pressedEnter = false;
  input.pressedR = false;
  input.pressedP = false;
  input.pressedM = false;
  input.pressedEscape = false;
  input.clicked = null;
}

/** True when the point is inside the rectangle. */
export function hitRect(point, rect) {
  return !!point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}
