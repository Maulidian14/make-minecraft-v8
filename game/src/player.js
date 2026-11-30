// The explorer: a box that walks, jumps and hangs in a voxel grid. Gravity points along `gravityDir`
// (-1 down, +1 up), and landing means hitting a solid face on that side, so one body walks both the
// floor's grass and the ceiling's moss. Collisions go one axis at a time in small substeps, so a
// fast fall cannot tunnel through a block.
import { PLAYER } from './config.js';

/** The longest distance one collision substep may cover, in blocks: shorter than a block, so no fall tunnels. */
const SUBSTEP = 0.3;

export function createPlayer(world) {
  const W = PLAYER.width;
  const D = PLAYER.depth;
  const H = PLAYER.height;

  const body = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: false,
    gravityDir: -1,
    sprinting: false,
  };

  function blocked(x, y, z) {
    const x0 = Math.floor(x + 1e-5);
    const x1 = Math.floor(x + W - 1e-5);
    const y0 = Math.floor(y + 1e-5);
    const y1 = Math.floor(y + H - 1e-5);
    const z0 = Math.floor(z + 1e-5);
    const z1 = Math.floor(z + D - 1e-5);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) if (world.solid(cx, cy, cz)) return true;
      }
    }
    return false;
  }

  function spawn(point) {
    body.x = point.x - W / 2;
    body.z = point.z - D / 2;
    body.y = point.y;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = false;
    body.gravityDir = -1;
    body.yaw = 0;
    body.pitch = 0;
    body.sprinting = false;
  }

  /** Move along one axis, stopping flush against the block face that stopped it. */
  function slide(axis, delta) {
    if (delta === 0) return false;
    if (axis === 0) {
      const nx = body.x + delta;
      if (!blocked(nx, body.y, body.z)) {
        body.x = nx;
        return true;
      }
      body.x = delta > 0 ? Math.floor(nx + W) - W - 1e-4 : Math.floor(nx) + 1 + 1e-4;
      body.vx = 0;
      return false;
    }
    if (axis === 2) {
      const nz = body.z + delta;
      if (!blocked(body.x, body.y, nz)) {
        body.z = nz;
        return true;
      }
      body.z = delta > 0 ? Math.floor(nz + D) - D - 1e-4 : Math.floor(nz) + 1 + 1e-4;
      body.vz = 0;
      return false;
    }
    const ny = body.y + delta;
    if (!blocked(body.x, ny, body.z)) {
      body.y = ny;
      body.onGround = false;
      return true;
    }
    if (delta > 0) {
      body.y = Math.floor(ny + H) - H - 1e-4;
      if (body.gravityDir > 0) body.onGround = true;
    } else {
      body.y = Math.floor(ny) + 1 + 1e-4;
      if (body.gravityDir < 0) body.onGround = true;
    }
    body.vy = 0;
    return false;
  }

  /** One fixed step of walking, gravity and landing. */
  function update(dt, controls) {
    // A block placed or poured onto the body must never trap it: ease away from gravity until free.
    for (let i = 0; i < 40 && blocked(body.x, body.y, body.z); i += 1) body.y -= body.gravityDir * 0.08;

    const forward = controls.forward || 0;
    const strafe = controls.strafe || 0;
    const sin = Math.sin(body.yaw);
    const cos = Math.cos(body.yaw);
    let wishX = sin * forward + cos * strafe;
    let wishZ = -cos * forward + sin * strafe;
    const length = Math.hypot(wishX, wishZ);
    if (length > 1) {
      wishX /= length;
      wishZ /= length;
    }
    body.sprinting = Boolean(controls.sprint && length > 0.1);
    const speed = body.sprinting ? PLAYER.sprint : PLAYER.walk;
    const response = 1 - Math.exp(-(body.onGround ? 13 : 6.5) * dt);
    body.vx += (wishX * speed - body.vx) * response;
    body.vz += (wishZ * speed - body.vz) * response;

    if (controls.jump && body.onGround) {
      body.vy = -body.gravityDir * PLAYER.jump;
      body.onGround = false;
    }

    body.vy += body.gravityDir * PLAYER.gravity * dt;
    body.vy = Math.max(-PLAYER.terminal, Math.min(PLAYER.terminal, body.vy));

    let dx = body.vx * dt;
    let dy = body.vy * dt;
    let dz = body.vz * dt;
    const longest = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
    const steps = Math.min(5, Math.max(1, Math.ceil(longest / SUBSTEP)));
    for (let i = 0; i < steps; i += 1) {
      slide(0, dx / steps);
      slide(2, dz / steps);
      slide(1, dy / steps);
    }
  }

  function eye() {
    return {
      x: body.x + W / 2,
      y: body.y + (body.gravityDir < 0 ? PLAYER.eye : H - PLAYER.eye),
      z: body.z + D / 2,
    };
  }

  function look() {
    const cp = Math.cos(body.pitch);
    return { x: Math.sin(body.yaw) * cp, y: Math.sin(body.pitch), z: -Math.cos(body.yaw) * cp };
  }

  function lookAt(target) {
    const e = eye();
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dz = target.z - e.z;
    body.yaw = Math.atan2(dx, -dz);
    body.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  function reaches(cx, cy, cz) {
    const e = eye();
    return Math.hypot(cx + 0.5 - e.x, cy + 0.5 - e.y, cz + 0.5 - e.z) <= PLAYER.reach + 0.6;
  }

  function overlapsBlock(cx, cy, cz) {
    return body.x < cx + 1 && body.x + W > cx && body.y < cy + 1 && body.y + H > cy && body.z < cz + 1 && body.z + D > cz;
  }

  function flip() {
    body.gravityDir *= -1;
    body.onGround = false;
    body.vy = 0;
  }

  /** Move the body without its motion, or its claim to be standing on something. */
  function teleport(x, y, z) {
    body.x = x;
    body.y = y;
    body.z = z;
    body.vx = 0;
    body.vy = 0;
    body.vz = 0;
    body.onGround = false;
    body.sprinting = false;
  }

  return { body, spawn, update, eye, look, lookAt, reaches, overlapsBlock, flip, teleport, blocked };
}
