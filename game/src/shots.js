// The scenes behind ?shot=title|world|build|flip. Each one plays the real rules from a fixed seed:
// the explorer settles under gravity, blocks are dug and built through the same world and pack calls
// the mouse uses, and the inversion is the game's own flip. Same seed, same frame, every run.
import { AIR, ASH, BLOCKS, DIRT, MOSS, PLAYER, SHARD, STONE, WOOD } from './config.js';
import { hexToRgb } from './fx.js';

const STEP = 1 / 60;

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

/** A column on the ceiling island's underside with two blocks of clear air beneath it. */
function findCeilingSpot(world, hintX, hintZ) {
  const WX = world.width;
  for (let radius = 0; radius < 24; radius += 1) {
    for (let step = 0; step < 16; step += 1) {
      const angle = (step / 16) * Math.PI * 2;
      const x = Math.round(hintX + Math.cos(angle) * radius);
      const z = Math.round(hintZ + Math.sin(angle) * radius);
      const under = world.worldState.ceilY[z * WX + x];
      if (!under) continue;
      if (world.get(x, under, z) !== MOSS) continue;
      if (world.get(x, under - 1, z) !== AIR || world.get(x, under - 2, z) !== AIR) continue;
      return { x, y: under, z };
    }
  }
  return null;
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
  game.begin(20261129);
  settle(game, 0.7);
  const body = game.player.body;
  body.yaw = -0.5;
  body.pitch = 0.27;
  game.updateCamera();
  game.run.time = 96;
  game.run.shards = 4;
  game.run.score = 500;
  game.run.flux = 84;
  game.run.dug = 18;
  game.run.placed = 6;
  game.run.pack = { ...game.run.pack, [DIRT]: 14, [STONE]: 9, [WOOD]: 5, [ASH]: 3 };
  return { toasts: [{ text: 'Nine shards left in the hollow', kind: 'info', life: 30 }] };
}

function sceneBuild(game, fx) {
  game.begin(7717);
  settle(game, 0.7);
  const body = game.player.body;
  const yaw = 0.3;
  body.yaw = yaw;
  const forward = { x: Math.sin(yaw), z: -Math.cos(yaw) };
  const right = { x: Math.cos(yaw), z: Math.sin(yaw) };
  const ground = Math.round(body.y) - 1;
  const baseX = Math.floor(body.x + 0.31 + forward.x * 3.6);
  const baseZ = Math.floor(body.z + 0.31 + forward.z * 3.6);

  // A little gate rebuilt in the clearing: three stone columns, two courses, a timber cap.
  const built = [];
  for (let i = -1; i <= 1; i += 1) {
    const x = baseX + Math.round(right.x * i);
    const z = baseZ + Math.round(right.z * i);
    for (let course = 1; course <= 2; course += 1) built.push([x, ground + course, z, STONE]);
  }
  built.push([baseX, ground + 3, baseZ, WOOD]);
  for (const [x, y, z, id] of built) {
    if (!game.world.place(x, y, z, id)) continue;
    game.run.placed += 1;
    fx.placeBlock(x, y, z, hexToRgb(BLOCKS[id].swatch));
  }

  // A pit dug beside it, with its chips still in the air.
  const pitX = baseX + Math.round(right.x * 2);
  const pitZ = baseZ + Math.round(right.z * 2);
  for (let d = 0; d < 2; d += 1) {
    const id = game.world.dig(pitX, ground - d, pitZ);
    if (id === AIR) continue;
    game.run.dug += 1;
    fx.breakBlock(pitX, ground - d, pitZ, hexToRgb(BLOCKS[id].swatch));
  }

  game.player.lookAt({ x: baseX + 0.5, y: ground + 2.2, z: baseZ + 0.5 });
  game.updateCamera();
  game.updateAim();
  game.run.slot = 1;
  game.run.pack = { ...game.run.pack, [DIRT]: 15, [STONE]: 4, [WOOD]: 5, [ASH]: 4 };
  game.run.time = 47;
  game.run.score = 300;
  game.run.shards = 3;
  game.run.flux = 76;
  fx.update(0.07, -1);
  return {
    toasts: [
      { text: '+1 Grey rock   ·   21 dug', kind: 'info', life: 30 },
      { text: 'Built 7 blocks', kind: 'info', life: 30 },
    ],
  };
}

function sceneFlip(game, fx) {
  game.begin(5501);
  settle(game, 0.7);
  const spot = findCeilingSpot(game.world, 82, 40) ?? findCeilingSpot(game.world, 54, 44);
  game.flipGravity(false);
  if (spot) standOnCeiling(game, spot);

  // Two blocks set against the ceiling beside the explorer: building works upside down too.
  const body = game.player.body;
  const ledge = Math.round(body.x) + 1;
  for (let i = 0; i < 2; i += 1) {
    const z = Math.round(body.z) + i;
    if (game.world.place(ledge, Math.round(body.y + PLAYER.height) - 1, z, STONE)) {
      fx.placeBlock(ledge, Math.round(body.y + PLAYER.height) - 1, z, hexToRgb(BLOCKS[STONE].swatch));
    }
  }

  // Look across the hollow: the ceiling overhead, the floor island far below.
  game.player.lookAt({ x: 54, y: 33, z: 44 });
  game.updateCamera();
  game.updateAim();
  game.run.inverted = true;
  game.run.flux = 58;
  game.run.time = 128;
  game.run.shards = 5;
  game.run.score = 900;
  game.run.dug = 9;
  game.run.placed = 2;
  game.run.pack = { ...game.run.pack, [DIRT]: 12, [STONE]: 9, [WOOD]: 5, [ASH]: 4 };
  fx.update(0.05, 1);
  return {
    toasts: [
      { text: 'Ceiling shard +200   ·   5/12', kind: 'shard', life: 30 },
      { text: 'Gravity inverted — walk the ceiling', kind: 'flip', life: 30 },
    ],
  };
}

/**
 * Put `game` in the named screenshot scene. Unknown names fall back to the title. The frame is
 * deterministic: the same seed and the same calls always paint the same picture.
 */
export function stageShot(name, game, fx) {
  if (name === 'world') return sceneWorld(game);
  if (name === 'build') return sceneBuild(game, fx);
  if (name === 'flip') return sceneFlip(game, fx);
  game.enterTitle();
  game.titlePose(6.5);
  return { toasts: [] };
}
