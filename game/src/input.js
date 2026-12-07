// Keyboard and pointer input. The four thrust keys (WASD / arrows) are held state; one-shot
// presses (confirm, pause, FTL jump, scan) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_JUMP = 4;
export const ACTION_SCAN = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const JUMP = new Set(['KeyF']);
const SCAN = new Set(['KeyE']);

/** Keys the game claims: every one we listen for, plus the letter keys the HUD names. */
const CLAIMED = new Set([
  ...UP, ...DOWN, ...LEFT, ...RIGHT, ...CONFIRM, ...PAUSE, ...JUMP, ...SCAN,
  'KeyH', 'KeyL', 'KeyR', 'KeyM',
]);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false };
  const keys = { up: UP, down: DOWN, left: LEFT, right: RIGHT };
  let scanHeld = false;
  let actions = 0;

  function press(code, repeat) {
    for (const name in keys) if (keys[name].has(code)) held[name] = true;
    else if (SCAN.has(code)) scanHeld = true;
    else if (CONFIRM.has(code)) {
      if (!repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(code)) {
      if (!repeat) actions |= ACTION_PAUSE;
    } else if (JUMP.has(code)) {
      if (!repeat) actions |= ACTION_JUMP;
    } else return false;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (!press(event.code, event.repeat) || CLAIMED.has(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    for (const name in keys) if (keys[name].has(event.code)) held[name] = false;
    if (SCAN.has(event.code)) scanHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
    scanHeld = false;
  });
  // The mouse or a tap is a confirm: menus and dialogs advance with it.
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The four thrust directions as booleans, for the physics. */
    thrust: held,
    /** Whether the scan key (E) is held: the scanner runs only while it is. */
    scan() {
      return scanHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}