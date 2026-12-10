/**
 * Seeded PRNG for the simulation engine.
 * Never use Math.random() inside src/sim/.
 */

export interface Rng {
  /** [0, 1) */
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  /** Derive an independent child stream from a string id. */
  fork(streamId: string): Rng;
}

/** Normalize string | number seeds to a uint32. */
export function hashSeed(seed: string | number): number {
  if (typeof seed === 'number') {
    return seed >>> 0;
  }
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRngFromU32(seed: number): Rng {
  const nextFloat = mulberry32(seed);

  const rng: Rng = {
    next() {
      return nextFloat();
    },
    int(minInclusive: number, maxInclusive: number) {
      if (!Number.isFinite(minInclusive) || !Number.isFinite(maxInclusive)) {
        throw new Error('Rng.int requires finite bounds');
      }
      if (maxInclusive < minInclusive) {
        throw new Error('Rng.int: maxInclusive < minInclusive');
      }
      const span = maxInclusive - minInclusive + 1;
      return minInclusive + Math.floor(nextFloat() * span);
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error('Rng.pick on empty array');
      }
      return items[rng.int(0, items.length - 1)]!;
    },
    shuffle<T>(items: readonly T[]): T[] {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = rng.int(0, i);
        const tmp = out[i]!;
        out[i] = out[j]!;
        out[j] = tmp;
      }
      return out;
    },
    fork(streamId: string) {
      const childSeed = hashSeed(`${seed >>> 0}:${streamId}`);
      return createRngFromU32(childSeed);
    },
  };

  return rng;
}

export function createRng(seed: number | string): Rng {
  return createRngFromU32(hashSeed(seed));
}
