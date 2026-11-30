// The block grid of a hollow: a warm floor island shaped into a valley, a hill and a cliff, a cold
// basalt ceiling island above it, islets between them, trees, the landmarks of landmarks.js, buried
// and hanging shards, and pockets of ash. Reads, writes, digs, places, the voxel ray under the
// crosshair, the gravity-driven ash, and the chunk list the mesher rebuilds.
import {
  AIR, AMETHYST, ASH, BASALT, BEACON_LIT, BEACON_STONE, BLOCKS, DEEP, DIRT, GRASS, LEAF, MOSS, PINE, RIME,
  SHARD, SHARDS, SITES, STONE, WOOD, WORLD,
} from './config.js';
import { createLandmarks } from './landmarks.js';
import { createNoise, createRandom } from './random.js';

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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
    sites: null,
  };
  const dirty = new Set();
  let settleClock = 0;

  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < WX && y < WY && z < WZ;
  const index = (x, y, z) => (y * WZ + z) * WX + x;
  const get = (x, y, z) => (inside(x, y, z) ? data[index(x, y, z)] : AIR);
  const solidAt = (x, y, z) => BLOCKS[get(x, y, z)].solid;

  function markDirty(x, z) {
    // Offsets are derived from the configured chunk size, never from an assumed power of two.
    const cx = Math.floor(x / CH);
    const cz = Math.floor(z / CH);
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

  /**
   * Grow one tree. `kind` is 'pine' (tall and narrow), 'broad' (low and wide) or 'shrub' (a squat
   * clump), `dir` is +1 for a tree standing on the floor and -1 for one hanging from the ceiling.
   */
  function plantTree(x, groundY, z, dir, random, kind = 'broad') {
    // Ceiling trees wear rime, never floor green: the two worlds must not share a colour family.
    const leafBlock = dir < 0 ? RIME : kind === 'pine' ? PINE : LEAF;
    const height = kind === 'pine' ? 8 + Math.floor(random() * 4) : kind === 'shrub' ? 1 : 4 + Math.floor(random() * 3);
    for (let i = 1; i <= height; i += 1) if (get(x, groundY + dir * i, z) !== AIR) return false;
    for (let i = 1; i <= height; i += 1) set(x, groundY + dir * i, z, WOOD);
    const tip = groundY + dir * (height + 1);

    if (kind === 'pine') {
      for (const [dy, radius] of [[0, 2], [1, 2], [2, 1], [3, 1], [4, 0]]) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            if (Math.abs(dx) + Math.abs(dz) > radius) continue;
            if (get(x + dx, tip + dir * dy, z + dz) !== AIR) continue;
            set(x + dx, tip + dir * dy, z + dz, leafBlock);
          }
        }
      }
      return true;
    }

    const radius = kind === 'shrub' ? 1 : 2;
    for (let dy = -1; dy <= (kind === 'shrub' ? 1 : 2); dy += 1) {
      for (let dz = -radius; dz <= radius; dz += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const d2 = dx * dx + dy * dy * 1.15 + dz * dz;
          if (d2 > (kind === 'shrub' ? 2.6 : 6.2)) continue;
          if (d2 > 4.0 && random() < 0.42) continue;
          if (get(x + dx, tip + dir * dy, z + dz) !== AIR) continue;
          set(x + dx, tip + dir * dy, z + dz, leafBlock);
        }
      }
    }
    return true;
  }

  /** Turn one cell into a shard. The caller has already made sure the cell is the right kind. */
  function addShard(x, y, z) {
    if (state.shards.length >= SHARDS || get(x, y, z) === SHARD) return false;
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
    const hillX = cx + 15;
    const hillZ = cz - 13;

    // The floor island: a valley at the spawn, a slope up to a broken rim, a cliff wall on one side
    // and a hill tall enough to sight the beacon from.
    for (let x = 0; x < WX; x += 1) {
      for (let z = 0; z < WZ; z += 1) {
        const dx = (x - cx) / 41;
        const dz = (z - cz) / 41;
        const rim = Math.sqrt(dx * dx + dz * dz) + fbm(x * 0.03 + 4.1, z * 0.03 - 2.7) * 0.12 + fbm(x * 0.11, z * 0.11) * 0.045;
        if (rim > 1) continue;
        const edge = 1 - rim;
        const bowl = -2.4 * Math.exp(-Math.pow(rim / 0.34, 2));
        const shoulder = 5 * smooth(0.58, 1, rim);
        const wall = 12 * smooth(0.46, 0.86, -dx) * smooth(0.15, 0.5, rim);
        const hill = 7 * Math.exp(-Math.pow(Math.hypot(x - hillX, z - hillZ) / 10, 2));
        const detail = fbm(x * 0.045 + 11.3, z * 0.045 + 29.7) * 2.2 + fbm(x * 0.15, z * 0.15) * 0.55;
        const surface = Math.max(17, Math.min(36, Math.round(WORLD.floorSurface + bowl + shoulder + wall + hill + detail)));
        const depth = Math.round(3 + edge * edge * 20 + (fbm(x * 0.08 - 8.4, z * 0.08 + 6.2) * 0.5 + 0.5) * 4 + fbm(x * 0.2, z * 0.2) * 1.5);
        const bottom = Math.max(1, surface - Math.min(depth, surface - 1));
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

    // The ceiling island: a second world of cold basalt with a violet vein, its rime crust the
    // walkable underside.
    const ccx = cx + 4;
    const ccz = cz - 3;
    for (let x = 0; x < WX; x += 1) {
      for (let z = 0; z < WZ; z += 1) {
        const dx = (x - ccx) / 39;
        const dz = (z - ccz) / 39;
        const rim = Math.sqrt(dx * dx + dz * dz) + fbm(x * 0.032 - 6.3, z * 0.032 + 8.1) * 0.1 + fbm(x * 0.11, z * 0.11) * 0.035;
        if (rim > 1) continue;
        const edge = 1 - rim;
        const under = Math.round(WORLD.ceilingUnder + fbm(x * 0.05 + 55.2, z * 0.05 + 31.8) * 3);
        const thickness = Math.round(4 + edge * edge * 9 + (fbm(x * 0.075 + 2.2, z * 0.075 - 1.4) * 0.5 + 0.5) * 3);
        for (let y = under; y <= under + thickness; y += 1) {
          const above = y - under;
          let id = BASALT;
          if (above === 0) id = MOSS;
          else if (above > 2 && fbm(x * 0.16 + z * 0.16, y * 0.22) > 0.42) id = AMETHYST;
          set(x, y, z, id);
        }
        state.ceilY[z * WX + x] = under;
      }
    }

    // Stalactites: an irregular underside so the ceiling reads as a roof, not as a field.
    for (let i = 0; i < SITES.stalactites; i += 1) {
      const x = Math.floor(random() * WX);
      const z = Math.floor(random() * WZ);
      const under = state.ceilY[z * WX + x];
      if (!under || get(x, under, z) !== MOSS || get(x, under - 1, z) !== AIR) continue;
      const drop = 1 + Math.floor(random() * 3);
      for (let d = 1; d <= drop; d += 1) {
        if (get(x, under - d, z) !== AIR) break;
        set(x, under - d, z, d === drop && random() < 0.25 ? AMETHYST : BASALT);
      }
    }

    // Floating islets in the hollow: little ceiling fragments to hop between, or under.
    for (let i = 0; i < SITES.islets; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 9 + random() * 23;
      const ix = Math.round(cx + Math.cos(angle) * radius);
      const iz = Math.round(cz + Math.sin(angle) * radius);
      const iy = 28 + Math.floor(random() * 10);
      const rx = 1.6 + random() * 2.1;
      const ry = 1 + random() * 1.3;
      const rz = 1.6 + random() * 2.1;
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dz = -4; dz <= 4; dz += 1) {
          for (let dx = -4; dx <= 4; dx += 1) {
            if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + (dz * dz) / (rz * rz) > 1) continue;
            if (get(ix + dx, iy + dy, iz + dz) !== AIR) continue;
            set(ix + dx, iy + dy, iz + dz, dy > ry * 0.35 ? MOSS : BASALT);
          }
        }
      }
    }

    // Destinations first, so the scenery below can refuse to grow through them.
    const sites = createLandmarks(api, random);

    // A clearing at the spawn, on the valley floor a short walk from the beacon.
    const spawnX = Math.round(cx + 7);
    const spawnZ = Math.round(cz + 8);
    const spawnY = state.floorY[spawnZ * WX + spawnX] || WORLD.floorSurface;
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const x = spawnX + dx;
        const z = spawnZ + dz;
        for (let y = spawnY + 1; y <= spawnY + 5; y += 1) set(x, y, z, AIR);
        set(x, spawnY, z, GRASS);
        state.floorY[z * WX + x] = spawnY;
      }
    }

    // A sightline is a corridor of open air kept between two landmarks, so each one frames the next.
    const sightlines = [];
    if (sites.spur && sites.beacon) sightlines.push([sites.spur, sites.beacon, 5]);
    if (sites.arch && sites.beacon) sightlines.push([sites.arch, sites.beacon, 4]);
    if (sites.tower && sites.beacon) sightlines.push([sites.tower, sites.beacon, 3]);
    const onSightline = (x, z) => sightlines.some(([a, b, w]) => {
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1)));
      return Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t)) < w;
    });

    const clear = (x, z, r) => {
      if (sites.beacon && Math.hypot(x - sites.beacon.x, z - sites.beacon.z) < r + 3) return false;
      if (sites.arch && Math.abs(x - sites.arch.x) < 3 && Math.abs(z - sites.arch.z) < 9) return false;
      if (sites.tower && Math.hypot(x - sites.tower.x, z - sites.tower.z) < r + 4) return false;
      if (sites.spur && Math.abs(x - sites.spur.x) < 10 && Math.abs(z - sites.spur.z) < 5) return false;
      if (onSightline(x, z)) return false;
      for (const pool of sites.pools) if (Math.hypot(x - pool.x, z - pool.z) < pool.radius + 2) return false;
      return Math.abs(x - spawnX) > 4 || Math.abs(z - spawnZ) > 4;
    };

    // Trees: tall pines, broad canopies and shrubs, in a rhythm rather than a uniform scatter.
    let planted = 0;
    for (let tries = 0; tries < SITES.treesTries && planted < SITES.trees; tries += 1) {
      const x = 8 + Math.floor(random() * (WX - 16));
      const z = 8 + Math.floor(random() * (WZ - 16));
      const top = state.floorY[z * WX + x];
      if (!top || get(x, top, z) !== GRASS || !clear(x, z, 3)) continue;
      const kind = planted % 3 === 0 ? 'pine' : planted % 7 === 0 ? 'shrub' : 'broad';
      if (plantTree(x, top, z, 1, random, kind)) planted += 1;
    }
    planted = 0;
    for (let tries = 0; tries < SITES.ceilingTreesTries && planted < SITES.ceilingTrees; tries += 1) {
      const x = 8 + Math.floor(random() * (WX - 16));
      const z = 8 + Math.floor(random() * (WZ - 16));
      const under = state.ceilY[z * WX + x];
      if (!under || get(x, under, z) !== MOSS) continue;
      if (Math.abs(x - spawnX) < 8 && Math.abs(z - spawnZ) < 8) continue;
      // Nothing hangs in front of the beacon: its cage and its light shaft need open fog.
      if (sites.beacon && Math.hypot(x - sites.beacon.x, z - sites.beacon.z) < 9) continue;
      if (onSightline(x, z)) continue;
      const kind = planted % 4 === 0 ? 'shrub' : 'broad';
      if (plantTree(x, under, z, -1, random, kind)) planted += 1;
    }
    if (sites.spur) plantTree(sites.spur.pine.x, sites.spur.pine.y, sites.spur.pine.z, 1, random, 'pine');

    // Six shards buried in the floor island, six hanging from the ceiling island.
    for (let i = 0; i < SHARDS / 2; i += 1) {
      for (let tries = 0; tries < 300; tries += 1) {
        const x = 10 + Math.floor(random() * (WX - 20));
        const z = 10 + Math.floor(random() * (WZ - 20));
        const top = state.floorY[z * WX + x];
        if (!top) continue;
        const y = top - 2 - Math.floor(random() * 3);
        const id = get(x, y, z);
        if (id !== STONE && id !== DIRT && id !== DEEP) continue;
        if (addShard(x, y, z)) break;
      }
    }
    // The first ceiling shard is placed on the beacon's sightline, so the goal and the twist share a frame.
    const heroX = Math.round(cx + 8);
    const heroZ = Math.round(cz + 3);
    const heroUnder = state.ceilY[heroZ * WX + heroX];
    if (heroUnder && get(heroX, heroUnder, heroZ) === MOSS && get(heroX, heroUnder - 1, heroZ) === AIR) {
      addShard(heroX, heroUnder - 1, heroZ);
    }
    const ceilingShards = () => state.shards.filter((shard) => shard.y > 36).length;
    for (let tries = 0; tries < 900 && ceilingShards() < SHARDS / 2; tries += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 7 + random() * 16;
      const x = Math.round(cx + Math.cos(angle) * radius);
      const z = Math.round(cz + Math.sin(angle) * radius);
      const under = state.ceilY[z * WX + x];
      if (!under || get(x, under, z) !== MOSS) continue;
      if (get(x, under - 1, z) !== AIR || get(x, under - 2, z) !== AIR) continue;
      addShard(x, under - 1, z);
    }
    // Whatever the dice did, every hollow holds exactly SHARDS shards, half up and half down.
    for (let x = 2; x < WX - 2 && state.shards.length < SHARDS; x += 3) {
      for (let z = 2; z < WZ - 2 && state.shards.length < SHARDS; z += 3) {
        if (ceilingShards() >= SHARDS / 2) break;
        const under = state.ceilY[z * WX + x];
        if (under && get(x, under, z) === MOSS && get(x, under - 1, z) === AIR) addShard(x, under - 1, z);
      }
    }
    for (let x = 2; x < WX - 2 && state.shards.length < SHARDS; x += 3) {
      for (let z = 2; z < WZ - 2 && state.shards.length < SHARDS; z += 3) {
        const top = state.floorY[z * WX + x];
        if (top > 4 && get(x, top - 2, z) !== AIR) addShard(x, top - 2, z);
      }
    }

    // Pockets of ash on the floor: they pour toward whatever the gravity calls down.
    for (let patch = 0; patch < SITES.ashPockets; patch += 1) {
      const x = 12 + Math.floor(random() * (WX - 24));
      const z = 12 + Math.floor(random() * (WZ - 24));
      if (!state.floorY[z * WX + x]) continue;
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (random() > 0.8) continue;
          const px = x + dx;
          const pz = z + dz;
          const top = state.floorY[pz * WX + px];
          if (!top) continue;
          if (!solidAt(px, top, pz)) continue;
          set(px, top, pz, ASH);
        }
      }
    }

    state.spawn = { x: spawnX, z: spawnZ };
    // The hero shard is only a real cell when there was a ceiling above it to hang from.
    state.heroShard = heroUnder ? { x: heroX, y: heroUnder - 1, z: heroZ } : null;
    for (let cz2 = 0; cz2 < chunksZ; cz2 += 1) for (let cx2 = 0; cx2 < chunksX; cx2 += 1) dirty.add(cz2 * chunksX + cx2);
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

  /**
   * The nearest shard block still in the world, for the HUD's compass. With `gravityDir` +1 the
   * compass points at the hanging shards, with -1 at the buried ones.
   */
  function nearestShard(x, y, z, gravityDir = -1) {
    let best = null;
    let fallback = null;
    let bestDist = Infinity;
    let fallbackDist = Infinity;
    for (const shard of state.shards) {
      if (get(shard.x, shard.y, shard.z) !== SHARD) continue;
      const dist = Math.hypot(shard.x + 0.5 - x, shard.y + 0.5 - y, shard.z + 0.5 - z);
      if (dist < fallbackDist) {
        fallbackDist = dist;
        fallback = shard;
      }
      const above = shard.y > 36;
      if (above !== gravityDir > 0) continue;
      if (dist < bestDist) {
        bestDist = dist;
        best = shard;
      }
    }
    const found = best ?? fallback;
    return found ? { ...found, dist: best ? bestDist : fallbackDist } : null;
  }

  function spawnPoint() {
    const { x, z } = state.spawn ?? { x: Math.round(WX / 2), z: Math.round(WZ / 2) };
    return { x: x + 0.5, y: (state.floorY[z * WX + x] || WORLD.floorSurface) + 1.02, z: z + 0.5 };
  }

  /** Light `count` of the beacon's twelve segments; the goal grows a ring for every shard. */
  function setBeaconProgress(count) {
    const beacon = state.sites?.beacon;
    if (!beacon) return;
    const lit = Math.max(0, Math.min(SHARDS, count));
    beacon.lit = lit;
    beacon.segments.forEach((segment, i) => set(segment.x, segment.y, segment.z, i < lit ? BEACON_LIT : BEACON_STONE));
  }

  const api = {
    get, set, dig, place, solid: solidAt, generate, settle, raycast, nearestShard, spawnPoint, setBeaconProgress,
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
  };
  return api;
}
