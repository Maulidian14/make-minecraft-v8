// The little things that make a block feel solid: debris thrown by a broken block, sparks from a
// collected shard, the halo over every shard still waiting, and the pulse when gravity turns over.
// Everything is a camera-facing quad, in two passes: plain debris and additive glow.
import { PLAYER } from './config.js';

const MAX_BITS = 260;
const MAX_GLOWS = 240;
const FLOATS_PER_VERTEX = 11;

export function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
}

const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];

export function createFx() {
  const bits = [];
  const glows = [];
  const beacons = [];
  let clock = 0;

  function addBit(x, y, z, color, speed, size) {
    if (bits.length >= MAX_BITS) bits.shift();
    bits.push({
      x, y, z,
      vx: (Math.random() - 0.5) * speed,
      vy: (Math.random() - 0.3) * speed,
      vz: (Math.random() - 0.5) * speed,
      life: 0.45 + Math.random() * 0.5,
      max: 0.95,
      size: size * (0.5 + Math.random() * 0.7),
      color,
    });
  }

  function addGlow(x, y, z, color, size, life, intensity, shape = 1) {
    if (glows.length >= MAX_GLOWS) glows.shift();
    glows.push({
      x, y, z,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 0.2 + Math.random() * 1.4,
      vz: (Math.random() - 0.5) * 1.6,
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
    for (let i = 0; i < 17; i += 1) addBit(cx + 0.15 + Math.random() * 0.7, cy + 0.15 + Math.random() * 0.7, cz + 0.15 + Math.random() * 0.7, color, 3.4, 0.17);
    for (let i = 0; i < 3; i += 1) addGlow(cx + 0.5, cy + 0.5, cz + 0.5, color, 0.45, 0.28, 0.22);
  }

  function placeBlock(cx, cy, cz, color) {
    for (let i = 0; i < 8; i += 1) addBit(cx + 0.1 + Math.random() * 0.8, cy + 0.1 + Math.random() * 0.8, cz + 0.1 + Math.random() * 0.8, color, 1.5, 0.1);
  }

  /** Gravity turned over: a ring of light thrown off the explorer's body. */
  function flipBurst(x, y, z, inverted) {
    const color = inverted ? [1.0, 0.62, 0.95] : [0.62, 0.92, 1.0];
    for (let i = 0; i < 26; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.4 + Math.random() * 1.4;
      addGlow(
        x + Math.cos(angle) * radius,
        y + (Math.random() - 0.5) * 1.8,
        z + Math.sin(angle) * radius,
        color,
        0.5 + Math.random() * 0.5,
        0.55 + Math.random() * 0.35,
        0.85,
      );
    }
    for (let i = 0; i < 10; i += 1) addBit(x, y, z, color, 2.6, 0.12);
  }

  function shardBurst(x, y, z) {
    for (let i = 0; i < 34; i += 1) {
      addGlow(x + 0.5, y + 0.5, z + 0.5, [0.5, 1.0, 1.0], 0.35 + Math.random() * 0.6, 0.7 + Math.random() * 0.7, 1.0);
    }
    for (let i = 0; i < 12; i += 1) addBit(x + 0.125, y + 0.125, z + 0.125, [0.42, 0.94, 1.0], 4, 0.14);
  }

  function setBeacons(shards) {
    beacons.length = 0;
    for (const shard of shards) beacons.push({ x: shard.x + 0.5, y: shard.y + 0.5, z: shard.z + 0.5, phase: Math.random() * 6.28 });
  }

  function clear() {
    bits.length = 0;
    glows.length = 0;
    beacons.length = 0;
    clock = 0;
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
  const glowData = new Float32Array((MAX_GLOWS + 64) * 6 * FLOATS_PER_VERTEX);

  function writeQuad(data, offset, x, y, z, size, color, alpha, shape, right, up) {
    for (let k = 0; k < 6; k += 1) {
      const corner = CORNERS[k];
      const px = x + (right[0] * corner[0] + up[0] * corner[1]) * size;
      const py = y + (right[1] * corner[0] + up[1] * corner[1]) * size;
      const pz = z + (right[2] * corner[0] + up[2] * corner[1]) * size;
      let o = offset + k * FLOATS_PER_VERTEX;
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
      const fade = Math.min(1, p.life / 0.35);
      dOff = writeQuad(debrisData, dOff, p.x, p.y, p.z, p.size, p.color, fade, 0, right, up);
      dCount += 1;
    }
    let gOff = 0;
    let gCount = 0;
    for (const beacon of beacons) {
      if (gCount + 2 > MAX_GLOWS) break;
      const pulse = 0.75 + 0.25 * Math.sin(clock * 2.2 + beacon.phase);
      gOff = writeQuad(glowData, gOff, beacon.x, beacon.y, beacon.z, 2.6 * pulse, [0.35, 0.92, 1.0], 0.32 * pulse, 1, right, up);
      gOff = writeQuad(glowData, gOff, beacon.x, beacon.y, beacon.z, 0.9 * pulse, [0.72, 1.0, 1.0], 0.75, 1, right, up);
      gCount += 2;
    }
    for (const p of glows) {
      if (gCount >= MAX_GLOWS + 64) break;
      const t = 1 - p.life / p.max;
      const alpha = Math.min(1, p.life / p.max * 2.2) * p.intensity * (1 - t * 0.35);
      gOff = writeQuad(glowData, gOff, p.x, p.y, p.z, p.size, p.color, alpha, p.shape, right, up);
      gCount += 1;
    }
    return { debrisData, debrisCount: dCount, glowData, glowCount: gCount, right, up };
  }

  return { bits, glows, beacons, breakBlock, placeBlock, flipBurst, shardBurst, setBeacons, clear, update, build };
}
