// The WebGL2 painter: a gradient sky with stars, the voxel chunks as one textured triangle soup,
// soft glow and debris billboards, and the wireframe of the block under the crosshair. No library,
// no external texture: the block art is painted at load by textures.js.
import { FOG, PLAYER, SKY, TILE_COUNT, TILE_SIZE } from './config.js';
import { hexToRgb } from './fx.js';
import { createMeshBuilder, meshChunk } from './mesh.js';
import { createTextureLayers } from './textures.js';

const MAX_QUADS = 65536;

/** The sky's three colours, parsed once: the shader wants floats, not hex strings, every frame. */
const SKY_COLORS = { band: hexToRgb(SKY.band), deep: hexToRgb(SKY.deep), upper: hexToRgb(SKY.upper) };

/** One reusable vertex buffer for the crosshair outline: two boxes a frame must not allocate. */
const BOX_DATA = new Float32Array(24 * 3);

const CHUNK_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aUv;
layout(location = 2) in float aLayer;
layout(location = 3) in float aShade;
layout(location = 4) in float aEmit;
layout(location = 5) in float aTint;
uniform mat4 uViewProj;
out vec3 vWorld;
out vec2 vUv;
out float vLayer;
out float vShade;
out float vEmit;
out float vTint;
void main() {
  vWorld = aPos;
  vUv = aUv;
  vLayer = aLayer;
  vShade = aShade;
  vEmit = aEmit;
  vTint = aTint;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const CHUNK_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTiles;
uniform vec3 uEye;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
in vec3 vWorld;
in vec2 vUv;
in float vLayer;
in float vShade;
in float vEmit;
in float vTint;
out vec4 outColor;
void main() {
  vec4 texel = texture(uTiles, vec3(vUv, vLayer));
  vec3 color = texel.rgb * vShade * vTint;
  if (vEmit > 0.5) {
    float pulse = 0.85 + 0.15 * sin(uTime * 2.4 + vWorld.y * 0.7 + vWorld.x * 0.3);
    vec3 glow = vec3(0.42, 0.95, 1.0);
    if (vEmit > 1.5) glow = vec3(1.0, 0.72, 0.26);
    if (vEmit > 2.5) glow = vec3(1.0, 0.90, 0.62);
    if (vEmit > 3.5) glow = vec3(0.24, 0.94, 0.82);
    color = mix(color, glow, 0.42) * (vEmit > 2.5 ? 1.45 : 1.22) * pulse;
  }
  float dist = distance(vWorld, uEye);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  outColor = vec4(mix(color, uFogColor, fog * 0.94), 1.0);
}`;

const SKY_VS = `#version 300 es
layout(location = 0) in vec2 aCorner;
out vec2 vCorner;
void main() {
  vCorner = aCorner;
  gl_Position = vec4(aCorner, 1.0, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uForward;
uniform float uTanHalf;
uniform float uAspect;
uniform float uTime;
uniform vec3 uBand;
uniform vec3 uDeep;
uniform vec3 uUpper;
in vec2 vCorner;
out vec4 outColor;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}

void main() {
  vec3 dir = normalize(uForward + uRight * (vCorner.x * uAspect * uTanHalf) + uUp * (vCorner.y * uTanHalf));
  float h = dir.y;
  float band = exp(-pow(h * 3.8, 2.0));
  vec3 color = mix(uDeep, uBand, band);
  color = mix(color, uUpper, smoothstep(0.22, 1.0, h) * 0.55);
  vec3 cell = floor(dir * 150.0);
  float star = hash(cell);
  float mask = smoothstep(0.5, 0.06, band);
  color += vec3(0.75, 0.85, 1.0) * step(0.9972, star) * mask * (0.55 + 0.45 * sin(uTime * 1.7 + star * 60.0));
  color += vec3(0.35, 0.45, 0.7) * exp(-pow((h - 0.62) * 6.0, 2.0)) * 0.12;
  outColor = vec4(color, 1.0);
}`;

const BILLBOARD_VS = `#version 300 es
layout(location = 0) in vec3 aCenter;
layout(location = 1) in vec2 aCorner;
layout(location = 2) in vec4 aColor;
layout(location = 3) in float aSize;
layout(location = 4) in float aShape;
uniform mat4 uViewProj;
uniform vec3 uRight;
uniform vec3 uUp;
out vec4 vColor;
out vec2 vCorner;
out float vShape;
void main() {
  vec3 p = aCenter + (uRight * aCorner.x + uUp * aCorner.y) * aSize;
  gl_Position = uViewProj * vec4(p, 1.0);
  vColor = aColor;
  vCorner = aCorner;
  vShape = aShape;
}`;

const BILLBOARD_FS = `#version 300 es
precision highp float;
uniform float uAdditive;
in vec4 vColor;
in vec2 vCorner;
in float vShape;
out vec4 outColor;
void main() {
  float alpha = vColor.a;
  if (vShape > 0.5) alpha *= smoothstep(0.5, 0.02, length(vCorner));
  else alpha *= smoothstep(0.54, 0.34, max(abs(vCorner.x), abs(vCorner.y)));
  if (alpha <= 0.002) discard;
  outColor = uAdditive > 0.5 ? vec4(vColor.rgb * alpha, 1.0) : vec4(vColor.rgb, alpha);
}`;

const LINE_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
out vec3 vPos;
void main() {
  vPos = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
in vec3 vPos;
out vec4 outColor;
void main() {
  outColor = vec4(uColor, uAlpha);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader failed: ${log}`);
  }
  return shader;
}

function makeProgram(gl, vsSource, fsSource) {
  const program = gl.createProgram();
  const vs = compile(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSource);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Program failed: ${gl.getProgramInfoLog(program)}`);
  return program;
}

function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function lookAt(out, ex, ey, ez, dx, dy, dz, ux, uy, uz) {
  const zx = -dx;
  const zy = -dy;
  const zz = -dz;
  let xx = uy * zz - uz * zy;
  let xy = uz * zx - ux * zz;
  let xz = ux * zy - uy * zx;
  const xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl;
  xy /= xl;
  xz /= xl;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}

function multiply(out, a, b) {
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[col * 4 + row] =
        a[row] * b[col * 4] +
        a[4 + row] * b[col * 4 + 1] +
        a[8 + row] * b[col * 4 + 2] +
        a[12 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

const CUBE_CORNERS = [
  [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1],
  [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1],
];
const CUBE_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('HOLLOWFLIP needs WebGL2, which this browser did not provide.');

  const chunkProgram = makeProgram(gl, CHUNK_VS, CHUNK_FS);
  const skyProgram = makeProgram(gl, SKY_VS, SKY_FS);
  const billboardProgram = makeProgram(gl, BILLBOARD_VS, BILLBOARD_FS);
  const lineProgram = makeProgram(gl, LINE_VS, LINE_FS);

  const uniforms = {
    chunk: {
      viewProj: gl.getUniformLocation(chunkProgram, 'uViewProj'),
      tiles: gl.getUniformLocation(chunkProgram, 'uTiles'),
      eye: gl.getUniformLocation(chunkProgram, 'uEye'),
      fogColor: gl.getUniformLocation(chunkProgram, 'uFogColor'),
      fogDensity: gl.getUniformLocation(chunkProgram, 'uFogDensity'),
      time: gl.getUniformLocation(chunkProgram, 'uTime'),
    },
    sky: {
      right: gl.getUniformLocation(skyProgram, 'uRight'),
      up: gl.getUniformLocation(skyProgram, 'uUp'),
      forward: gl.getUniformLocation(skyProgram, 'uForward'),
      tanHalf: gl.getUniformLocation(skyProgram, 'uTanHalf'),
      aspect: gl.getUniformLocation(skyProgram, 'uAspect'),
      time: gl.getUniformLocation(skyProgram, 'uTime'),
      band: gl.getUniformLocation(skyProgram, 'uBand'),
      deep: gl.getUniformLocation(skyProgram, 'uDeep'),
      upper: gl.getUniformLocation(skyProgram, 'uUpper'),
    },
    billboard: {
      viewProj: gl.getUniformLocation(billboardProgram, 'uViewProj'),
      right: gl.getUniformLocation(billboardProgram, 'uRight'),
      up: gl.getUniformLocation(billboardProgram, 'uUp'),
      additive: gl.getUniformLocation(billboardProgram, 'uAdditive'),
    },
    line: {
      viewProj: gl.getUniformLocation(lineProgram, 'uViewProj'),
      color: gl.getUniformLocation(lineProgram, 'uColor'),
      alpha: gl.getUniformLocation(lineProgram, 'uAlpha'),
    },
  };

  // The block art, uploaded as one 2D texture array: one layer per tile, so a face never bleeds.
  const tiles = createTextureLayers();
  const tileTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tileTexture);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, TILE_SIZE, TILE_SIZE, TILE_COUNT, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  tiles.layers.forEach((layer, i) => {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TILE_SIZE, TILE_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, layer);
  });
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // One index buffer of quad patterns is shared by every chunk.
  const indices = new Uint32Array(MAX_QUADS * 6);
  for (let q = 0; q < MAX_QUADS; q += 1) {
    const v = q * 4;
    const o = q * 6;
    indices[o] = v;
    indices[o + 1] = v + 1;
    indices[o + 2] = v + 2;
    indices[o + 3] = v;
    indices[o + 4] = v + 2;
    indices[o + 5] = v + 3;
  }
  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  // A full-screen triangle strip for the sky.
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const billboardVao = gl.createVertexArray();
  gl.bindVertexArray(billboardVao);
  const billboardBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, billboardBuffer);
  const stride = 11 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 40);

  const lineVao = gl.createVertexArray();
  gl.bindVertexArray(lineVao);
  const lineBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const builder = createMeshBuilder();
  const chunks = new Map();
  const pending = new Set();
  let worldRef = null;
  let lastSeed = null;
  let width = 1;
  let height = 1;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (w !== width || h !== height) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
    }
  }

  function rebuildChunk(key) {
    const cx = key % worldRef.chunksX;
    const cz = Math.floor(key / worldRef.chunksX);
    meshChunk(worldRef, cx, cz, builder);
    let chunk = chunks.get(key);
    if (!chunk) {
      chunk = { vao: gl.createVertexArray(), buffer: gl.createBuffer(), quads: 0 };
      gl.bindVertexArray(chunk.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, chunk.buffer);
      const stride = 36;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 28);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 1, gl.FLOAT, false, stride, 32);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
      gl.bindVertexArray(null);
      chunks.set(key, chunk);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, chunk.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, builder.array, gl.STATIC_DRAW);
    chunk.quads = Math.min(builder.quads, MAX_QUADS);
  }

  function buildPending(world, budget) {
    worldRef = world;
    // A freshly generated world must land in one frame, or the first frames would show the old one.
    if (lastSeed !== world.worldState.seed) {
      lastSeed = world.worldState.seed;
      budget = 64;
    }
    for (const key of world.takeDirty()) pending.add(key);
    let built = 0;
    for (const key of pending) {
      if (built >= budget) break;
      pending.delete(key);
      rebuildChunk(key);
      built += 1;
    }
  }

  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProj = new Float32Array(16);

  function drawSky(yaw, pitch, fov, aspect, time) {
    const cp = Math.cos(pitch);
    const forward = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    gl.useProgram(skyProgram);
    gl.uniform3fv(uniforms.sky.right, right);
    gl.uniform3fv(uniforms.sky.up, up);
    gl.uniform3fv(uniforms.sky.forward, forward);
    gl.uniform1f(uniforms.sky.tanHalf, Math.tan(fov / 2));
    gl.uniform1f(uniforms.sky.aspect, aspect);
    gl.uniform1f(uniforms.sky.time, time);
    gl.uniform3fv(uniforms.sky.band, SKY_COLORS.band);
    gl.uniform3fv(uniforms.sky.deep, SKY_COLORS.deep);
    gl.uniform3fv(uniforms.sky.upper, SKY_COLORS.upper);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return { forward, right, up };
  }

  function drawBox(x, y, z, color, alpha, expand) {
    const data = BOX_DATA;
    let p = 0;
    for (const [a, b] of CUBE_EDGES) {
      for (const corner of [CUBE_CORNERS[a], CUBE_CORNERS[b]]) {
        data[p] = x - expand + corner[0] * (1 + expand * 2);
        data[p + 1] = y - expand + corner[1] * (1 + expand * 2);
        data[p + 2] = z - expand + corner[2] * (1 + expand * 2);
        p += 3;
      }
    }
    gl.useProgram(lineProgram);
    gl.uniformMatrix4fv(uniforms.line.viewProj, false, viewProj);
    gl.uniform3fv(uniforms.line.color, color);
    gl.uniform1f(uniforms.line.alpha, alpha);
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, 24);
  }

  function drawBillboards(output, additive) {
    const data = additive ? output.glowData : output.debrisData;
    const count = additive ? output.glowCount : output.debrisCount;
    if (count === 0) return;
    gl.useProgram(billboardProgram);
    gl.uniformMatrix4fv(uniforms.billboard.viewProj, false, viewProj);
    gl.uniform3fv(uniforms.billboard.right, output.right);
    gl.uniform3fv(uniforms.billboard.up, output.up);
    gl.uniform1f(uniforms.billboard.additive, additive ? 1 : 0);
    gl.bindVertexArray(billboardVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, billboardBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, count * 6);
  }

  /** Rodrigues: rotate `vector` around the unit axis `axis` by `angle` radians, in place. */
  function rollVector(vector, axis, angle) {
    if (!angle) return vector;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dot = vector[0] * axis[0] + vector[1] * axis[1] + vector[2] * axis[2];
    const cross = [
      axis[1] * vector[2] - axis[2] * vector[1],
      axis[2] * vector[0] - axis[0] * vector[2],
      axis[0] * vector[1] - axis[1] * vector[0],
    ];
    for (let i = 0; i < 3; i += 1) vector[i] = vector[i] * cos + cross[i] * sin + axis[i] * dot * (1 - cos);
    return vector;
  }

  /**
   * Paint one frame. `scene` is { world, camera: {x, y, z, yaw, pitch}, time, fx, selection }.
   * `fx` supplies billboards; `selection` names the target block and the ghost placement cell.
   */
  function draw(scene) {
    resize();
    const { world, camera, time, fx, selection } = scene;
    const fog = scene.fog ?? FOG.floor;
    buildPending(world, chunks.size === 0 ? 40 : 3);

    const aspect = width / height;
    perspective(proj, PLAYER.fov, aspect, 0.08, 260);
    const cp = Math.cos(camera.pitch);
    const dirX = Math.sin(camera.yaw) * cp;
    const dirY = Math.sin(camera.pitch);
    const dirZ = -Math.cos(camera.yaw) * cp;
    const right = [Math.cos(camera.yaw), 0, Math.sin(camera.yaw)];
    const up = rollVector([
      right[1] * dirZ - right[2] * dirY,
      right[2] * dirX - right[0] * dirZ,
      right[0] * dirY - right[1] * dirX,
    ], [dirX, dirY, dirZ], camera.roll ?? 0);
    lookAt(view, camera.x, camera.y, camera.z, dirX, dirY, dirZ, up[0], up[1], up[2]);
    multiply(viewProj, proj, view);

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    drawSky(camera.yaw, camera.pitch, PLAYER.fov, aspect, time);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(chunkProgram);
    gl.uniformMatrix4fv(uniforms.chunk.viewProj, false, viewProj);
    gl.uniform1i(uniforms.chunk.tiles, 0);
    gl.uniform3f(uniforms.chunk.eye, camera.x, camera.y, camera.z);
    gl.uniform3fv(uniforms.chunk.fogColor, hexToRgb(fog.color));
    gl.uniform1f(uniforms.chunk.fogDensity, fog.density);
    gl.uniform1f(uniforms.chunk.time, time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tileTexture);
    for (const chunk of chunks.values()) {
      if (chunk.quads === 0) continue;
      gl.bindVertexArray(chunk.vao);
      gl.drawElements(gl.TRIANGLES, chunk.quads * 6, gl.UNSIGNED_INT, 0);
    }

    if (fx) {
      const output = fx.build(right, up);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      drawBillboards(output, false);
      gl.blendFunc(gl.ONE, gl.ONE);
      drawBillboards(output, true);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }

    if (selection) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      if (selection.hit) drawBox(selection.hit.x, selection.hit.y, selection.hit.z, [1, 1, 1], 0.85, 0.004);
      if (selection.ghost) drawBox(selection.ghost.x, selection.ghost.y, selection.ghost.z, [0.55, 0.95, 1], 0.7, 0.004);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  return { draw, resize };
}
