export function createRandom(seed) {
  let state = seed;
  return (min = 0, max = 1) => {
    state = (state * 16807) % 2147483647;
    return min + ((max - min) * state) / 2147483647;
  }
}

function hash(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function valueNoise(x, z) {
  const cellX = Math.floor(x);
  const cellZ = Math.floor(z);
  const u = smooth(x - cellX);
  const v = smooth(z - cellZ);
  const near = lerp(hash(cellX, cellZ), hash(cellX + 1, cellZ), u);
  const far = lerp(hash(cellX, cellZ + 1), hash(cellX + 1, cellZ + 1), u);
  return lerp(near, far, v);
}
