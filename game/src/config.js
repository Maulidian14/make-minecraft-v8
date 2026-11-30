// Every tuning number, colour and block of HOLLOWFLIP: a voxel sandbox in a hollow with a floor
// world, a ceiling world and a gravity flip between them. Units are blocks and seconds.

/** The fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** The hollow's size in blocks, the mesh chunk footprint, and the two surfaces' heights. */
export const WORLD = {
  x: 96,
  y: 80,
  z: 96,
  chunk: 16,
  floorSurface: 21,
  ceilingUnder: 58,
  seed: 20261129,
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
  warnAt: 40,
  dangerAt: 18,
};

/** How many lumen shards a hollow hides, and what one is worth. */
export const SHARDS = 12;
export const SCORE = { floorShard: 100, ceilingShard: 200, winBase: 1200, winPerSecond: 4 };

/** The flip's camera roll (radians) and how long it takes to settle, plus the screen flash. */
export const FLIP = { roll: 0.09, settle: 0.34, flash: 0.14 };

/**
 * The locked palette. Floor world is warm daylight, ceiling world is cold violet and teal, and the
 * only hot colours in the hollow belong to the goal: beacon amber and shard cyan.
 */
export const PALETTE = {
  grass: '#6FA34A',
  grassLit: '#8CC45B',
  grassShadow: '#4E7A34',
  soil: '#6B4A2F',
  rock: '#8E949C',
  water: '#2E7FA8',
  waterLit: '#8FD8F0',
  sun: '#FFE9C4',
  sky: '#9FD4E8',
  horizon: '#F6D9A8',
  basalt: '#2A2340',
  basaltLit: '#3E3760',
  basaltShadow: '#191430',
  amethyst: '#7B5CFF',
  amethystCore: '#B49BFF',
  teal: '#35E0C8',
  vine: '#2F7A5E',
  vineTip: '#46A37E',
  beacon: '#FFD166',
  beaconCore: '#FFF6D8',
  beaconFall: '#FF9E3D',
  shard: '#7CF5FF',
  shardCore: '#FFFFFF',
  flux: '#46E6B0',
  fluxWarn: '#FFB020',
  fluxDanger: '#FF4D6D',
  ink: '#F2F5FA',
  scrim: '#0B0A12',
};

/** The hazy outside behind the hollow: a warm horizon under a cool sky, never black. */
export const SKY = { deep: '#3d5f80', band: '#f6d9a8', upper: '#9fd4e8' };

/** FogExp2 per staging mood: colour and density. The ceiling haze is violet, the floor haze cool. */
export const FOG = {
  floor: { color: '#a9c4ca', density: 0.0058 },
  ceiling: { color: '#332c4e', density: 0.0082 },
  title: { color: '#9fbcc6', density: 0.005 },
};

/** The beacon: the goal made visible. Its tall lattice runs from the floor up toward the ceiling,
 * and the cage is a block wider than the shaft, so the lit capital reads as a capital at range. */
export const BEACON = {
  height: 24,
  cageHalf: 3,
  cageHeight: 5,
  plinth: 3,
};

/** Landmark sizes and counts. Each one is a destination, not decoration. */
export const SITES = {
  spurReach: 7,
  spurHeight: 5,
  archSpan: 12,
  archHeight: 12,
  archFrom: 21,
  archSide: -14,
  towerHeight: 19,
  towerRadius: 3,
  floorCrystals: 4,
  ceilingCrystals: 8,
  vines: 90,
  vineMin: 2,
  vineMax: 8,
  boulders: 26,
  trees: 20,
  treesTries: 900,
  ceilingTrees: 12,
  ceilingTreesTries: 800,
  pools: 2,
  islets: 10,
  stalactites: 700,
  ashPockets: 7,
};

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
export const BASALT = 10;
export const AMETHYST = 11;
export const CRYSTAL = 12;
export const VINE = 13;
export const WATER = 14;
export const BEACON_STONE = 15;
export const BEACON_LIT = 16;
export const PINE = 17;
export const RIME = 18;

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
  basalt: 12,
  amethyst: 13,
  crystal: 14,
  vine: 15,
  water: 16,
  beacon: 17,
  beaconLit: 18,
  pine: 19,
  rimeLeaf: 20,
};
export const TILE_COUNT = 21;
export const TILE_SIZE = 32;

/**
 * Every block kind. `tiles` is [top (+Y), side (+-X, +-Z), bottom (-Y)] facing a texture layer.
 * `drop` is what mining it puts in the pack, `solid` whether the body collides, `loose` whether
 * gravity pulls it a block at a time, `emissive` the glow style (0 none, 1 shard, 2 amber, 3 gold,
 * 4 teal) and `swatch` the colour the HUD draws for it.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, loose: false, tiles: [TILE.stone, TILE.stone, TILE.stone], drop: AIR, swatch: '#000000', emissive: 0 },
  { name: 'Sod', solid: true, loose: false, tiles: [TILE.grassTop, TILE.grassSide, TILE.dirt], drop: DIRT, swatch: '#6fa34a', emissive: 0 },
  { name: 'Loam', solid: true, loose: false, tiles: [TILE.dirt, TILE.dirt, TILE.dirt], drop: DIRT, swatch: '#6b4a2f', emissive: 0 },
  { name: 'Grey rock', solid: true, loose: false, tiles: [TILE.stone, TILE.stone, TILE.stone], drop: STONE, swatch: '#8e949c', emissive: 0 },
  { name: 'Deep rock', solid: true, loose: false, tiles: [TILE.deep, TILE.deep, TILE.deep], drop: STONE, swatch: '#5b6478', emissive: 0 },
  { name: 'Timber', solid: true, loose: false, tiles: [TILE.logTop, TILE.logSide, TILE.logTop], drop: WOOD, swatch: '#6f5136', emissive: 0 },
  { name: 'Canopy', solid: true, loose: false, tiles: [TILE.leaf, TILE.leaf, TILE.leaf], drop: AIR, swatch: '#4e7a44', emissive: 0 },
  { name: 'Lumen shard', solid: true, loose: false, tiles: [TILE.shard, TILE.shard, TILE.shard], drop: AIR, swatch: '#7cf5ff', emissive: 1 },
  { name: 'Ash', solid: true, loose: true, tiles: [TILE.ash, TILE.ash, TILE.ash], drop: ASH, swatch: '#c6c7c1', emissive: 0 },
  { name: 'Rime', solid: true, loose: false, tiles: [TILE.moss, TILE.mossSide, TILE.moss], drop: AIR, swatch: '#35655a', emissive: 0 },
  { name: 'Basalt', solid: true, loose: false, tiles: [TILE.basalt, TILE.basalt, TILE.basalt], drop: STONE, swatch: '#3e3760', emissive: 0 },
  { name: 'Amethyst', solid: true, loose: false, tiles: [TILE.amethyst, TILE.amethyst, TILE.amethyst], drop: STONE, swatch: '#7b5cff', emissive: 0 },
  { name: 'Crystal', solid: true, loose: false, tiles: [TILE.crystal, TILE.crystal, TILE.crystal], drop: AIR, swatch: '#35e0c8', emissive: 4 },
  { name: 'Vine', solid: false, loose: false, tiles: [TILE.vine, TILE.vine, TILE.vine], drop: AIR, swatch: '#2f7a5e', emissive: 0 },
  { name: 'Water', solid: false, loose: false, tiles: [TILE.water, TILE.water, TILE.water], drop: AIR, swatch: '#2e7fa8', emissive: 0 },
  { name: 'Beacon stone', solid: true, loose: false, tiles: [TILE.beacon, TILE.beacon, TILE.beacon], drop: AIR, swatch: '#ffd166', emissive: 2 },
  { name: 'Beacon light', solid: true, loose: false, tiles: [TILE.beaconLit, TILE.beaconLit, TILE.beaconLit], drop: AIR, swatch: '#fff6d8', emissive: 3 },
  { name: 'Pine', solid: true, loose: false, tiles: [TILE.pine, TILE.pine, TILE.pine], drop: AIR, swatch: '#2c5744', emissive: 0 },
  { name: 'Rime canopy', solid: true, loose: false, tiles: [TILE.rimeLeaf, TILE.rimeLeaf, TILE.rimeLeaf], drop: AIR, swatch: '#b49bff', emissive: 0 },
];

/** The four blocks the pack holds, in hotbar order. */
export const HOTBAR = [DIRT, STONE, WOOD, ASH];

/** What a fresh pack starts with, and how much of one kind it can hold. */
export const START_PACK = { [DIRT]: 20, [STONE]: 12, [WOOD]: 8, [ASH]: 6 };
export const PACK_MAX = 99;

export const SAVE_KEY = 'hollowflip-best';
