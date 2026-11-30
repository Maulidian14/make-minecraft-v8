// Boot and the one loop: the title screen orbits the hollow, play advances in fixed 1/60 s steps
// with mouse look applied per frame, and the frame is painted, HUD updated, sound dispatched.
// ?shot=title|world|build|flip paints one staged frame and sets window.__shotReady.
import { PLAYER, STEP } from './config.js';
import { createFx } from './fx.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createHud } from './hud.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { isMuted, play, toggleMute, unlockAudio } from './sound.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const hud = createHud();
const fx = createFx();
const input = createInput(canvas);
let game;
let renderer;

try {
  game = createGame(fx);
  renderer = createRenderer(canvas);
} catch (error) {
  const wrap = document.querySelector('.title-wrap');
  if (wrap) {
    wrap.innerHTML = `<h1 style="font-size:52px">HOLLOWFLIP</h1><p class="pitch">This browser could not start the game: ${String(error.message ?? error)}</p>`;
  }
  throw error;
}

// A small handle for the local checks and the screenshot scenes (window.__hollowflip).
window.__hollowflip = { game, fx, input, get renderer() { return renderer; } };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function startRun() {
  unlockAudio();
  hud.clearToasts();
  pending.flip = false;
  pending.slot = -1;
  pending.wheel = 0;
  game.begin(Math.floor(Math.random() * 0xffffffff));
  input.requestLock();
}

function resume() {
  game.run.mode = MODE_PLAY;
  input.requestLock();
}

function toTitle() {
  game.enterTitle();
  fx.clear();
  hud.clearToasts();
  input.releaseLock();
}

document.getElementById('btn-start')?.addEventListener('click', startRun);
document.getElementById('btn-resume')?.addEventListener('click', resume);
document.getElementById('btn-pause-title')?.addEventListener('click', toTitle);
document.getElementById('btn-won-again')?.addEventListener('click', startRun);
document.getElementById('btn-won-title')?.addEventListener('click', toTitle);
document.getElementById('btn-lost-again')?.addEventListener('click', startRun);
document.getElementById('btn-lost-title')?.addEventListener('click', toTitle);
canvas.addEventListener('click', () => {
  if (game.run.mode === MODE_PLAY && !input.locked) input.requestLock();
});

let hadLock = false;
document.addEventListener('pointerlockchange', () => {
  if (input.locked) {
    hadLock = true;
    return;
  }
  if (hadLock && game.run.mode === MODE_PLAY) {
    hadLock = false;
    game.run.mode = MODE_PAUSED;
  }
});

function drainEvents() {
  for (const event of game.takeEvents()) {
    if (event.type === 'toast') hud.toast(event);
    else if (event.type === 'sound') play(event.name);
  }
}

function paint(time) {
  renderer.draw({
    world: game.world,
    camera: game.camera,
    time,
    fx,
    fog: game.fog,
    selection: game.run.mode === MODE_PLAY ? game.selection() : null,
  });
  hud.update(game, input.locked);
}

let accumulator = 0;
let last = performance.now();
// One-shot presses wait for the next simulation step, so a frame with no step cannot swallow them.
const pending = { flip: false, slot: -1, wheel: 0 };

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  const actions = input.take();
  const mode = game.run.mode;

  if (mode === MODE_PLAY) {
    if (actions.actions & ACTION_MUTE) {
      toggleMute();
      hud.toast({ text: isMuted() ? 'Sound off' : 'Sound on', kind: 'info' });
    }
    if (actions.actions & ACTION_PAUSE) {
      game.run.mode = MODE_PAUSED;
      input.releaseLock();
    } else {
      game.player.body.yaw += actions.dx * PLAYER.sensitivity;
      game.player.body.pitch = clamp(game.player.body.pitch - actions.dy * PLAYER.sensitivity, -1.45, 1.45);
      if (actions.flip) pending.flip = true;
      if (actions.slot >= 0) pending.slot = actions.slot;
      pending.wheel += actions.wheel;
      accumulator = Math.min(accumulator + dt, 0.2);
      let steps = 0;
      while (accumulator >= STEP && steps < 6) {
        game.step(STEP, { ...actions, flip: pending.flip, slot: pending.slot, wheel: pending.wheel });
        pending.flip = false;
        pending.slot = -1;
        pending.wheel = 0;
        accumulator -= STEP;
        steps += 1;
      }
    }
  } else if (mode === MODE_TITLE) {
    game.titlePose(now / 1000);
    fx.update(dt, -1);
    if (actions.actions & ACTION_CONFIRM) startRun();
  } else if (mode === MODE_WON || mode === MODE_LOST) {
    if (actions.actions & ACTION_CONFIRM) startRun();
  } else if (mode === MODE_PAUSED) {
    fx.update(dt, game.player.body.gravityDir);
    if (actions.actions & ACTION_PAUSE) resume();
  }

  if (game.run.mode === MODE_PLAY) fx.update(dt, game.player.body.gravityDir);
  drainEvents();
  if (game.run.mode === MODE_PLAY) game.updateAim();
  paint(now / 1000);
}

function runShot(name) {
  const result = stageShot(name, game, fx);
  game.takeEvents();
  hud.clearToasts();
  for (const spec of result?.toasts ?? []) hud.toast(spec);
  hud.update(game, true);
  // The clock is frozen, so repainting the same phase forever is safe: the scene settles over the
  // first few frames and then holds still for capture.
  let painted = 0;
  const still = () => {
    requestAnimationFrame(still);
    renderer.draw({
      world: game.world,
      camera: game.camera,
      time: result?.time ?? 12,
      fx,
      fog: game.fog,
      selection: game.run.mode === MODE_PLAY ? game.selection() : null,
    });
    hud.update(game, true);
    painted += 1;
    if (painted === 6) window.__shotReady = true;
  };
  requestAnimationFrame(still);
}

if (shot) runShot(shot);
else {
  last = performance.now();
  requestAnimationFrame(frame);
}
