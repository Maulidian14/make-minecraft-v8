// The hollow's destinations, stamped into the grid after the terrain: the beacon and its twelve light
// segments, the stone arch, the ruined tower, the vista spur, the crystal clusters, the pools, the
// boulders and the ceiling's vines. Each is a place you can walk to and sight the next from.
import {
  AIR, AMETHYST, BASALT, BEACON, BEACON_STONE, CRYSTAL, MOSS, SHARDS, SITES, STONE, VINE, WATER, WORLD,
} from './config.js';

export function createLandmarks(world, random) {
  const WX = world.width;
  const WZ = world.depth;
  const state = world.worldState;
  const cx = Math.floor(WX / 2);
  const cz = Math.floor(WZ / 2);
  const ground = (x, z) => (x < 0 || z < 0 || x >= WX || z >= WZ ? 0 : state.floorY[z * WX + x]);
  const ceiling = (x, z) => (x < 0 || z < 0 || x >= WX || z >= WZ ? 0 : state.ceilY[z * WX + x]);
  const sites = { beacon: null, arch: null, tower: null, spur: null, crystals: [], pools: [] };

  function fillAir(x0, y0, z0, x1, y1, z1) {
    for (let y = y0; y <= y1; y += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (let x = x0; x <= x1; x += 1) world.set(x, y, z, AIR);
      }
    }
  }

  /** The goal: a lattice tower of pale stone and amethyst, a lit cage at its top and 12 segments. */
  function beacon() {
    const y0 = ground(cx, cz) + 1;
    const reach = Math.max(BEACON.cageHalf, BEACON.plinth);
    const top = y0 + BEACON.height + BEACON.cageHeight;
    fillAir(cx - reach, y0, cz - reach, cx + reach, top + 2, cz + reach);

    // A single stepped plinth, so the tower stands clear of the grass around it.
    for (let dz = -BEACON.plinth; dz <= BEACON.plinth; dz += 1) {
      for (let dx = -BEACON.plinth; dx <= BEACON.plinth; dx += 1) {
        if (Math.abs(dx) + Math.abs(dz) > BEACON.plinth * 2 - 1) continue;
        world.set(cx + dx, y0 - 1, cz + dz, STONE);
      }
    }

    // A solid amber shaft: the one saturated column in the world, legible from the far rim.
    for (let h = 1; h <= BEACON.height; h += 1) {
      for (let dz = -2; dz <= 2; dz += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          world.set(cx + dx, y0 + h, cz + dz, BEACON_STONE);
        }
      }
    }

    // The cage: a hollow amber lattice holding the light, open enough to glow through.
    const cageY = y0 + BEACON.height + 1;
    for (let h = 0; h < BEACON.cageHeight; h += 1) {
      for (let dz = -BEACON.cageHalf; dz <= BEACON.cageHalf; dz += 1) {
        for (let dx = -BEACON.cageHalf; dx <= BEACON.cageHalf; dx += 1) {
          const rim = Math.max(Math.abs(dx), Math.abs(dz)) === BEACON.cageHalf;
          const spine = dx === 0 || dz === 0;
          if (!rim && !(spine && h === 0)) continue;
          world.set(cx + dx, cageY + h, cz + dz, BEACON_STONE);
        }
      }
    }
    world.set(cx, cageY + Math.floor(BEACON.cageHeight / 2), cz, BEACON_STONE);

    // Twelve segments in a slow spiral: one shard lights one of them.
    const segments = [];
    for (const h of [6, 12, 18]) {
      for (const [fx, fz] of [[0, 2], [2, 0], [0, -2], [-2, 0]]) {
        segments.push({ x: cx + fx, y: y0 + h, z: cz + fz });
      }
    }
    for (const segment of segments) world.set(segment.x, segment.y, segment.z, BEACON_STONE);

    sites.beacon = { x: cx, y: y0, z: cz, top: cageY + BEACON.cageHeight, segments, lit: 0 };
  }

  /** A ruined arch on the beacon's sightline: two legs and a lintel you can stand the goal inside. */
  function arch() {
    const ax = cx + SITES.archFrom;
    const az = cz + SITES.archSide;
    const half = Math.floor(SITES.archSpan / 2);
    const legZ = [az - half - 1, az + half];
    const floorY = Math.max(...legZ.map((z) => Math.max(ground(ax, z), ground(ax + 1, z))));
    if (!floorY) return;
    const top = floorY + SITES.archHeight;
    fillAir(ax, floorY + 1, legZ[0] - 1, ax + 1, top + 3, legZ[1] + 2);

    for (const z of legZ) {
      for (const dz of [0, 1]) {
        const base = ground(ax, z + dz) || floorY;
        for (let y = base + 1; y <= top; y += 1) {
          const accent = (y - base) % 5 === 0;
          world.set(ax, y, z + dz, accent ? AMETHYST : STONE);
          world.set(ax + 1, y, z + dz, accent ? AMETHYST : STONE);
        }
      }
    }
    for (let y = top; y <= top + 1; y += 1) {
      for (let z = legZ[0]; z <= legZ[1] + 1; z += 1) {
        world.set(ax, y, z, STONE);
        world.set(ax + 1, y, z, y === top + 1 && z % 3 === 0 ? AMETHYST : STONE);
      }
    }
    // A broken crown: a few blocks knocked out of the lintel.
    for (let i = 0; i < 4; i += 1) {
      const z = legZ[1] - Math.floor(random() * 4);
      world.set(ax, top + 1, z, AIR);
    }
    sites.arch = { x: ax, z: az, y: top, span: SITES.archSpan };
  }

  /** A broken tower with floor rings, tall enough to see from the spawn and to climb with blocks. */
  function tower() {
    const tx = cx - 5;
    const tz = cz + 19;
    const base = ground(tx, tz);
    if (!base) return;
    const top = base + SITES.towerHeight;
    const r = SITES.towerRadius;
    fillAir(tx - r, base + 1, tz - r, tx + r, top + 3, tz + r);
    for (let y = base + 1; y <= top; y += 1) {
      const ruin = (y - base) / SITES.towerHeight;
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          const d = Math.hypot(dx, dz);
          if (d > r + 0.2 || d < r - 1.25) continue;
          if (ruin > 0.7 && random() < (ruin - 0.7) * 3.6) continue;
          const slit = ruin > 0.25 && ruin < 0.5 && (dx === 0 || dz === 0) && random() < 0.16;
          if (slit) continue;
          world.set(tx + dx, y, tz + dz, random() < 0.07 ? AMETHYST : STONE);
        }
      }
    }
    for (let floorIndex = 1; floorIndex <= 3; floorIndex += 1) {
      const fy = base + floorIndex * 4;
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.hypot(dx, dz) > r - 0.5) continue;
          if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) continue;
          world.set(tx + dx, fy, tz + dz, random() < 0.12 ? AMETHYST : STONE);
        }
      }
    }
    sites.tower = { x: tx, y: base, z: tz, top };
  }

  /** A rock spur jutting into the void: the elevated ledge the cover shot is taken from. */
  function spur() {
    const sz = cz + 5;
    let edge = cx;
    for (let x = cx; x < WX - 1; x += 1) if (ground(x, sz) > 0) edge = x;
    const top = ground(edge - 1, sz) + SITES.spurHeight;
    const x0 = edge - 1;
    const x1 = Math.min(WX - 2, edge + SITES.spurReach);
    // Near the world's edge the spur can be clamped to a single column; the taper must still resolve.
    const span = Math.max(1, x1 - x0);
    for (let x = x0; x <= x1; x += 1) {
      const t = (x - x0) / span;
      const half = t < 0.35 ? 3 : t < 0.75 ? 2 : 1;
      for (let dz = -half; dz <= half; dz += 1) {
        for (let y = top - 2; y <= top; y += 1) world.set(x, y, sz + dz, STONE);
        if (random() < 0.45) world.set(x, top - 3 - Math.floor(random() * 2), sz + dz, BASALT);
      }
    }
    // A narrow pine on the spur's left edge: the near-foreground silhouette in the cover shot.
    sites.spur = { x: x1, y: top, z: sz, pine: { x: x1 - 2, y: top, z: sz + 2 } };
  }

  /** A crystal cluster: a violet root and a crown of teal shards that lights the ground around it. */
  function crystalCluster(x, z, up, size) {
    const y = up < 0 ? ceiling(x, z) : ground(x, z);
    if (!y) return null;
    const base = up < 0 ? y - 1 : y + 1;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (Math.abs(dx) + Math.abs(dz) > 1) continue;
        world.set(x + dx, base, z + dz, AMETHYST);
      }
    }
    const spikes = [[0, 0]];
    for (let i = 0; i < size; i += 1) {
      const angle = random() * Math.PI * 2;
      spikes.push([Math.round(Math.cos(angle)), Math.round(Math.sin(angle))]);
    }
    for (const [dx, dz] of spikes) {
      const height = 1 + Math.floor(random() * (size > 2 ? 3 : 2));
      for (let h = 1; h <= height; h += 1) {
        world.set(x + dx, base + up * h, z + dz, h === height ? CRYSTAL : AMETHYST);
      }
    }
    return { x, y: base, z, up, size };
  }

  function crystals() {
    const floorSpots = [[11, 3], [-12, 8], [9, -13], [22, 16], [-20, -17]];
    floorSpots.slice(0, SITES.floorCrystals + 1).forEach(([dx, dz], i) => {
      const site = crystalCluster(cx + dx, cz + dz, 1, 1 + (i % 3));
      if (site) sites.crystals.push(site);
    });
    for (let i = 0; i < SITES.ceilingCrystals; i += 1) {
      const angle = (i / SITES.ceilingCrystals) * Math.PI * 2 + random() * 0.4;
      const radius = 8 + random() * 14;
      const x = Math.round(cx + Math.cos(angle) * radius);
      const z = Math.round(cz + Math.sin(angle) * radius);
      const site = crystalCluster(x, z, -1, 1 + (i % 3));
      if (site) sites.crystals.push(site);
    }
  }

  /** A shallow pool with a flat waterline and a stone basin under it. */
  function pool(x, z, radius) {
    const level = ground(x, z);
    if (!level) return;
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.hypot(dx, dz) > radius) continue;
        const px = x + dx;
        const pz = z + dz;
        const high = ground(px, pz);
        if (!high) continue;
        for (let y = level + 1; y <= high; y += 1) world.set(px, y, pz, AIR);
        if (Math.hypot(dx, dz) > radius - 1.1) {
          world.set(px, level, pz, STONE);
          continue;
        }
        world.set(px, level, pz, WATER);
        world.set(px, level - 1, pz, STONE);
      }
    }
    sites.pools.push({ x, y: level, z, radius });
  }

  function boulders() {
    for (let i = 0; i < SITES.boulders; i += 1) {
      const x = cx - 26 + Math.floor(random() * 52);
      const z = cz - 26 + Math.floor(random() * 52);
      const y = ground(x, z);
      if (!y) continue;
      const size = 1 + Math.floor(random() * 3);
      for (let dz = -size; dz <= size; dz += 1) {
        for (let dx = -size; dx <= size; dx += 1) {
          const d = Math.hypot(dx, dz) / (size + 0.4);
          if (d > 1) continue;
          const height = Math.max(1, Math.round((1 - d) * size * 0.8));
          for (let h = 1; h <= height; h += 1) world.set(x + dx, y + h, z + dz, STONE);
        }
      }
    }
  }

  /** Vines of varied length hanging from the ceiling crust, some tipped with a cold crystal. */
  function vines() {
    let planted = 0;
    for (let tries = 0; tries < SITES.vines * 6 && planted < SITES.vines; tries += 1) {
      const x = cx - 34 + Math.floor(random() * 68);
      const z = cz - 34 + Math.floor(random() * 68);
      const under = ceiling(x, z);
      if (!under) continue;
      if (world.get(x, under, z) !== MOSS) continue;
      if (world.get(x, under - 1, z) !== AIR) continue;
      const length = SITES.vineMin + Math.floor(random() * (SITES.vineMax - SITES.vineMin + 1));
      for (let i = 0; i < length; i += 1) {
        if (world.get(x, under - 1 - i, z) !== AIR) break;
        world.set(x, under - 1 - i, z, VINE);
        if (i > 0 && random() < 0.16) world.set(x + (random() < 0.5 ? -1 : 1), under - 1 - i, z, VINE);
      }
      if (length > 4 && random() < 0.35) {
        const tip = under - 1 - length;
        if (world.get(x, tip, z) === AIR) world.set(x, tip, z, CRYSTAL);
      }
      planted += 1;
    }
  }

  beacon();
  arch();
  tower();
  spur();
  crystals();
  pool(cx + 11, cz + 4, 4);
  pool(cx + 13, cz - 15, 3);
  boulders();
  vines();

  state.sites = sites;
  return sites;
}
