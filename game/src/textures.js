// The game's own block art: twelve 32x32 tiles painted pixel by pixel at load time, so the whole
// look is procedural and the entry ships no image files. Each tile is drawn from a seeded random
// field, which keeps it identical every run.
import { TILE_COUNT, TILE_SIZE } from './config.js';
import { createRandom } from './random.js';

const SIZE = TILE_SIZE;

const blend = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/** A colour `amount` of the way toward black or white, picked by the random field. */
function vary(base, random, amount) {
  const t = (random() - 0.5) * 2 * amount;
  return blend(base, t < 0 ? [8, 12, 18] : [255, 255, 255], Math.abs(t));
}

function tile(seed, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(SIZE, SIZE);
  const random = createRandom(seed);
  const set = (x, y, color) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const i = (y * SIZE + x) * 4;
    image.data[i] = color[0];
    image.data[i + 1] = color[1];
    image.data[i + 2] = color[2];
    image.data[i + 3] = 255;
  };
  paint(set, random);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const GRASS = [99, 164, 100];
const DIRT = [122, 90, 66];
const STONE = [143, 150, 168];
const MOSS = [46, 94, 84];
const BARK = [111, 80, 53];
const LEAF = [48, 106, 80];

function grassTop(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(GRASS, random, 0.14));
  for (let i = 0; i < 110; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(GRASS, [50, 96, 63], 0.55));
  for (let i = 0; i < 70; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(GRASS, [146, 199, 122], 0.6));
  for (let i = 0; i < 14; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(GRASS, [40, 84, 54], 0.5));
    set(x + 1, y, blend(GRASS, [40, 84, 54], 0.3));
    set(x, y + 1, blend(GRASS, [66, 120, 74], 0.4));
  }
}

function grassSide(set, random) {
  const edge = [];
  for (let x = 0; x < SIZE; x += 1) edge.push(7 + Math.floor(random() * 6));
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const lip = edge[x];
      if (y < lip) set(x, y, vary(GRASS, random, 0.14));
      else if (y === lip) set(x, y, blend(GRASS, [43, 84, 55], 0.5));
      else if (y === lip + 1) set(x, y, blend(DIRT, [63, 46, 34], 0.35));
      else set(x, y, vary(DIRT, random, 0.14));
    }
  }
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = 12 + Math.floor(random() * 20);
    set(x, y, blend(DIRT, [158, 124, 94], 0.5));
    set(x + 1, y + 1, blend(DIRT, [82, 58, 42], 0.5));
  }
}

function dirt(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(DIRT, random, 0.15));
  for (let i = 0; i < 34; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(DIRT, [92, 66, 48], 0.6));
    set(x + 1, y, blend(DIRT, [92, 66, 48], 0.4));
    set(x, y + 1, blend(DIRT, [152, 118, 88], 0.5));
  }
}

function stone(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(STONE, random, 0.1));
  for (let i = 0; i < 14; i += 1) {
    const cx = Math.floor(random() * SIZE);
    const cy = Math.floor(random() * SIZE);
    const tone = random() < 0.5 ? [158, 165, 184] : [120, 127, 146];
    for (let d = 0; d < 5; d += 1) {
      const x = cx + Math.floor(random() * 4) - 2;
      const y = cy + Math.floor(random() * 3) - 1;
      set(x, y, blend(STONE, tone, 0.5));
    }
  }
  for (let i = 0; i < 5; i += 1) {
    let x = Math.floor(random() * SIZE);
    let y = Math.floor(random() * SIZE);
    for (let d = 0; d < 6; d += 1) {
      set(x, y, blend(STONE, [96, 102, 120], 0.6));
      x += random() < 0.6 ? 1 : 0;
      y += 1;
    }
  }
}

function deep(set, random) {
  const base = [86, 95, 116];
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(base, random, 0.13));
  for (let i = 0; i < 22; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(base, random() < 0.5 ? [60, 68, 88] : [116, 128, 156], 0.6));
  }
}

function logSide(set, random) {
  const tone = [];
  for (let x = 0; x < SIZE; x += 1) tone.push((random() - 0.5) * 0.26);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const grain = Math.sin((x + y * 0.18) * 1.1) * 0.07;
      const color = blend(BARK, tone[x] < 0 ? [72, 51, 34] : [148, 111, 74], Math.abs(tone[x]) + Math.abs(grain));
      set(x, y, vary(color, random, 0.06));
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const cx = 6 + Math.floor(random() * 20);
    const cy = 5 + Math.floor(random() * 22);
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (dx * dx + dy * dy > 4) continue;
      set(cx + dx, cy + dy, blend(BARK, [66, 46, 31], 0.7));
    }
    set(cx, cy, blend(BARK, [163, 127, 88], 0.7));
  }
}

function logTop(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const ring = Math.sin(d * 1.75) * 0.5 + 0.5;
      const color = blend([126, 92, 60], [172, 137, 94], ring * 0.8);
      set(x, y, vary(color, random, 0.05));
      if (d < 3) set(x, y, blend(color, [96, 70, 46], 0.6));
      if (d > 15.2) set(x, y, blend(color, [74, 54, 37], 0.5));
    }
  }
}

function leaf(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(LEAF, random, 0.22));
  for (let i = 0; i < 60; i += 1) {
    const cx = Math.floor(random() * SIZE);
    const cy = Math.floor(random() * SIZE);
    const tone = random() < 0.55 ? [38, 92, 64] : [94, 165, 118];
    const w = 1 + Math.floor(random() * 3);
    const h = 1 + Math.floor(random() * 2);
    for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) set(cx + dx, cy + dy, blend(LEAF, tone, 0.7));
  }
  for (let i = 0; i < 30; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(LEAF, [26, 62, 46], 0.8));
}

function shard(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const facet = (x + Math.round(y * 0.55)) % 9;
      let color = blend([54, 200, 228], [36, 130, 160], facet < 1 ? 0.55 : 0.12);
      if (facet >= 4 && facet <= 5) color = blend(color, [160, 250, 255], 0.5);
      if (d < 5) color = blend(color, [210, 255, 255], 0.75);
      if (d > 13) color = blend(color, [22, 84, 110], 0.55);
      set(x, y, vary(color, random, 0.05));
    }
  }
}

function ash(set, random) {
  const base = [198, 199, 193];
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(base, random, 0.1));
  for (let i = 0; i < 46; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(base, random() < 0.5 ? [150, 151, 146] : [228, 229, 222], 0.75));
  }
  for (let i = 0; i < 8; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, [124, 126, 121]);
    set(x + 1, y + 1, [168, 170, 164]);
  }
}

function moss(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(MOSS, random, 0.16));
  for (let i = 0; i < 70; i += 1) {
    const cx = Math.floor(random() * SIZE);
    const cy = Math.floor(random() * SIZE);
    const tone = random() < 0.55 ? [37, 76, 68] : [84, 137, 118];
    set(cx, cy, blend(MOSS, tone, 0.75));
    if (random() < 0.6) set(cx + 1, cy, blend(MOSS, tone, 0.5));
    if (random() < 0.4) set(cx, cy + 1, blend(MOSS, tone, 0.4));
  }
}

function mossSide(set, random) {
  const edge = [];
  for (let x = 0; x < SIZE; x += 1) edge.push(11 + Math.floor(random() * 7));
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const lip = edge[x];
      if (y < lip) set(x, y, vary(MOSS, random, 0.16));
      else if (y === lip) set(x, y, blend(MOSS, [32, 62, 55], 0.55));
      else set(x, y, vary([92, 68, 50], random, 0.14));
    }
  }
  for (let i = 0; i < 24; i += 1) set(Math.floor(random() * SIZE), 16 + Math.floor(random() * 16), blend([92, 68, 50], [122, 94, 70], 0.6));
}

/**
 * Paint every tile once. The array's order is the layer order the shader samples, so a block face
 * names a layer number from config's TILE table.
 */
export function createTextureLayers() {
  const painters = [
    grassTop, grassSide, dirt, stone, deep, logSide, logTop, leaf, shard, ash, moss, mossSide,
  ];
  const layers = painters.map((paint, i) => tile(0x51f3 + i * 977, paint));
  return { layers, count: TILE_COUNT, size: SIZE };
}
