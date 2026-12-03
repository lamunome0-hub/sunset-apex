// Seeded random numbers: every random choice in the game comes from one of
// these, so a race staged with a fixed seed always plays out the same way
// (the screenshot scenes rely on that). Nothing here reads the clock.

/** Mulberry32: a small fast seeded generator. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tiny helper bundle around one generator: range picks and shuffles. */
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** Integer in [min, max] inclusive. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** One element of `items`. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
  };
}
