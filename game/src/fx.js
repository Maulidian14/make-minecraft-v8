// The little things that make a block feel solid: debris thrown by a broken block, sparks from a
// collected shard, the halo over every shard still waiting, the pools of light under the crystals,
// the beacon's rising glow, and the burst when gravity turns over. Everything is a camera-facing
// quad in two passes: plain debris and additive light. The particle dice are seeded, so a staged
// frame is the same picture every run.
import { createRandom } from './random.js';

const MAX_BITS = 260;
const MAX_GLOWS = 240;
const MAX_EXTRA = 120;
const FLOATS_PER_VERTEX = 11;

export function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
}

const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
const SHARD_LIGHT = [0.49, 0.96, 1.0];
const SHARD_CORE = [0.85, 1.0, 1.0];

export function createFx() {
  const bits = [];
  const glows = [];
  const beacons = [];
  const pools = [];
  let goal = null;
  let clock = 0;
  let random = createRandom(0x51f1);

  const rnd = () => random();

  function addBit(x, y, z, color, speed, size) {
    if (bits.length >= MAX_BITS) bits.shift();
    bits.push({
      x,
      y,
      z,
      vx: (rnd() - 0.5) * speed,
      vy: (rnd() - 0.3) * speed,
      vz: (rnd() - 0.5) * speed,
      life: 0.45 + rnd() * 0.5,
      max: 0.95,
      size: size * (0.5 + rnd() * 0.7),
      color,
    });
  }

  function addGlow(x, y, z, color, size, life, intensity, shape = 1, drift = 1) {
    if (glows.length >= MAX_GLOWS) glows.shift();
    glows.push({
      x,
      y,
      z,
      vx: (rnd() - 0.5) * drift,
      vy: (0.2 + rnd() * 1.4) * drift,
      vz: (rnd() - 0.5) * drift,
      life,
      max: life,
      size,
      color,
      intensity,
      shape,
    });
  }

  /** A block came apart: its own colour in chips, plus a puff of dust. */
  function breakBlock(cx, cy, cz, color) {
    for (let i = 0; i < 17; i += 1) addBit(cx + 0.15 + rnd() * 0.7, cy + 0.15 + rnd() * 0.7, cz + 0.15 + rnd() * 0.7, color, 3.4, 0.17);
    for (let i = 0; i < 3; i += 1) addGlow(cx + 0.5, cy + 0.5, cz + 0.5, color, 0.45, 0.28, 0.22);
  }

  function placeBlock(cx, cy, cz, color) {
    for (let i = 0; i < 8; i += 1) addBit(cx + 0.1 + rnd() * 0.8, cy + 0.1 + rnd() * 0.8, cz + 0.1 + rnd() * 0.8, color, 1.5, 0.1);
  }

  /**
   * Gravity turned over: fifty-odd dim shard-coloured lights off a point, clear of the lens. They are
   * many and weak because additive light piles up where they overlap, and a burst should not white out.
   */
  function flipBurst(x, y, z, inverted) {
    const color = inverted ? [0.78, 0.62, 1.0] : [0.49, 0.96, 1.0];
    for (let i = 0; i < 52; i += 1) {
      const angle = rnd() * Math.PI * 2;
      const radius = 1.8 + rnd() * 3.4;
      addGlow(
        x + Math.cos(angle) * radius,
        y + (rnd() - 0.5) * 4.4,
        z + Math.sin(angle) * radius,
        color,
        0.26 + rnd() * 0.3,
        0.26 + rnd() * 0.26,
        0.62,
      );
    }
    for (let i = 0; i < 10; i += 1) addBit(x, y, z, color, 2.8, 0.1);
  }

  function shardBurst(x, y, z) {
    for (let i = 0; i < 24; i += 1) addGlow(x + 0.5, y + 0.5, z + 0.5, SHARD_LIGHT, 0.5 + rnd() * 1.6, 0.2 + rnd() * 0.26, 1.0);
    for (let i = 0; i < 12; i += 1) addBit(x + 0.125, y + 0.125, z + 0.125, SHARD_LIGHT, 4, 0.14);
  }

  /** The still-hidden shards: a wide halo and a hot core, so each survives thumbnail scaling. */
  function setBeacons(shards) {
    beacons.length = 0;
    for (const shard of shards) beacons.push({ x: shard.x + 0.5, y: shard.y + 0.5, z: shard.z + 0.5, phase: rnd() * 6.28 });
  }

  /** The goal's glow: a halo in the beacon cage that grows with every lit segment. */
  function setGoal(point, progress) {
    goal = point ? { ...point, progress } : null;
  }

  /** Pools of light on the ground under the crystal clusters. */
  function setLightPools(crystals) {
    pools.length = 0;
    for (const crystal of crystals) {
      pools.push({ x: crystal.x + 0.5, y: crystal.y + (crystal.up ?? 1) * 0.3, z: crystal.z + 0.5, up: crystal.up ?? 1, size: 2.2 + crystal.size * 0.9 });
    }
  }

  function clear() {
    bits.length = 0;
    glows.length = 0;
    beacons.length = 0;
    pools.length = 0;
    goal = null;
    clock = 0;
    random = createRandom(0x51f1);
  }

  function update(dt, gravityDir) {
    clock += dt;
    for (let i = bits.length - 1; i >= 0; i -= 1) {
      const p = bits[i];
      p.life -= dt;
      if (p.life <= 0) {
        bits.splice(i, 1);
        continue;
      }
      p.vy += gravityDir * 22 * dt;
      const drag = 1 - Math.min(0.9, 3.4 * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    for (let i = glows.length - 1; i >= 0; i -= 1) {
      const p = glows[i];
      p.life -= dt;
      if (p.life <= 0) {
        glows.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt * 0.4;
      p.y += p.vy * dt * 0.4;
      p.z += p.vz * dt * 0.4;
      p.vy -= dt * 0.8;
    }
  }

  const debrisData = new Float32Array(MAX_BITS * 6 * FLOATS_PER_VERTEX);
  const glowData = new Float32Array((MAX_GLOWS + MAX_EXTRA) * 6 * FLOATS_PER_VERTEX);

  function writeQuad(data, offset, x, y, z, size, color, alpha, shape, right, up) {
    for (let k = 0; k < 6; k += 1) {
      const corner = CORNERS[k];
      const px = x + (right[0] * corner[0] + up[0] * corner[1]) * size;
      const py = y + (right[1] * corner[0] + up[1] * corner[1]) * size;
      const pz = z + (right[2] * corner[0] + up[2] * corner[1]) * size;
      const o = offset + k * FLOATS_PER_VERTEX;
      data[o] = px;
      data[o + 1] = py;
      data[o + 2] = pz;
      data[o + 3] = corner[0];
      data[o + 4] = corner[1];
      data[o + 5] = color[0];
      data[o + 6] = color[1];
      data[o + 7] = color[2];
      data[o + 8] = alpha;
      data[o + 9] = size;
      data[o + 10] = shape;
    }
    return offset + 6 * FLOATS_PER_VERTEX;
  }

  function build(right, up) {
    let dOff = 0;
    let dCount = 0;
    for (const p of bits) {
      if (dCount >= MAX_BITS) break;
      dOff = writeQuad(debrisData, dOff, p.x, p.y, p.z, p.size, p.color, Math.min(1, p.life / 0.35), 0, right, up);
      dCount += 1;
    }

    let gOff = 0;
    let gCount = 0;
    const room = () => gCount < MAX_GLOWS + MAX_EXTRA;
    const quad = (x, y, z, size, color, alpha, shape) => {
      if (!room()) return;
      gOff = writeQuad(glowData, gOff, x, y, z, size, color, alpha, shape, right, up);
      gCount += 1;
    };

    for (const pool of pools) quad(pool.x, pool.y, pool.z, pool.size, pool.up > 0 ? [0.30, 0.92, 0.84] : [0.34, 0.86, 0.92], 0.22, 1);

    for (const beacon of beacons) {
      const pulse = 0.78 + 0.22 * Math.sin(clock * 2.2 + beacon.phase);
      quad(beacon.x, beacon.y, beacon.z, 2.6 * pulse, SHARD_LIGHT, 0.26 * pulse, 1);
      quad(beacon.x, beacon.y, beacon.z, 0.95 * pulse, SHARD_CORE, 0.7, 1);
    }

    if (goal) {
      const t = goal.progress / 12;
      const pulse = 0.85 + 0.15 * Math.sin(clock * 2.0);
      quad(goal.x, goal.y, goal.z, 2.4 + t * 2.2, [1.0, 0.82, 0.4], (0.22 + t * 0.3) * pulse, 1);
      quad(goal.x, goal.y, goal.z, 1.1 + t * 0.9, [1.0, 0.94, 0.78], 0.6 + t * 0.35, 1);
      if (goal.progress >= 12) {
        for (let i = 0; i < 6; i += 1) quad(goal.x, goal.y + 2 + i * 2.6, goal.z, 2.2, [1.0, 0.93, 0.8], 0.3 - i * 0.04, 1);
      }
    }

    for (const p of glows) {
      const fade = Math.min(1, (p.life / p.max) * 2.2) * p.intensity * (1 - (1 - p.life / p.max) * 0.35);
      quad(p.x, p.y, p.z, p.size, p.color, fade, p.shape);
    }

    return { debrisData, debrisCount: dCount, glowData, glowCount: gCount, right, up };
  }

  return {
    bits, glows, beacons, breakBlock, placeBlock, flipBurst, shardBurst, setBeacons, setGoal, setLightPools, clear, update, build,
  };
}
