// The scenes behind ?shot=title|world|build|flip. Each plays the real rules from a fixed seed: the
// explorer settles under gravity, blocks go through the same world and pack calls the mouse uses,
// and the inversion is the game's own flip. Camera, clock and particle dice are fixed, so every run
// paints the same four posters.
import { AIR, AMETHYST, ASH, BLOCKS, DIRT, FOG, GRASS, LEAF, MOSS, PLAYER, RIME, STONE, VINE, WOOD, WORLD } from './config.js';
import { hexToRgb } from './fx.js';
import { MODE_PLAY } from './game.js';

const STEP = 1 / 60;

/** Cover framing: from just off the spur's tip, the beacon sits on the left third, the pine trunk on
 * the right edge, and the tilt leaves the far ceiling across the top of the frame. */
const COVER = { aim: 27, yaw: -0.19, pitch: -0.19, x: 95.5, y: 34, z: 58 };
/** Build framing: the stair climbs six steps from a bench across the hollow, and the camera sits
 * behind the ghost at its own height so the ceiling shard stays inside the top of the frame. */
const BUILD = {
  back: 6,
  side: 2.5,
  up: -1,
  steps: 6,
  reach: 42,
  benches: [[0, -40], [-28, -31], [-40, -8], [-36, 12], [-14, 34]],
};
/** Flip framing: a few degrees off the axis, tilted down so the abyss reads under the ceiling. */
const FLIP = { yaw: 0.1, pitch: -0.1, roll: -0.07 };
/** Title framing: a low wide view with the beacon near the middle of the hollow. */
const TITLE = { yaw: -0.34, pitch: 0.16 };

function control(over) {
  return {
    forward: 0, strafe: 0, jump: false, sprint: false, dig: false, place: false,
    flip: false, slot: -1, wheel: 0, actions: 0, dx: 0, dy: 0, ...over,
  };
}

/** Hold still for `seconds` of real play, so the body lands where physics puts it. */
function settle(game, seconds) {
  const controls = control();
  for (let t = 0; t < seconds; t += STEP) game.step(STEP, controls);
}

/** Point a camera at a world position. */
function aim(camera, target) {
  const dx = target.x - camera.x;
  const dy = target.y - camera.y;
  const dz = target.z - camera.z;
  camera.yaw = Math.atan2(dx, -dz);
  camera.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

function placeCamera(game, x, y, z, target, offset = {}) {
  const camera = game.camera;
  camera.x = x;
  camera.y = y;
  camera.z = z;
  camera.roll = offset.roll ?? 0;
  aim(camera, target);
  camera.yaw += offset.yaw ?? 0;
  camera.pitch += offset.pitch ?? 0;
}

/** A column on the ceiling island's underside with clear air beneath it. */
function findCeilingSpot(world, hintX, hintZ, air = 2) {
  const WX = world.width;
  for (let radius = 0; radius < 26; radius += 1) {
    for (let step = 0; step < 20; step += 1) {
      const angle = (step / 20) * Math.PI * 2;
      const x = Math.round(hintX + Math.cos(angle) * radius);
      const z = Math.round(hintZ + Math.sin(angle) * radius);
      const under = world.worldState.ceilY[z * WX + x];
      if (!under || world.get(x, under, z) !== MOSS) continue;
      let clear = true;
      for (let d = 1; d <= air; d += 1) if (world.get(x, under - d, z) !== AIR) clear = false;
      if (clear) return { x, y: under, z };
    }
  }
  return null;
}

/** Clear hanging foliage in a tube between two points, so a sightline reaches its landmark.
 * Blocks closer than `near` to the first point are left alone: foreground framing stays put. */
function openWindow(world, from, to, radius, near = 0) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)));
  const r2 = radius * radius;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const cx = from.x + (to.x - from.x) * t;
    const cy = from.y + (to.y - from.y) * t;
    const cz = from.z + (to.z - from.z) * t;
    for (let dy = -Math.floor(radius); dy <= Math.ceil(radius); dy += 1) {
      for (let dz = -Math.floor(radius); dz <= Math.ceil(radius); dz += 1) {
        for (let dx = -Math.floor(radius); dx <= Math.ceil(radius); dx += 1) {
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          const x = Math.round(cx + dx);
          const y = Math.round(cy + dy);
          const z = Math.round(cz + dz);
          if (near > 0 && Math.hypot(x - from.x, y - from.y, z - from.z) < near) continue;
          const id = world.get(x, y, z);
          if (id === WOOD || id === LEAF || id === VINE || id === RIME) world.set(x, y, z, AIR);
        }
      }
    }
  }
}

function standOnCeiling(game, spot) {
  const body = game.player.body;
  game.player.teleport(spot.x + 0.19, spot.y - PLAYER.height - 0.04, spot.z + 0.19);
  body.gravityDir = 1;
  body.onGround = false;
  body.vy = 0;
  settle(game, 0.6);
}

function sceneWorld(game) {
  game.begin(WORLD.seed);
  settle(game, 0.6);
  const sites = game.world.worldState.sites;
  const beacon = sites.beacon;
  const spur = sites.spur;
  const eye = spur ? { x: COVER.x, y: Math.max(COVER.y, spur.y + 1.6), z: COVER.z } : { x: 78, y: 32, z: 56 };
  const cage = { x: beacon.x + 0.5, y: beacon.y + COVER.aim, z: beacon.z + 0.5 };
  // The canopy parts along the line of sight, so the cage is never a gold column behind leaves.
  openWindow(game.world, { x: eye.x, y: eye.y - 1, z: eye.z }, cage, 3, 9);
  placeCamera(game, eye.x, eye.y, eye.z, cage, COVER);
  game.fog = FOG.floor;
  game.run.time = 158;
  game.run.shards = 7;
  game.run.score = 1900;
  game.run.flux = 63;
  game.run.dug = 34;
  game.run.placed = 21;
  game.run.pack = { ...game.run.pack, [DIRT]: 12, [STONE]: 6, [WOOD]: 4, [ASH]: 5 };
  game.updateGoal();
  return { time: 9, toasts: [] };
}

function sceneBuild(game, fx) {
  game.begin(7717);
  settle(game, 0.6);
  const world = game.world;
  // The ceiling cell the stair climbs toward; a seed without one falls back above the middle.
  const shard = world.worldState.heroShard ?? {
    x: Math.round(world.width / 2) + 8,
    y: 42,
    z: Math.round(world.depth / 2) + 3,
  };
  const WX = world.width;
  const ground = (x, z) => world.worldState.floorY[z * WX + x];

  // A rising diagonal aimed at the hero ceiling shard: the reason to build is the thing above it.
  // The bench sits across the hollow so the shard stays low enough to share the frame with the
  // staircase, and the rock under it is cleared into a clean bench before the first block.
  let bench = null;
  for (const [ox, oz] of BUILD.benches) {
    const bx = Math.round(shard.x + ox);
    const bz = Math.round(shard.z + oz);
    const by = ground(bx, bz);
    if (by < 16 || Math.hypot(ox, oz) < 30) continue;
    bench = { x: bx, z: bz, y: by };
    break;
  }
  const base = bench ?? { x: shard.x, z: shard.z - BUILD.reach, y: ground(shard.x, shard.z - BUILD.reach) || WORLD.floorSurface };
  const baseX = base.x;
  const baseZ = base.z;
  const run = { x: shard.x - baseX, z: shard.z - baseZ };
  const span = Math.hypot(run.x, run.z) || 1;
  const dir = { x: run.x / span, z: run.z / span };
  const baseY = base.y;

  // Level the bench the stair is built on and push the canopy back, so nothing crowds the blocks.
  for (let dz = -16; dz <= 16; dz += 1) {
    for (let dx = -16; dx <= 16; dx += 1) {
      const r2 = dx * dx + dz * dz;
      if (r2 > 256) continue;
      const x = baseX + dx;
      const z = baseZ + dz;
      const top = ground(x, z);
      if (!top) continue;
      for (let y = top + 1; y <= top + 18; y += 1) {
        const id = world.get(x, y, z);
        if (r2 <= 100 || id === WOOD || id === LEAF || id === VINE || id === RIME) world.set(x, y, z, AIR);
      }
      if (r2 > 100) continue;
      world.set(x, baseY, z, GRASS);
      world.worldState.floorY[z * WX + x] = baseY;
    }
  }

  // Whole-block steps, so six placements draw one clean diagonal instead of a stack.
  let stepX = Math.round(dir.x);
  let stepZ = Math.round(dir.z);
  if (stepX === 0 && stepZ === 0) stepX = 1;
  // A window through the hanging canopy, so the shard the stair climbs toward is never behind a tree.
  for (let t = 0; t <= 1; t += 0.04) {
    const x = Math.round(baseX + (shard.x - baseX) * t);
    const z = Math.round(baseZ + (shard.z - baseZ) * t);
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let y = baseY + 8; y <= baseY + 34; y += 1) {
          const id = world.get(x + dx, y, z + dz);
          if (id === RIME || id === LEAF || id === VINE) world.set(x + dx, y, z + dz, AIR);
        }
      }
    }
  }

  const side = { x: -stepZ, z: stepX };
  for (let i = 0; i <= BUILD.steps + 1; i += 1) {
    const x = baseX + stepX * i;
    const z = baseZ + stepZ * i;
    for (let y = baseY + 1; y <= baseY + i + 1; y += 1) world.set(x, y, z, AIR);
  }
  const materials = [STONE, STONE, WOOD, WOOD, AMETHYST, STONE];
  const placed = [];
  game.run.placed = 7 - BUILD.steps;
  for (let i = 1; i <= BUILD.steps; i += 1) {
    const x = baseX + stepX * i;
    const z = baseZ + stepZ * i;
    const y = baseY + i;
    // The material run repeats if the stair is ever made longer than the palette of blocks.
    const id = materials[(i - 1) % materials.length];
    if (!world.place(x, y, z, id)) continue;
    game.run.placed += 1;
    placed.push({ x, y, z });
    fx.placeBlock(x, y, z, hexToRgb(BLOCKS[id].swatch));
  }

  // The next block goes against the top step's leading face: the same click that keeps climbing.
  const last = placed[placed.length - 1] ?? { x: baseX, y: baseY + 1, z: baseZ };
  const ghost = { x: last.x + stepX, y: last.y, z: last.z + stepZ };
  world.set(ghost.x, ghost.y, ghost.z, AIR);
  // The body stands behind the ghost so the placement is in reach, but the shot's camera is free.
  game.player.teleport(ghost.x + 0.5 - stepX * 2.5, ghost.y + 0.5 - PLAYER.eye, ghost.z + 0.5 - stepZ * 2.5);
  game.player.body.gravityDir = -1;
  game.run.mode = MODE_PLAY;
  game.run.aim = { x: last.x, y: last.y, z: last.z, nx: stepX, ny: 0, nz: stepZ };
  game.run.slot = 1;

  const target = { x: ghost.x + 0.5, y: ghost.y + 0.5, z: ghost.z + 0.5 };
  const axis = { x: stepX, z: stepZ };
  const axisLength = Math.hypot(axis.x, axis.z) || 1;
  placeCamera(
    game,
    target.x - (axis.x / axisLength) * BUILD.back + side.x * BUILD.side,
    target.y + BUILD.up,
    target.z - (axis.z / axisLength) * BUILD.back + side.z * BUILD.side,
    target,
  );
  game.fog = FOG.floor;
  game.run.time = 47;
  game.run.score = 640;
  game.run.shards = 3;
  game.run.flux = 78;
  game.run.dug = 21;
  game.run.pack = { ...game.run.pack, [DIRT]: 15, [STONE]: 4, [WOOD]: 5, [ASH]: 4 };
  game.updateGoal();
  fx.update(0.07, -1);
  return {
    time: 11,
    toasts: [{ text: 'Block placed   ·   7 built', kind: 'info', life: 30 }],
  };
}

function sceneFlip(game, fx) {
  game.begin(5501);
  settle(game, 0.6);
  const sites = game.world.worldState.sites;
  const beacon = sites.beacon;
  const spot = findCeilingSpot(game.world, beacon.x + 34, beacon.z + 2, 3)
    ?? findCeilingSpot(game.world, beacon.x + 26, beacon.z - 6, 3);
  game.flipGravity(false);
  if (spot) standOnCeiling(game, spot);
  // Step out of the canopy the player landed in: its vines still hang in the rest of the frame.
  if (spot) openWindow(game.world, { x: spot.x, y: spot.y - 3, z: spot.z }, { x: spot.x, y: spot.y - 6, z: spot.z }, 5.5);

  const body = game.player.body;
  const eye = game.player.eye();
  const camera = { x: eye.x, y: eye.y, z: eye.z, roll: 0 };
  aim(camera, { x: beacon.x + 0.5, y: beacon.y + 24, z: beacon.z + 0.5 });
  camera.yaw += FLIP.yaw;
  camera.pitch += FLIP.pitch;
  camera.roll = FLIP.roll;
  Object.assign(game.camera, camera);
  // The burst is thrown a few blocks out in front, where the frame can hold all of it.
  const forwardX = Math.sin(camera.yaw) * Math.cos(camera.pitch);
  const forwardY = Math.sin(camera.pitch);
  const forwardZ = -Math.cos(camera.yaw) * Math.cos(camera.pitch);
  const burst = { x: camera.x + forwardX * 10, y: camera.y + forwardY * 10, z: camera.z + forwardZ * 10 };
  fx.flipBurst(burst.x, burst.y, burst.z, true);

  game.fog = FOG.ceiling;
  game.run.inverted = true;
  game.run.roll = FLIP.roll;
  game.run.flash = 0;
  game.run.flux = 35;
  game.run.time = 122;
  game.run.shards = 5;
  game.run.score = 1300;
  game.run.dug = 9;
  game.run.placed = 2;
  game.run.pack = { ...game.run.pack, [DIRT]: 12, [STONE]: 9, [WOOD]: 5, [ASH]: 4 };
  body.gravityDir = 1;
  game.updateGoal();
  fx.update(0.05, 1);
  return {
    time: 10,
    toasts: [{ text: 'Ceiling shard +200   ·   5/12', kind: 'shard', life: 30 }],
  };
}

function sceneTitle(game) {
  game.enterTitle();
  const sites = game.world.worldState.sites;
  const beacon = sites.beacon;
  const eye = { x: beacon.x + 22, y: beacon.y + 17, z: beacon.z + 30 };
  const target = { x: beacon.x + 0.5, y: beacon.y + 20, z: beacon.z + 0.5 };
  openWindow(game.world, eye, target, 4);
  openWindow(game.world, eye, eye, 9);
  placeCamera(game, eye.x, eye.y, eye.z, target, TITLE);
  game.fog = FOG.title;
  return { time: 7, toasts: [] };
}

/**
 * Put `game` in the named screenshot scene. Unknown names fall back to the title. The frame is
 * deterministic: the same seed, the same camera and the same calls always paint the same picture.
 */
export function stageShot(name, game, fx) {
  if (name === 'world') return sceneWorld(game);
  if (name === 'build') return sceneBuild(game, fx);
  if (name === 'flip') return sceneFlip(game, fx);
  return sceneTitle(game);
}
