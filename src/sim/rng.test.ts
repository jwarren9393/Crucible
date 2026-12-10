import { describe, expect, it, vi } from 'vitest';
import { createRng, hashSeed } from './rng';

describe('rng', () => {
  it('is deterministic for the same numeric seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('diverges for different seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(a.next()).not.toBe(b.next());
  });

  it('hashSeed normalizes strings stably', () => {
    expect(hashSeed('crucible')).toBe(hashSeed('crucible'));
    expect(hashSeed('crucible')).not.toBe(hashSeed('Crucible'));
  });

  it('int stays within inclusive bounds', () => {
    const rng = createRng(99);
    for (let i = 0; i < 100; i += 1) {
      const n = rng.int(3, 7);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
    }
  });

  it('fork(streamId) is stable and independent of parent draws', () => {
    const parent = createRng(1000);
    parent.next();
    parent.next();
    const childA = parent.fork('graph');
    const childB = createRng(1000).fork('graph');
    expect(childA.next()).toBe(childB.next());
    expect(childA.fork('actors').int(0, 1000)).toBe(
      childB.fork('actors').int(0, 1000),
    );
  });

  it('shuffle is deterministic and length-preserving', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = createRng(7).shuffle(items);
    const b = createRng(7).shuffle(items);
    expect(a).toEqual(b);
    expect(a.slice().sort()).toEqual(items);
  });

  it('never relies on Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    const rng = createRng(123);
    rng.next();
    rng.int(0, 10);
    rng.pick(['a', 'b', 'c']);
    rng.shuffle([1, 2, 3]);
    rng.fork('x').next();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
