// The heads-up display and the screens: shard count, score, clock, flux, pack, the compass that
// points at the nearest shard still in the world, the inverted-gravity banner, toasts, and the
// title, pause, win and loss cards. Pure DOM over the canvas, so the text stays crisp.
import { BLOCKS, FLUX, HOTBAR, SHARDS } from './config.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

const FONT_MONO = 'ui-monospace, "SF Mono", Consolas, monospace';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createHud() {
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'),
    vignette: $('vignette'),
    shards: $('hud-shards'),
    score: $('hud-score'),
    best: $('hud-best'),
    time: $('hud-time'),
    near: $('hud-near'),
    compass: $('hud-compass'),
    banner: $('banner'),
    lockhint: $('lockhint'),
    fluxPanel: $('flux-panel'),
    fluxFill: $('flux-fill'),
    fluxValue: $('flux-value'),
    flash: $('flash'),
    toasts: $('toasts'),
    hotbar: $('hotbar'),
    titleBest: $('title-best'),
    titleBestDot: $('title-best-dot'),
    screens: {
      title: $('screen-title'),
      paused: $('screen-paused'),
      won: $('screen-won'),
      lost: $('screen-lost'),
    },
    wonShards: $('won-shards'),
    wonTime: $('won-time'),
    wonScore: $('won-score'),
    wonNote: $('won-note'),
    wonBest: $('won-best'),
    lostNote: $('lost-note'),
    lostShards: $('lost-shards'),
    lostTime: $('lost-time'),
    lostScore: $('lost-score'),
    lostBest: $('lost-best'),
  };

  const slots = HOTBAR.map((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const block = document.createElement('span');
    block.className = 'block';
    block.style.background = `linear-gradient(160deg, ${shade(BLOCKS[id].swatch, 1.28)}, ${BLOCKS[id].swatch} 55%, ${shade(BLOCKS[id].swatch, 0.72)})`;
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(i + 1);
    const count = document.createElement('span');
    count.className = 'count';
    slot.append(block, num, count);
    el.hotbar.append(slot);
    return { slot, count };
  });

  function shade(hex, factor) {
    const channel = (i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * factor)));
    return `rgb(${channel(1)}, ${channel(3)}, ${channel(5)})`;
  }

  // Every live toast's timers, so clearing the stack (a new run, a staged screenshot) cannot be
  // followed by a timer waking up to touch a node that is already gone.
  const toastTimers = new Set();

  function toast({ text, kind = 'info', life = 2.6 }) {
    if (!text) return;
    const node = document.createElement('div');
    node.className = `toast ${kind}`;
    node.textContent = text;
    el.toasts.append(node);
    while (el.toasts.children.length > 2) el.toasts.firstChild.remove();
    const fade = window.setTimeout(() => {
      toastTimers.delete(fade);
      node.classList.add('out');
      const gone = window.setTimeout(() => {
        toastTimers.delete(gone);
        node.remove();
      }, 320);
      toastTimers.add(gone);
    }, life * 1000);
    toastTimers.add(fade);
  }

  function clearToasts() {
    for (const timer of toastTimers) window.clearTimeout(timer);
    toastTimers.clear();
    el.toasts.replaceChildren();
  }

  const state = { mode: null, numbers: {} };

  function fillEnd(run, won) {
    if (won) {
      el.wonShards.textContent = `${run.shards}`;
      el.wonTime.textContent = formatTime(run.time);
      el.wonScore.textContent = run.score.toLocaleString('en-US');
      el.wonNote.textContent = `Time bonus +${run.bonus.toLocaleString('en-US')}. Dirt dug and blocks placed along both surfaces count for nothing but pride.`;
      el.wonBest.textContent = `best ${run.best.toLocaleString('en-US')}`;
    } else {
      el.lostNote.textContent = run.message || 'Nothing holds a body once it leaves the hollow.';
      el.lostShards.textContent = `${run.shards}`;
      el.lostTime.textContent = formatTime(run.time);
      el.lostScore.textContent = run.score.toLocaleString('en-US');
      el.lostBest.textContent = `best ${run.best.toLocaleString('en-US')}`;
    }
  }

  function setNumber(key, node, value) {
    if (state.numbers[key] === value) return;
    state.numbers[key] = value;
    node.textContent = value;
  }

  function update(game, mouseLocked = true) {
    const { run, camera, world } = game;
    const mode = run.mode;
    const playing = mode === MODE_PLAY || mode === MODE_PAUSED;
    el.hud.classList.toggle('visible', playing);
    const danger = run.flux <= FLUX.dangerAt;
    el.vignette.classList.toggle('inverted', playing && run.inverted);
    el.vignette.classList.toggle('danger', playing && danger);
    el.lockhint.classList.toggle('hidden', !(mode === MODE_PLAY && !mouseLocked));
    el.flash.style.opacity = (Math.max(0, Math.min(1, run.flash)) * 0.26).toFixed(3);

    for (const [name, node] of Object.entries(el.screens)) node.classList.toggle('hidden', name !== mode);
    el.titleBest.classList.toggle('hidden', run.best <= 0);
    el.titleBestDot.classList.toggle('hidden', run.best <= 0);
    el.titleBest.textContent = `best ${run.best.toLocaleString('en-US')}`;

    if (state.mode !== mode) {
      if (mode === MODE_WON) fillEnd(run, true);
      if (mode === MODE_LOST) fillEnd(run, false);
      state.mode = mode;
    }

    if (!playing) return;

    setNumber('shards', el.shards, String(run.shards));
    setNumber('score', el.score, run.score.toLocaleString('en-US'));
    setNumber('time', el.time, formatTime(run.time));
    if (run.best > 0) {
      setNumber('best', el.best, `best ${run.best.toLocaleString('en-US')}`);
      el.best.classList.remove('hidden');
    } else {
      el.best.classList.add('hidden');
    }

    const ratio = Math.max(0, Math.min(1, run.flux / FLUX.max));
    const width = `${(ratio * 100).toFixed(1)}%`;
    if (state.numbers.flux !== width) {
      state.numbers.flux = width;
      el.fluxFill.style.width = width;
    }
    setNumber('fluxValue', el.fluxValue, String(Math.round(run.flux)));
    const level = run.flux <= FLUX.dangerAt ? 'danger' : run.flux <= FLUX.warnAt ? 'warn' : 'ok';
    if (state.numbers.fluxLevel !== level) {
      state.numbers.fluxLevel = level;
      el.fluxPanel.classList.toggle('warn', level === 'warn');
      el.fluxPanel.classList.toggle('danger', level === 'danger');
    }

    el.banner.classList.toggle('hidden', !(mode === MODE_PLAY && run.inverted));

    slots.forEach((entry, i) => {
      const id = HOTBAR[i];
      const count = run.pack[id] ?? 0;
      if (state.numbers[`count${i}`] !== count) {
        state.numbers[`count${i}`] = count;
        entry.count.textContent = String(count);
        entry.slot.classList.toggle('empty', count === 0);
      }
      entry.slot.classList.toggle('active', i === run.slot && mode === MODE_PLAY);
    });

    const shard = world.nearestShard(camera.x, camera.y, camera.z, game.player.body.gravityDir);
    if (shard) {
      const bearing = Math.atan2(shard.x + 0.5 - camera.x, -(shard.z + 0.5 - camera.z));
      let relative = bearing - camera.yaw;
      while (relative > Math.PI) relative -= Math.PI * 2;
      while (relative < -Math.PI) relative += Math.PI * 2;
      el.compass.style.transform = `rotate(${relative.toFixed(3)}rad)`;
      setNumber('near', el.near, `${Math.round(shard.dist)}m to shard`);
    } else {
      setNumber('near', el.near, 'all shards taken');
    }
  }

  /** Draw the hotbar swatch colours once, so a screenshot is faithful even before any frame runs. */
  el.hotbar.style.fontFamily = FONT_MONO;

  return { update, toast, clearToasts, formatTime };
}
