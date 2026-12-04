import { describe, expect, it } from 'vitest';
import { RngCursor, createRng, nextFloat, nextInt } from './rng';

describe('seeded RNG (ADR-0003)', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new RngCursor(createRng(42));
    const b = new RngCursor(createRng(42));
    const seqA = Array.from({ length: 20 }, () => a.float());
    const seqB = Array.from({ length: 20 }, () => b.float());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = new RngCursor(createRng(1));
    const b = new RngCursor(createRng(2));
    expect(a.float()).not.toEqual(b.float());
  });

  it('is pure: the input state is not changed', () => {
    const rng = createRng(7);
    const copy = { ...rng };
    nextFloat(rng);
    expect(rng).toEqual(copy);
  });

  it('keeps floats in [0, 1)', () => {
    const c = new RngCursor(createRng(123));
    for (let i = 0; i < 1000; i++) {
      const v = c.float();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('keeps integers inside the inclusive range and hits both ends', () => {
    let rng = createRng(99);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const [v, next] = nextInt(rng, 1, 6);
      rng = next;
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('keeps the original seed in the state', () => {
    const [, next] = nextFloat(createRng(5));
    expect(next.seed).toBe(5);
  });
});
