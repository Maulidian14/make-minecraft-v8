// The rules of a run: the hollow, the explorer, the pack, the flux that holds you to the ceiling, the
// shards, the score, and the win (every shard) or the loss (the void). One step advances the explorer,
// the ash, the flux and the mining and building the mouse asked for.
import {
  AIR, BEACON, BLOCKS, FLIP, FLUX, FOG, HOTBAR, LEAF, PACK_MAX, PLAYER, SCORE, SAVE_KEY, SHARD, SHARDS, START_PACK, WORLD,
} from './config.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';
import { hexToRgb } from './fx.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(SAVE_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(value) {
  try {
    window.localStorage.setItem(SAVE_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

export function createGame(fx) {
  const world = createWorld();
  const player = createPlayer(world);
  const camera = { x: 48, y: 34, z: 48, yaw: 0, pitch: 0 };
  const events = [];
  const run = {
    mode: MODE_TITLE,
    seed: 0,
    time: 0,
    shards: 0,
    score: 0,
    bonus: 0,
    flux: FLUX.max,
    inverted: false,
    slot: 0,
    pack: { ...START_PACK },
    placed: 0,
    dug: 0,
    message: '',
    aim: null,
    best: readBest(),
    roll: 0,
    flash: 0,
  };
  let mineTimer = 0;
  let placeTimer = 0;
  let warnTimer = 0;

  const emit = (type, data = {}) => events.push({ type, ...data });

  function takeEvents() {
    return events.splice(0, events.length);
  }

  function updateCamera() {
    if (run.mode === MODE_TITLE) return;
    const eye = player.eye();
    camera.x = eye.x;
    camera.y = eye.y;
    camera.z = eye.z;
    camera.yaw = player.body.yaw;
    camera.pitch = player.body.pitch;
    camera.roll = run.roll;
  }

  /** Where the beacon's light sits: the middle of its cage, above the lattice. */
  function beaconLight() {
    const beacon = world.worldState.sites?.beacon;
    if (!beacon) return null;
    return { x: beacon.x + 0.5, y: beacon.y + BEACON.height + 4, z: beacon.z + 0.5 };
  }

  /** The goal's state: n lit segments in the lattice and a glow around the cage that grows with them. */
  function updateGoal() {
    world.setBeaconProgress(run.shards);
    fx.setGoal(beaconLight(), run.shards);
  }

  function titlePose(time) {
    const angle = 2.4 + time * 0.05;
    const radius = 29;
    camera.x = 48 + Math.cos(angle) * radius;
    camera.z = 48 + Math.sin(angle) * radius;
    camera.y = 33 + Math.sin(time * 0.22) * 1.4;
    const dx = 48 - camera.x;
    const dy = 25.5 - camera.y;
    const dz = 48 - camera.z;
    camera.yaw = Math.atan2(dx, -dz);
    camera.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    camera.roll = 0;
  }

  function begin(seed) {
    world.generate(seed);
    player.spawn(world.spawnPoint());
    player.body.yaw = -Math.PI / 2;
    player.body.pitch = 0.12;
    Object.assign(run, {
      mode: MODE_PLAY,
      seed,
      time: 0,
      shards: 0,
      score: 0,
      bonus: 0,
      flux: FLUX.max,
      inverted: false,
      slot: 0,
      pack: { ...START_PACK },
      placed: 0,
      dug: 0,
      message: '',
      aim: null,
      roll: 0,
      flash: 0,
    });
    mineTimer = 0;
    placeTimer = 0;
    warnTimer = 0;
    fx.clear();
    fx.setBeacons(world.worldState.shards);
    fx.setLightPools(world.worldState.sites?.crystals ?? []);
    updateGoal();
    updateCamera();
    emit('sound', { name: 'click' });
    emit('toast', { text: 'Light the beacon: twelve shards, six in the floor and six in the ceiling', kind: 'info', life: 4.2 });
  }

  function enterTitle() {
    run.mode = MODE_TITLE;
    run.best = readBest();
    titlePose(0);
  }

  function flipGravity(auto) {
    const body = player.body;
    if (!auto) {
      if (body.gravityDir < 0 && run.flux < FLUX.minToFlip) {
        if (warnTimer <= 0) {
          emit('sound', { name: 'deny' });
          emit('toast', { text: 'Flux too low to flip', kind: 'warn' });
          warnTimer = 1;
        }
        return false;
      }
      if (body.gravityDir < 0) run.flux = Math.max(0, run.flux - FLUX.flipCost);
    }
    player.flip();
    body.vy = body.gravityDir * 2.6;
    run.inverted = body.gravityDir > 0;
    run.roll = (run.inverted ? 1 : -1) * FLIP.roll;
    run.flash = 1;
    const eye = player.eye();
    fx.flipBurst(eye.x, eye.y - 0.9, eye.z, run.inverted);
    emit('sound', { name: run.inverted ? 'flip' : 'unflip' });
    if (run.inverted) emit('toast', { text: 'Gravity inverted — walk the ceiling', kind: 'flip' });
    else if (auto) emit('toast', { text: 'Flux spent — the hollow lets go', kind: 'warn' });
    else emit('toast', { text: 'Gravity restored', kind: 'info' });
    return true;
  }

  function updateAim() {
    if (run.mode !== MODE_PLAY) {
      run.aim = null;
      return;
    }
    const eye = player.eye();
    const dir = player.look();
    run.aim = world.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, PLAYER.reach);
  }

  function targetCell() {
    const aim = run.aim;
    if (!aim) return null;
    const x = aim.x + aim.nx;
    const y = aim.y + aim.ny;
    const z = aim.z + aim.nz;
    if (world.get(x, y, z) !== AIR) return null;
    if (player.overlapsBlock(x, y, z)) return null;
    if (!player.reaches(x, y, z)) return null;
    return { x, y, z };
  }

  function mine() {
    const aim = run.aim;
    if (!aim) return;
    const id = world.dig(aim.x, aim.y, aim.z);
    if (id === AIR) return;
    run.dug += 1;
    const block = BLOCKS[id];
    fx.breakBlock(aim.x, aim.y, aim.z, hexToRgb(block.swatch));
    if (id === SHARD) {
      const points = run.inverted ? SCORE.ceilingShard : SCORE.floorShard;
      run.shards += 1;
      run.score += points;
      run.flux = Math.min(FLUX.max, run.flux + FLUX.shardGain);
      fx.shardBurst(aim.x, aim.y, aim.z);
      fx.setBeacons(world.worldState.shards.filter((s) => world.get(s.x, s.y, s.z) === SHARD));
      updateGoal();
      emit('sound', { name: 'shard' });
      emit('toast', { text: `${run.inverted ? 'Ceiling shard' : 'Shard'} +${points}   ${run.shards}/${SHARDS}`, kind: 'shard' });
      if (run.shards >= SHARDS) win();
      return;
    }
    if (block.drop && run.pack[block.drop] !== undefined) run.pack[block.drop] = Math.min(PACK_MAX, run.pack[block.drop] + 1);
    emit('sound', { name: 'dig' });
  }

  function build() {
    const cell = targetCell();
    if (!cell) return;
    const id = HOTBAR[run.slot];
    if ((run.pack[id] ?? 0) <= 0) {
      if (warnTimer <= 0) {
        emit('sound', { name: 'deny' });
        emit('toast', { text: `No ${BLOCKS[id].name.toLowerCase()} in the pack`, kind: 'warn' });
        warnTimer = 1;
      }
      return;
    }
    if (!world.place(cell.x, cell.y, cell.z, id)) return;
    run.pack[id] -= 1;
    run.placed += 1;
    fx.placeBlock(cell.x, cell.y, cell.z, hexToRgb(BLOCKS[id].swatch));
    emit('sound', { name: 'place' });
  }

  function win() {
    run.mode = MODE_WON;
    run.bonus = Math.max(0, SCORE.winBase - Math.floor(run.time) * SCORE.winPerSecond);
    run.score += run.bonus;
    run.message = 'Every shard is yours';
    if (run.score > run.best) {
      run.best = run.score;
      writeBest(run.best);
    }
    emit('sound', { name: 'won' });
  }

  function lose(message) {
    if (run.mode !== MODE_PLAY) return;
    run.mode = MODE_LOST;
    run.message = message;
    if (run.score > run.best) {
      run.best = run.score;
      writeBest(run.best);
    }
    emit('sound', { name: 'lost' });
  }

  /** One fixed step of play. `controls` is the input frame plus the look already applied. */
  function step(dt, controls) {
    if (run.mode !== MODE_PLAY) return;
    run.time += dt;
    if (warnTimer > 0) warnTimer -= dt;
    run.roll *= Math.exp(-dt / (FLIP.settle * 0.34));
    run.flash = Math.max(0, run.flash - dt / FLIP.flash);

    if (controls.flip) flipGravity(false);

    const body = player.body;
    if (body.gravityDir > 0) {
      run.flux -= FLUX.drain * dt;
      if (run.flux <= 0) {
        run.flux = 0;
        flipGravity(true);
      }
    } else {
      run.flux = Math.min(FLUX.max, run.flux + FLUX.recharge * dt);
    }

    player.update(dt, controls);
    world.settle(dt, body.gravityDir);
    run.inverted = body.gravityDir > 0;

    if (controls.slot >= 0 && controls.slot < HOTBAR.length) {
      run.slot = controls.slot;
      emit('sound', { name: 'click' });
    }
    if (controls.wheel !== 0) run.slot = (run.slot + (controls.wheel > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;

    updateAim();
    mineTimer -= dt;
    placeTimer -= dt;
    if (controls.dig && mineTimer <= 0) {
      mine();
      mineTimer = 0.17;
    }
    if (controls.place && placeTimer <= 0) {
      build();
      placeTimer = 0.2;
    }
    // A dug or placed block changes what is under the crosshair: re-read the ray before painting.
    if ((controls.dig && mineTimer > 0) || (controls.place && placeTimer > 0)) updateAim();

    if (body.y < -6 || body.y > WORLD.y + 2) lose('The void swallowed you');
    updateCamera();
  }

  /** What the renderer outlines: the block under the crosshair and where a block would land. */
  function selection() {
    if (run.mode !== MODE_PLAY || !run.aim) return null;
    return {
      hit: { x: run.aim.x, y: run.aim.y, z: run.aim.z },
      ghost: targetCell(),
    };
  }

  world.generate(WORLD.seed);
  player.spawn(world.spawnPoint());
  world.setBeaconProgress(0);
  fx.setBeacons(world.worldState.shards);
  fx.setLightPools(world.worldState.sites?.crystals ?? []);
  fx.setGoal(beaconLight(), 0);
  enterTitle();

  return {
    world,
    player,
    run,
    camera,
    fog: FOG.floor,
    begin,
    enterTitle,
    step,
    updateAim,
    selection,
    mine,
    build,
    flipGravity,
    titlePose,
    lose,
    updateCamera,
    updateGoal,
    beaconLight,
    takeEvents,
  };
}
