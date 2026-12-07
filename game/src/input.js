// Midnight Derby — keyboard and mouse input. WASD or arrows move the player
// nearest the ball (the game auto-switches), Space taps to pass and holding it
// charges a shot, Shift sprints, and a mouse click passes toward the cursor.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** Read the keys and the pointer every frame; actions are consumed once. */
export function createInput(canvas) {
  const keys = new Set();
  const actions = { value: 0 };
  let pointer = { x: 640, y: 380, inside: false };
  let clickPass = null;
  let spaceDownAt = null;
  let spaceReleasedPower = 0;
  let spaceTapped = false;

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 1280,
      y: ((clientY - rect.top) / rect.height) * 720,
    };
  }

  function onKeyDown(event) {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' && spaceDownAt === null) spaceDownAt = performance.now();
    if (event.code === 'Enter' || event.code === 'Space') actions.value |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions.value |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions.value |= ACTION_RESTART;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
    if (event.code === 'Space' && spaceDownAt !== null) {
      const heldMs = performance.now() - spaceDownAt;
      spaceDownAt = null;
      if (heldMs < 170) spaceTapped = true;
      else spaceReleasedPower = Math.min(1, heldMs / 750);
    }
  }

  function onPointerMove(event) {
    pointer = { ...toCanvas(event.clientX, event.clientY), inside: true };
  }

  function onPointerDown(event) {
    const point = toCanvas(event.clientX, event.clientY);
    pointer = { ...point, inside: true };
    clickPass = point;
    actions.value |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Normalised move direction from the held keys, or {x:0,y:0}. */
    moveDirection() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const vector = MOVE_KEYS[code];
        if (vector) {
          x += vector[0];
          y += vector[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    sprinting() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    /** How long Space has been held, 0..1 (a shot charge); 0 when not held. */
    spaceCharge() {
      if (spaceDownAt === null) return 0;
      return Math.min(1, (performance.now() - spaceDownAt) / 750);
    },
    /** True once when Space is tapped quickly: a pass. Consumed on read. */
    takePassTap() {
      const tapped = spaceTapped;
      spaceTapped = false;
      return tapped;
    },
    /** Shot power 0..1 once when a charged Space is released, else 0. Consumed on read. */
    takeShotRelease() {
      const power = spaceReleasedPower;
      spaceReleasedPower = 0;
      return power;
    },
    /** A click-to-pass target in pitch coordinates, once, else null. Consumed on read. */
    takeClickPass() {
      const target = clickPass;
      clickPass = null;
      return target;
    },
    pointer() {
      return pointer;
    },
    /** Confirm / pause / restart bits set since the last read. Consumed on read. */
    takeActions() {
      const value = actions.value;
      actions.value = 0;
      return value;
    },
  };
}
