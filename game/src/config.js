// Every tuning number and the block table of HOLLOWFLIP, a voxel sandbox played inside a hollow
// world that has a floor and a ceiling. The player can invert gravity and walk on the ceiling's
// underside, so "down" is a resource, not a direction. Units: blocks and seconds.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The hollow's size, in blocks, and the size of a mesh chunk's footprint. */
export const WORLD = {
  x: 96,
  y: 72,
  z: 96,
  chunk: 16,
  floorSurface: 21,
  ceilingUnder: 45,
};

/** The explorer: a box that walks, jumps and hangs. Gravity always pulls it along `gravityDir`. */
export const PLAYER = {
  width: 0.62,
  depth: 0.62,
  height: 1.78,
  eye: 1.62,
  walk: 5.4,
  sprint: 8.4,
  jump: 8.6,
  gravity: 26,
  terminal: 26,
  reach: 6.2,
  sensitivity: 0.0022,
  fov: (66 * Math.PI) / 180,
};

/** Flux: the charge that holds you to the ceiling. It drains while inverted and refills on the floor. */
export const FLUX = {
  max: 100,
  flipCost: 14,
  minToFlip: 38,
  drain: 7,
  recharge: 6,
  shardGain: 22,
  lowAt: 25,
};

/** How many lumen shards a hollow hides, and what one is worth. */
export const SHARDS = 12;
export const SCORE = { floorShard: 100, ceilingShard: 200, winBase: 1200, winPerSecond: 4 };

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const DEEP = 4;
export const WOOD = 5;
export const LEAF = 6;
export const SHARD = 7;
export const ASH = 8;
export const MOSS = 9;

/** Texture layer indices: each block face names one layer of the texture array. */
export const TILE = {
  grassTop: 0,
  grassSide: 1,
  dirt: 2,
  stone: 3,
  deep: 4,
  logSide: 5,
  logTop: 6,
  leaf: 7,
  shard: 8,
  ash: 9,
  moss: 10,
  mossSide: 11,
};
export const TILE_COUNT = 12;
export const TILE_SIZE = 32;

/**
 * Every block kind. `tiles` is [top (+Y), side (+-X, +-Z), bottom (-Y)] facing a texture layer.
 * `drop` is what mining it puts in the pack, `solid` whether the body collides, `loose` whether
 * gravity pulls it a block at a time, and `swatch` the colour the HUD draws for it.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, loose: false, tiles: [TILE.stone, TILE.stone, TILE.stone], drop: AIR, swatch: '#000000', emissive: false },
  { name: 'Sod', solid: true, loose: false, tiles: [TILE.grassTop, TILE.grassSide, TILE.dirt], drop: DIRT, swatch: '#5f9e63', emissive: false },
  { name: 'Loam', solid: true, loose: false, tiles: [TILE.dirt, TILE.dirt, TILE.dirt], drop: DIRT, swatch: '#7a5a42', emissive: false },
  { name: 'Grey rock', solid: true, loose: false, tiles: [TILE.stone, TILE.stone, TILE.stone], drop: STONE, swatch: '#8f96a8', emissive: false },
  { name: 'Deep rock', solid: true, loose: false, tiles: [TILE.deep, TILE.deep, TILE.deep], drop: STONE, swatch: '#5b6478', emissive: false },
  { name: 'Timber', solid: true, loose: false, tiles: [TILE.logTop, TILE.logSide, TILE.logTop], drop: WOOD, swatch: '#6f5136', emissive: false },
  { name: 'Canopy', solid: true, loose: false, tiles: [TILE.leaf, TILE.leaf, TILE.leaf], drop: AIR, swatch: '#3f7f5e', emissive: false },
  { name: 'Lumen shard', solid: true, loose: false, tiles: [TILE.shard, TILE.shard, TILE.shard], drop: AIR, swatch: '#6ff0ff', emissive: true },
  { name: 'Ash', solid: true, loose: true, tiles: [TILE.ash, TILE.ash, TILE.ash], drop: ASH, swatch: '#c6c7c1', emissive: false },
  { name: 'Moss', solid: true, loose: false, tiles: [TILE.dirt, TILE.mossSide, TILE.moss], drop: DIRT, swatch: '#35655a', emissive: false },
];

/** The four blocks the pack holds, in hotbar order. */
export const HOTBAR = [DIRT, STONE, WOOD, ASH];

/** What a fresh pack starts with, and how much of one kind it can hold. */
export const START_PACK = { [DIRT]: 20, [STONE]: 12, [WOOD]: 8, [ASH]: 6 };
export const PACK_MAX = 99;

/** The sky's colours: a luminous band around the middle of the hollow, dark above and below. */
export const SKY = {
  band: '#6fa6d2',
  deep: '#070d19',
  upper: '#1b2c4e',
  fog: '#7ba3c4',
  fogNear: 74,
  fogFar: 196,
};

export const SAVE_KEY = 'hollowflip-best';
