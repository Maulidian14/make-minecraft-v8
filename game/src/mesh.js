// The chunk mesher: one triangle soup per 16x16 chunk, with hidden faces dropped and every vertex
// darkened by its ambient occlusion against the neighbours in the face's plane.
import { AIR, BLOCKS } from './config.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Each face: its normal, its four corners counter-clockwise from outside, their UVs, and its light. */
const FACES = [
  { n: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], shade: 0.86, slot: 1 },
  { n: [-1, 0, 0], v: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], uv: [[0, 0], [0, 1], [1, 1], [1, 0]], shade: 0.86, slot: 1 },
  { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 1.0, slot: 0 },
  { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.7, slot: 2 },
  { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.79, slot: 1 },
  { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: 0.79, slot: 1 },
];

const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
for (const face of FACES) {
  const tangents = AXES.filter((axis) => dot(axis, face.n) === 0);
  face.t1 = tangents[0];
  face.t2 = tangents[1];
  face.ao = face.v.map((corner) => {
    const center = [corner[0] - 0.5, corner[1] - 0.5, corner[2] - 0.5];
    return [Math.sign(dot(center, face.t1)), Math.sign(dot(center, face.t2))];
  });
}

const AO = [0.62, 0.76, 0.9, 1];

/** A stable 0..1 value per block, so two stone blocks never look quite identical. */
function blockTint(x, y, z) {
  const value = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return 0.9 + (value - Math.floor(value)) * 0.2;
}

/** A growable float buffer for one chunk's vertices: x, y, z, u, v, layer, shade, emit, tint. */
export function createMeshBuilder() {
  let data = new Float32Array(1 << 18);
  let length = 0;
  const ensure = (extra) => {
    if (length + extra <= data.length) return;
    const bigger = new Float32Array(Math.max(data.length * 2, length + extra));
    bigger.set(data.subarray(0, length));
    data = bigger;
  };
  return {
    reset() {
      length = 0;
    },
    push(p, uv, layer, shade, emit, tint) {
      ensure(9);
      data[length] = p[0];
      data[length + 1] = p[1];
      data[length + 2] = p[2];
      data[length + 3] = uv[0];
      data[length + 4] = uv[1];
      data[length + 5] = layer;
      data[length + 6] = shade;
      data[length + 7] = emit;
      data[length + 8] = tint;
      length += 9;
    },
    get array() {
      return data.subarray(0, length);
    },
    get quads() {
      return length / 36;
    },
  };
}

function occlusion(world, bx, by, bz, face, index) {
  const [sa, sb] = face.ao[index];
  const t1 = face.t1;
  const t2 = face.t2;
  const a = world.get(bx + t1[0] * sa, by + t1[1] * sa, bz + t1[2] * sa) !== AIR ? 1 : 0;
  const b = world.get(bx + t2[0] * sb, by + t2[1] * sb, bz + t2[2] * sb) !== AIR ? 1 : 0;
  if (a && b) return 0;
  const c = world.get(bx + t1[0] * sa + t2[0] * sb, by + t1[1] * sa + t2[1] * sb, bz + t1[2] * sa + t2[2] * sb) !== AIR ? 1 : 0;
  return 3 - (a + b + c);
}

/** Rebuild one chunk's geometry into `builder`; the caller uploads `builder.array`. */
export function meshChunk(world, chunkX, chunkZ, builder) {
  builder.reset();
  const size = world.chunkSize;
  const x0 = chunkX * size;
  const z0 = chunkZ * size;
  const xEnd = Math.min(x0 + size, world.width);
  const zEnd = Math.min(z0 + size, world.depth);
  for (let y = 0; y < world.height; y += 1) {
    for (let z = z0; z < zEnd; z += 1) {
      for (let x = x0; x < xEnd; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const block = BLOCKS[id];
        const tint = blockTint(x, y, z);
        for (let f = 0; f < FACES.length; f += 1) {
          const face = FACES[f];
          const bx = x + face.n[0];
          const by = y + face.n[1];
          const bz = z + face.n[2];
          if (world.get(bx, by, bz) !== AIR) continue;
          const layer = block.tiles[face.slot];
          const emit = block.emissive;
          for (let k = 0; k < 4; k += 1) {
            const corner = face.v[k];
            // Light-emitting blocks never sink into their darkest corner, though they keep the face
            // shading and the tile's own texture: a beacon lit flat loses its braces and its facets.
            const occlusionShade = AO[occlusion(world, bx, by, bz, face, k)];
            const shade = face.shade * (emit > 0 ? Math.max(0.72, occlusionShade) : occlusionShade);
            builder.push([x + corner[0], y + corner[1], z + corner[2]], face.uv[k], layer, shade, emit, tint);
          }
        }
      }
    }
  }
  return builder;
}
