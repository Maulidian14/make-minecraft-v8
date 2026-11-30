// Seeded randomness: mulberry32 for the generator, and a value-noise field with fractal layers for
// the terrain. A seed reproduces a whole world, which is what makes the staged frames repeatable.

/** A golden-ratio odd constant: two seeds a step apart must not share a lattice. */
const SEED_MIX = 0x9e3779b9;

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth value-noise field in [-1, 1] from a seed. */
export function createNoise(seed) {
  const table = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) table[i] = i;
  const random = createRandom((seed ^ SEED_MIX) | 0);
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = table[i];
    table[i] = table[j];
    table[j] = swap;
  }
  const lattice = (x, y) => table[(table[x & 255] + (y & 255)) & 255] / 255;

  function noise(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = lattice(x0, y0);
    const b = lattice(x0 + 1, y0);
    const c = lattice(x0, y0 + 1);
    const d = lattice(x0 + 1, y0 + 1);
    const top = a + (b - a) * sx;
    const bottom = c + (d - c) * sx;
    return (top + (bottom - top) * sy) * 2 - 1;
  }

  /** Three noise layers, each finer and quieter; the weights sum to one, so the result stays in [-1, 1]. */
  function fbm(x, y) {
    const fineX = x * 2.13 + 17.3;
    const fineY = y * 2.13 - 9.1;
    const finerX = x * 4.31 - 5.7;
    const finerY = y * 4.31 + 21.9;
    return noise(x, y) * 0.62 + noise(fineX, fineY) * 0.26 + noise(finerX, finerY) * 0.12;
  }

  return { noise, fbm };
}
