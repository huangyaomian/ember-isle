// Ember Isle — a tiny seeded random number generator. The island, the wolf
// packs and the screenshot scenes all draw from this, so one seed always
// grows the same island.

/** Mulberry32: a small, fast seeded PRNG with a full 32-bit period. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max], inclusive, from a seeded generator. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array, uniformly, from a seeded generator. */
export function randPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** True with probability p, from a seeded generator. */
export function randChance(rng, p) {
  return rng() < p;
}
