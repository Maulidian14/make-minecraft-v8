// The block grid of a hollow: a floor island with its own underside, a ceiling island hanging
// above it, floating islets between them, trees on both surfaces, buried and hanging lumen shards,
// and pockets of ash. Reads, writes, digs, places, the voxel ray under the crosshair, the twist's
// gravity-driven ash, and the chunk list the mesher rebuilds.
import {
  AIR, ASH, BLOCKS, DEEP, DIRT, GRASS, LEAF, MOSS, SHARD, SHARDS, STONE, WOOD, WORLD,
} from './config.js';
import { createNoise, createRandom } from './random.js';

export function createWorld() {
  const WX = WORLD.x;
  const WY = WORLD.y;
  const WZ = WORLD.z;
  const CH = WORLD.chunk;
  const data = new Uint8Array(WX * WY * WZ);
  const chunksX = Math.ceil(WX / CH);
  const chunksZ = Math.ceil(WZ / CH);

  const state = {
    seed: 0,
    floorY: new Int16Array(WX * WZ),
    ceilY: new Int16Array(WX * WZ),
    shards: [],
    ash: new Set(),
  };
  const dirty = new Set();
  let settleClock = 0;

  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WX && y < WY && z < WZ;
  const index = (x, y, z) => (y * WZ + z) * WX + x;
  const get = (x, y, z) => (inside(x, y, z) ? data[index(x, y, z)] : AIR);
  const solidAt = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  function markDirty(x, z) {
    const cx = x >> 4;
    const cz = z >> 4;
    dirty.add(cz * chunksX + cx);
    if (x % CH === 0 && cx > 0) dirty.add(cz * chunksX + cx - 1);
    if (x % CH === CH - 1 && cx < chunksX - 1) dirty.add(cz * chunksX + cx + 1);
    if (z % CH === 0 && cz > 0) dirty.add((cz - 1) * chunksX + cx);
    if (z % CH === CH - 1 && cz < chunksZ - 1) dirty.add((cz + 1) * chunksX + cx);
  }

  function set(x, y, z, id) {
    if (!inside(x, y, z)) return;
    const i = index(x, y, z);
    if (data[i] === id) return;
    if (data[i] === ASH) state.ash.delete(i);
    data[i] = id;
    if (id === ASH) state.ash.add(i);
    markDirty(x, z);
  }

  /** The top of the floor island in column (x, z), or -1 where the hollow opens to the void. */
  function floorTop(x, z) {
    for (let y = 38; y >= 0; y -= 1) if (solidAt(x, y, z)) return y;
    return -1;
  }

  /** The lowest block of the ceiling island in column (x, z), or -1 where the sky is open. */
  function ceilingBottom(x, z) {
    for (let y = 40; y < WY; y += 1) if (solidAt(x, y, z)) return y;
    return -1;
  }

  function plantTree(x, groundY, z, dir, random) {
    const height = 4 + Math.floor(random() * 3);
    for (let i = 1; i <= height; i += 1) if (get(x, groundY + dir * i, z) !== AIR) return false;
    for (let i = 1; i <= height; i += 1) set(x, groundY + dir * i, z, WOOD);
    const tip = groundY + dir * (height + 1);
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const d2 = dx * dx + dy * dy * 1.15 + dz * dz;
          if (d2 > 6.4) continue;
          if (d2 > 4.2 && random() < 0.42) continue;
          if (get(x + dx, tip + dy, z + dz) === AIR) set(x + dx, tip + dy, z + dz, LEAF);
        }
      }
    }
    return true;
  }

  /** Turn one cell into a shard. The caller has already made sure the cell is the right kind. */
  function addShard(x, y, z) {
    if (get(x, y, z) === SHARD) return false;
    set(x, y, z, SHARD);
    state.shards.push({ x, y, z });
    return true;
  }

  function generate(seed) {
    data.fill(AIR);
    dirty.clear();
    state.shards.length = 0;
    state.ash.clear();
    state.seed = seed;
    state.floorY.fill(0);
    state.ceilY.fill(0);
    const random = createRandom(seed);
    const { fbm } = createNoise(seed);
    const cx = WX / 2;
    const cz = WZ / 2;

    // The floor island: a dome of rock with a grassy top and a ragged underside hanging into the void.
    for (let x = 0; x < WX; x += 1) {
      for (let z = 0; z < WZ; z += 1) {
        const dx = (x - cx) / 41;
        const dz = (z - cz) / 41;
        const rim = Math.sqrt(dx * dx + dz * dz) + fbm(x * 0.03 + 4.1, z * 0.03 - 2.7) * 0.13 + fbm(x * 0.1, z * 0.1) * 0.035;
        if (rim > 1) continue;
        const edge = 1 - rim;
        const surface = Math.round(WORLD.floorSurface + fbm(x * 0.045 + 11.3, z * 0.045 + 29.7) * 3.0 + fbm(x * 0.15, z * 0.15) * 0.7);
        const depth = Math.round(3 + edge * edge * 15 + (fbm(x * 0.08 - 8.4, z * 0.08 + 6.2) * 0.5 + 0.5) * 4);
        const bottom = Math.max(1, surface - depth);
        for (let y = bottom; y <= surface; y += 1) {
          const below = surface - y;
          let id = STONE;
          if (below === 0) id = GRASS;
          else if (below <= 2) id = DIRT;
          else if (y < 9) id = DEEP;
          set(x, y, z, id);
        }
        state.floorY[z * WX + x] = surface;
      }
    }

    // The ceiling island: the floor seen in a mirror, its mossy underside the walkable surface.
    const ccx = cx + 6;
    const ccz = cz - 4;
    for (let x = 0; x < WX; x += 1) {
      for (let z = 0; z < WZ; z += 1) {
        const dx = (x - ccx) / 38;
        const dz = (z - ccz) / 38;
        const rim = Math.sqrt(dx * dx + dz * dz) + fbm(x * 0.032 - 6.3, z * 0.032 + 8.1) * 0.11 + fbm(x * 0.11, z * 0.11) * 0.03;
        if (rim > 1) continue;
        const edge = 1 - rim;
        const under = Math.round(WORLD.ceilingUnder + fbm(x * 0.05 + 55.2, z * 0.05 + 31.8) * 2.6);
        const thickness = Math.round(5 + edge * edge * 11 + (fbm(x * 0.075 + 2.2, z * 0.075 - 1.4) * 0.5 + 0.5) * 3);
        for (let y = under; y <= under + thickness; y += 1) {
          const above = y - under;
          let id = STONE;
          if (above === 0) id = MOSS;
          else if (above <= 2) id = DIRT;
          set(x, y, z, id);
        }
        state.ceilY[z * WX + x] = under;
      }
    }

    // Floating islets in the hollow: little hanging islands to hop between, or under.
    for (let i = 0; i < 10; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 9 + random() * 23;
      const ix = Math.round(cx + Math.cos(angle) * radius);
      const iz = Math.round(cz + Math.sin(angle) * radius);
      const iy = 26 + Math.floor(random() * 8);
      const rx = 1.6 + random() * 2.1;
      const ry = 1.0 + random() * 1.3;
      const rz = 1.6 + random() * 2.1;
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dz = -4; dz <= 4; dz += 1) {
          for (let dx = -4; dx <= 4; dx += 1) {
            if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rz * rz) > 1) continue;
            if (get(ix + dx, iy + dy, iz + dz) !== AIR) continue;
            const cap = dy > ry * 0.35;
            set(ix + dx, iy + dy, iz + dz, cap ? MOSS : STONE);
          }
        }
      }
    }

    // A clearing at the middle of the floor so the explorer always starts on open ground.
    const spawnX = Math.round(cx);
    const spawnZ = Math.round(cz);
    const spawnY = state.floorY[spawnZ * WX + spawnX];
    for (let dy = 0; dy <= 4; dy += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) set(spawnX + dx, spawnY + dy, spawnZ + dz, AIR);
      }
    }

    // Trees: growing up from the floor, and hanging down from the ceiling.
    let planted = 0;
    for (let tries = 0; tries < 600 && planted < 16; tries += 1) {
      const x = 8 + Math.floor(random() * (WX - 16));
      const z = 8 + Math.floor(random() * (WZ - 16));
      const top = state.floorY[z * WX + x];
      if (top <= 0 || get(x, top, z) !== GRASS) continue;
      if (Math.abs(x - spawnX) < 6 && Math.abs(z - spawnZ) < 6) continue;
      if (plantTree(x, top, z, 1, random)) planted += 1;
    }
    planted = 0;
    for (let tries = 0; tries < 700 && planted < 12; tries += 1) {
      const x = 8 + Math.floor(random() * (WX - 16));
      const z = 8 + Math.floor(random() * (WZ - 16));
      const under = ceilingBottom(x, z);
      if (under < 0) continue;
      if (Math.abs(x - spawnX) < 7 && Math.abs(z - spawnZ) < 7) continue;
      if (plantTree(x, under, z, -1, random)) planted += 1;
    }

    // Six shards buried in the floor island, six hanging from the ceiling island.
    for (let i = 0; i < SHARDS / 2; i += 1) {
      for (let tries = 0; tries < 300; tries += 1) {
        const x = 10 + Math.floor(random() * (WX - 20));
        const z = 10 + Math.floor(random() * (WZ - 20));
        const top = state.floorY[z * WX + x];
        if (top <= 0) continue;
        const y = top - 2 - Math.floor(random() * 3);
        const id = get(x, y, z);
        if (id !== STONE && id !== DIRT && id !== DEEP) continue;
        if (addShard(x, y, z)) break;
      }
    }
    for (let i = 0; i < SHARDS / 2; i += 1) {
      for (let tries = 0; tries < 300; tries += 1) {
        const x = 10 + Math.floor(random() * (WX - 20));
        const z = 10 + Math.floor(random() * (WZ - 20));
        const under = state.ceilY[z * WX + x];
        if (under <= 0) continue;
        if (get(x, under, z) !== MOSS) continue;
        if (get(x, under - 1, z) !== AIR) continue;
        if (addShard(x, under - 1, z)) break;
      }
    }
    // Whatever the dice did, every hollow holds exactly SHARDS shards.
    for (let x = 2; x < WX - 2 && state.shards.length < SHARDS; x += 3) {
      for (let z = 2; z < WZ - 2 && state.shards.length < SHARDS; z += 3) {
        const under = state.ceilY[z * WX + x];
        if (under > 0 && get(x, under, z) === MOSS && get(x, under - 1, z) === AIR) addShard(x, under - 1, z);
      }
    }
    for (let x = 2; x < WX - 2 && state.shards.length < SHARDS; x += 3) {
      for (let z = 2; z < WZ - 2 && state.shards.length < SHARDS; z += 3) {
        const top = state.floorY[z * WX + x];
        if (top > 4 && get(x, top - 2, z) !== AIR) addShard(x, top - 2, z);
      }
    }

    // Pockets of ash on the floor: they pour toward whatever the gravity calls down.
    for (let patch = 0; patch < 7; patch += 1) {
      const x = 12 + Math.floor(random() * (WX - 24));
      const z = 12 + Math.floor(random() * (WZ - 24));
      if (!state.floorY[z * WX + x]) continue;
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (random() > 0.8) continue;
          const px = x + dx;
          const pz = z + dz;
          const top = state.floorY[pz * WX + px];
          if (top <= 0) continue;
          if (!solidAt(px, top, pz)) continue;
          set(px, top, pz, ASH);
        }
      }
    }

    for (let cz2 = 0; cz2 < chunksZ; cz2 += 1) for (let cx2 = 0; cx2 < chunksX; cx2 += 1) dirty.add(cz2 * chunksX + cx2);
  }

  /** Dig one cell out; returns the block that was there, or AIR when the cell is already empty. */
  function dig(x, y, z) {
    const id = get(x, y, z);
    if (id === AIR) return AIR;
    set(x, y, z, AIR);
    return id;
  }

  /** Put a block in an empty cell; false when the cell is taken or outside the hollow. */
  function place(x, y, z, id) {
    if (!inside(x, y, z) || get(x, y, z) !== AIR) return false;
    set(x, y, z, id);
    return true;
  }

  /** The twist's second half: loose ash pours one block at a time toward gravity (`dir` -1 down, +1 up). */
  function settle(dt, dir) {
    settleClock += dt;
    if (settleClock < 0.1 || state.ash.size === 0) return 0;
    settleClock = 0;
    let fell = 0;
    for (const i of [...state.ash]) {
      const id = data[i];
      if (id !== ASH) {
        state.ash.delete(i);
        continue;
      }
      const x = i % WX;
      const z = Math.floor(i / WX) % WZ;
      const y = Math.floor(i / (WX * WZ));
      const ty = y + dir;
      if (!inside(x, ty, z)) {
        set(x, y, z, AIR);
        state.ash.delete(i);
        continue;
      }
      if (BLOCKS[get(x, ty, z)].solid) continue;
      set(x, y, z, AIR);
      set(x, ty, z, ASH);
      fell += 1;
    }
    return fell;
  }

  const FACES = [
    { n: [1, 0, 0], t: 1 },
    { n: [-1, 0, 0], t: 1 },
    { n: [0, 1, 0], t: 0 },
    { n: [0, -1, 0], t: 2 },
    { n: [0, 0, 1], t: 1 },
    { n: [0, 0, -1], t: 1 },
  ];

  /** The first solid block along a ray, with the face it was entered through, within `reach` blocks. */
  function raycast(ox, oy, oz, dx, dy, dz, reach) {
    const len = Math.hypot(dx, dy, dz) || 1;
    const vx = dx / len;
    const vy = dy / len;
    const vz = dz / len;
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = vx > 0 ? 1 : -1;
    const stepY = vy > 0 ? 1 : -1;
    const stepZ = vz > 0 ? 1 : -1;
    const deltaX = vx === 0 ? Infinity : Math.abs(1 / vx);
    const deltaY = vy === 0 ? Infinity : Math.abs(1 / vy);
    const deltaZ = vz === 0 ? Infinity : Math.abs(1 / vz);
    let maxX = vx === 0 ? Infinity : (vx > 0 ? x + 1 - ox : ox - x) / Math.abs(vx);
    let maxY = vy === 0 ? Infinity : (vy > 0 ? y + 1 - oy : oy - y) / Math.abs(vy);
    let maxZ = vz === 0 ? Infinity : (vz > 0 ? z + 1 - oz : oz - z) / Math.abs(vz);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let travelled = 0;
    for (let guard = 0; guard < 256 && travelled <= reach; guard += 1) {
      const id = get(x, y, z);
      if (BLOCKS[id].solid) return { x, y, z, nx, ny, nz, id, dist: travelled };
      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        travelled = maxX;
        maxX += deltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (maxY < maxZ) {
        y += stepY;
        travelled = maxY;
        maxY += deltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        travelled = maxZ;
        maxZ += deltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  /** The nearest shard block still in the world, for the HUD's compass. */
  function nearestShard(x, y, z) {
    let best = null;
    let bestDist = Infinity;
    for (const shard of state.shards) {
      if (get(shard.x, shard.y, shard.z) !== SHARD) continue;
      const dist = Math.hypot(shard.x + 0.5 - x, shard.y + 0.5 - y, shard.z + 0.5 - z);
      if (dist < bestDist) {
        bestDist = dist;
        best = shard;
      }
    }
    return best ? { ...best, dist: bestDist } : null;
  }

  function spawnPoint() {
    const x = Math.round(WX / 2);
    const z = Math.round(WZ / 2);
    const top = state.floorY[z * WX + x] || floorTop(x, z);
    return { x: x + 0.5, y: top + 1.02, z: z + 0.5 };
  }

  return {
    get, set, dig, place, solid: solidAt, generate, settle, raycast, nearestShard, spawnPoint,
    takeDirty() {
      const keys = [...dirty];
      dirty.clear();
      return keys;
    },
    worldState: state,
    width: WX,
    height: WY,
    depth: WZ,
    chunkSize: CH,
    chunksX,
    chunksZ,
    faces: FACES,
  };
}
