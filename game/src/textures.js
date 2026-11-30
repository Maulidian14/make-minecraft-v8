// The game's own block art: 21 tiles of 32x32 painted pixel by pixel at load, so the whole look is
// procedural and the entry ships no image. Floor tiles are warm noon daylight, ceiling tiles cold
// violet and teal, and the beacon the only hot amber in the world.
import { PALETTE, TILE_COUNT, TILE_SIZE } from './config.js';
import { createRandom } from './random.js';

const SIZE = TILE_SIZE;

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

const GRASS = rgb(PALETTE.grass);
const GRASS_LIT = rgb(PALETTE.grassLit);
const GRASS_DARK = rgb(PALETTE.grassShadow);
const DIRT = rgb(PALETTE.soil);
const STONE = rgb(PALETTE.rock);
const WATER = rgb(PALETTE.water);
const WATER_LIT = rgb(PALETTE.waterLit);
const BASALT = rgb(PALETTE.basalt);
const BASALT_LIT = rgb(PALETTE.basaltLit);
const BASALT_DARK = rgb(PALETTE.basaltShadow);
const AMETHYST = rgb(PALETTE.amethyst);
const AMETHYST_CORE = rgb(PALETTE.amethystCore);
const TEAL = rgb(PALETTE.teal);
const VINE = rgb(PALETTE.vine);
const VINE_TIP = rgb(PALETTE.vineTip);
const BEACON = rgb(PALETTE.beacon);
const BEACON_CORE = rgb(PALETTE.beaconCore);
const BEACON_FALL = rgb(PALETTE.beaconFall);
const SHARD = rgb(PALETTE.shard);
const MOSS = [47, 95, 99];

const blend = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/** A colour `amount` of the way toward black or white, picked by the random field. */
function vary(base, random, amount) {
  const t = (random() - 0.5) * 2 * amount;
  return blend(base, t < 0 ? [10, 10, 20] : [255, 255, 255], Math.abs(t));
}

/** A full tile of `base`, broken up by `grain` single-pixel specks of a second colour. */
function speckle(set, random, base, grain, count, amount = 0.5) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(base, random, 0.1));
  for (let i = 0; i < count; i += 1) {
    set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(base, grain, amount));
  }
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

function grassTop(set, random) {
  speckle(set, random, GRASS, GRASS_LIT, 90, 0.55);
  for (let i = 0; i < 80; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(GRASS, GRASS_DARK, 0.6));
  for (let i = 0; i < 16; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(GRASS, GRASS_DARK, 0.5));
    set(x + 1, y, blend(GRASS, GRASS_DARK, 0.3));
  }
}

function grassSide(set, random) {
  const lip = [];
  for (let x = 0; x < SIZE; x += 1) lip.push(7 + Math.floor(random() * 6));
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (y < lip[x]) set(x, y, vary(GRASS, random, 0.12));
      else if (y === lip[x]) set(x, y, blend(GRASS, GRASS_DARK, 0.55));
      else if (y === lip[x] + 1) set(x, y, blend(DIRT, [60, 42, 30], 0.35));
      else set(x, y, vary(DIRT, random, 0.14));
    }
  }
  for (let i = 0; i < 24; i += 1) set(Math.floor(random() * SIZE), 12 + Math.floor(random() * 20), blend(DIRT, [150, 116, 88], 0.45));
}

function dirt(set, random) {
  speckle(set, random, DIRT, [92, 66, 48], 30, 0.6);
  for (let i = 0; i < 20; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(DIRT, [152, 118, 88], 0.5));
}

function stone(set, random) {
  speckle(set, random, STONE, [158, 165, 184], 18, 0.5);
  for (let i = 0; i < 5; i += 1) {
    let x = Math.floor(random() * SIZE);
    let y = Math.floor(random() * SIZE);
    for (let d = 0; d < 6; d += 1) {
      set(x, y, blend(STONE, [104, 110, 126], 0.55));
      x += random() < 0.6 ? 1 : 0;
      y += 1;
    }
  }
}

function deep(set, random) {
  speckle(set, random, [92, 100, 122], [122, 132, 158], 20, 0.55);
}

function logSide(set, random) {
  const tone = [];
  for (let x = 0; x < SIZE; x += 1) tone.push((random() - 0.5) * 0.24);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const base = blend([105, 76, 50], tone[x] < 0 ? [72, 51, 34] : [148, 111, 74], Math.abs(tone[x]));
      set(x, y, vary(base, random, 0.05));
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const cx = 6 + Math.floor(random() * 20);
    const cy = 5 + Math.floor(random() * 22);
    set(cx, cy, blend([105, 76, 50], [170, 133, 92], 0.7));
    set(cx + 1, cy + 1, blend([105, 76, 50], [62, 43, 29], 0.7));
  }
}

function logTop(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const ring = Math.sin(d * 1.75) * 0.5 + 0.5;
      const color = blend([126, 92, 60], [178, 140, 96], ring * 0.8);
      set(x, y, d > 15.2 ? blend(color, [74, 54, 37], 0.5) : vary(color, random, 0.04));
    }
  }
}

function leaf(set, random) {
  const base = [78, 122, 68];
  speckle(set, random, base, [128, 172, 92], 60, 0.6);
  for (let i = 0; i < 34; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend(base, [34, 60, 36], 0.65));
}

function pine(set, random) {
  const base = [44, 87, 68];
  speckle(set, random, base, [76, 128, 96], 44, 0.6);
  for (let i = 0; i < 44; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(base, [24, 48, 40], 0.6));
    set(x + 1, y + 1, blend(base, [92, 146, 108], 0.4));
  }
}

function shard(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const facet = (x + Math.round(y * 0.55)) % 9;
      let color = blend(SHARD, [40, 140, 170], facet < 1 ? 0.5 : 0.08);
      if (facet >= 4 && facet <= 5) color = blend(color, [180, 250, 255], 0.6);
      if (d < 5) color = blend(color, [235, 255, 255], 0.85);
      if (d > 13) color = blend(color, [30, 110, 140], 0.45);
      set(x, y, vary(color, random, 0.04));
    }
  }
}

function ash(set, random) {
  speckle(set, random, [198, 199, 193], [232, 233, 226], 26, 0.7);
  for (let i = 0; i < 18; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), [146, 148, 142]);
}

function moss(set, random) {
  speckle(set, random, MOSS, [86, 150, 138], 50, 0.7);
  for (let i = 0; i < 40; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(MOSS, [28, 62, 66], 0.7));
    if (random() < 0.5) set(x + 1, y, blend(MOSS, [104, 168, 152], 0.4));
  }
}

function mossSide(set, random) {
  const lip = [];
  for (let x = 0; x < SIZE; x += 1) lip.push(12 + Math.floor(random() * 6));
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (y < lip[x]) set(x, y, vary(MOSS, random, 0.14));
      else if (y === lip[x]) set(x, y, blend(MOSS, [24, 52, 58], 0.6));
      else set(x, y, vary(BASALT_LIT, random, 0.12));
    }
  }
  for (let i = 0; i < 22; i += 1) set(Math.floor(random() * SIZE), 18 + Math.floor(random() * 13), blend(BASALT, [92, 84, 126], 0.5));
}

function basalt(set, random) {
  speckle(set, random, BASALT, BASALT_DARK, 30, 0.55);
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(BASALT, BASALT_LIT, 0.55));
    if (random() < 0.4) set(x, y + 1, blend(BASALT, BASALT_LIT, 0.3));
  }
  for (let i = 0; i < 4; i += 1) {
    let x = Math.floor(random() * SIZE);
    let y = Math.floor(random() * SIZE);
    for (let d = 0; d < 5; d += 1) {
      set(x, y, blend(BASALT, [70, 56, 108], 0.45));
      x += random() < 0.7 ? 1 : 0;
      y += 1;
    }
  }
}

function amethyst(set, random) {
  speckle(set, random, [78, 62, 128], AMETHYST, 40, 0.65);
  for (let i = 0; i < 5; i += 1) {
    const cx = Math.floor(random() * SIZE);
    const cy = Math.floor(random() * SIZE);
    for (let d = 0; d < 6; d += 1) {
      set(cx + Math.floor(random() * 3) - 1, cy + d, blend(AMETHYST, AMETHYST_CORE, 0.45 + random() * 0.4));
    }
  }
  for (let i = 0; i < 10; i += 1) set(Math.floor(random() * SIZE), Math.floor(random() * SIZE), blend([78, 62, 128], AMETHYST_CORE, 0.8));
}

function crystal(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const shaft = Math.abs(Math.sin((x - y * 0.6) * 0.7));
      let color = blend([20, 92, 88], TEAL, 0.35 + shaft * 0.5);
      if (d < 6) color = blend(color, [210, 255, 246], 0.7);
      if (d > 13) color = blend(color, [16, 66, 70], 0.5);
      set(x, y, vary(color, random, 0.05));
    }
  }
}

function vine(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary([24, 58, 52], random, 0.16));
  for (let stem = 0; stem < 4; stem += 1) {
    let x = 4 + Math.floor(random() * 24);
    for (let y = 0; y < SIZE; y += 1) {
      set(x, y, vary(VINE, random, 0.14));
      if (random() < 0.22) set(x + (random() < 0.5 ? -1 : 1), y, blend(VINE, VINE_TIP, 0.6));
      if (random() < 0.14) x += random() < 0.5 ? -1 : 1;
      if (random() < 0.06) set(x, y, VINE_TIP);
    }
  }
}

function water(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    const band = Math.sin(y * 0.9) * 0.5 + 0.5;
    for (let x = 0; x < SIZE; x += 1) {
      const ripple = Math.sin((x + y * 1.6) * 0.55) * 0.5 + 0.5;
      const color = blend(blend(WATER, [30, 96, 130], band * 0.35), WATER_LIT, ripple * ripple * 0.42);
      set(x, y, vary(color, random, 0.04));
    }
  }
  for (let i = 0; i < 12; i += 1) {
    const x = Math.floor(random() * SIZE);
    const y = Math.floor(random() * SIZE);
    set(x, y, blend(WATER_LIT, [255, 255, 255], 0.55));
    set(x + 1, y, blend(WATER_LIT, WATER, 0.4));
  }
}

function beacon(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const brace = (x + y) % 16 < 2 || (x - y + SIZE) % 16 < 2;
      const color = brace ? blend(BEACON_FALL, [110, 58, 18], 0.45) : blend(BEACON, BEACON_FALL, 0.18);
      set(x, y, vary(color, random, 0.06));
    }
  }
}

/** The ceiling's own foliage: violet scallops with teal frost, so no floor green hangs overhead. */
function rimeLeaf(set, random) {
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) set(x, y, vary(blend(BASALT, BASALT_DARK, 0.5), random, 0.16));
  for (let i = 0; i < 26; i += 1) {
    const ox = Math.floor(random() * SIZE);
    const oy = Math.floor(random() * SIZE);
    const r = 2 + Math.floor(random() * 4);
    for (let y = -r; y <= r; y += 1) {
      for (let x = -r; x <= r; x += 1) {
        if (x * x + y * y > r * r) continue;
        const px = (ox + x + SIZE) % SIZE;
        const py = (oy + y + SIZE) % SIZE;
        set(px, py, vary(blend(BASALT, AMETHYST, random() < 0.2 ? 0.85 : 0.45), random, 0.18));
      }
    }
  }
  for (let i = 0; i < 16; i += 1) {
    const px = Math.floor(random() * SIZE);
    const py = Math.floor(random() * SIZE);
    set(px, py, blend(AMETHYST_CORE, TEAL, random() * 0.55));
  }
}

function beaconLit(set, random) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      const color = blend(BEACON, BEACON_CORE, Math.max(0, 1 - d / 15));
      set(x, y, vary(color, random, 0.04));
    }
  }
}

/**
 * Paint every tile once. The array's order is the layer order the shader samples, so a block face
 * names a layer number from config's TILE table.
 */
export function createTextureLayers() {
  const painters = [
    grassTop, grassSide, dirt, stone, deep, logSide, logTop, leaf, shard, ash, moss, mossSide,
    basalt, amethyst, crystal, vine, water, beacon, beaconLit, pine, rimeLeaf,
  ];
  // A missing painter would shift every later layer and paint the wrong block, silently: refuse it.
  if (painters.length !== TILE_COUNT) {
    throw new Error(`textures: ${painters.length} painters for ${TILE_COUNT} tile layers`);
  }
  const layers = painters.map((paint, i) => tile(0x51f3 + i * 977, paint));
  return { layers, count: TILE_COUNT, size: SIZE };
}
