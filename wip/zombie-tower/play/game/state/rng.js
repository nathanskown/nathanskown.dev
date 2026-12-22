// Seeded randomness for the Daily Climb: the same seed text always gives the same rolls, on every device.

function hash(str) { // FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Runs fn (synchronous) with Math.random seeded, then puts the real one back. A null seed changes nothing.
export function withSeed(seed, fn) {
  if (!seed) return fn();
  const real = Math.random;
  Math.random = mulberry32(hash(seed));
  try { return fn(); } finally { Math.random = real; }
}
