// Keyboard and mouse, read once a frame. Held keys walk, sprint and jump; the mouse aims and its
// buttons mine and build; E turns gravity over, 1 to 4 pick a block and the wheel scrolls the pack.
// One-shot presses (confirm, pause, mute) are latched until the loop takes them.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

/** The four keys that pick a hotbar slot, in pack order. */
const SLOT_KEY = /^Digit[1-4]$/;

export function createInput(canvas) {
  const held = new Set();
  let locked = false;
  let actions = 0;
  let slot = -1;
  let wheel = 0;
  let dx = 0;
  let dy = 0;
  let digHeld = false;
  let placeHeld = false;
  let flipLatch = false;

  const isTypingTarget = (event) => {
    const target = event.target;
    const tag = target && target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(target?.isContentEditable);
  };

  window.addEventListener('keydown', (event) => {
    if (isTypingTarget(event)) return;
    if (event.code === 'Space' || event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'Escape' || event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM' && !event.repeat) actions |= ACTION_MUTE;
    if (SLOT_KEY.test(event.code)) slot = Number(event.code.slice(5)) - 1;
    if (event.code === 'Tab') event.preventDefault();
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    digHeld = false;
    placeHeld = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    // Motion measured while the pointer was free is not a look: it would snap the camera on relock.
    dx = 0;
    dy = 0;
    wheel = 0;
    if (!locked) {
      digHeld = false;
      placeHeld = false;
    }
  });

  window.addEventListener('pointermove', (event) => {
    if (!locked) return;
    dx += event.movementX || 0;
    dy += event.movementY || 0;
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (!locked) return;
    if (event.button === 0) digHeld = true;
    if (event.button === 2) placeHeld = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) digHeld = false;
    if (event.button === 2) placeHeld = false;
  });
  canvas.addEventListener('wheel', (event) => {
    wheel += Math.sign(event.deltaY);
    event.preventDefault();
  }, { passive: false });

  return {
    get locked() {
      return locked;
    },
    requestLock() {
      if (locked) return;
      const request = canvas.requestPointerLock?.();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    },
    releaseLock() {
      if (locked) document.exitPointerLock?.();
    },
    move() {
      return {
        forward: (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0),
        strafe: (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0),
      };
    },
    jump() {
      return held.has('Space');
    },
    sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    dig() {
      return digHeld;
    },
    place() {
      return placeHeld;
    },
    /** Everything one frame needs, with the one-shot values cleared as it is taken. */
    take() {
      const keys = this.move();
      const flipKey = held.has('KeyE');
      const flipPressed = flipKey && !flipLatch;
      flipLatch = flipKey;
      const out = {
        forward: keys.forward,
        strafe: keys.strafe,
        jump: this.jump(),
        sprint: this.sprint(),
        dig: digHeld,
        place: placeHeld,
        flip: flipPressed,
        slot,
        wheel,
        actions,
        dx,
        dy,
      };
      slot = -1;
      wheel = 0;
      actions = 0;
      dx = 0;
      dy = 0;
      return out;
    },
  };
}
