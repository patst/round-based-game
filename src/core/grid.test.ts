import { describe, expect, it } from 'vitest';
import { chebyshev, facingToward, inBounds, tileAt } from './grid';
import { makeMap } from '../../tests/helpers';

describe('grid helpers', () => {
  const map = makeMap(['..#', ',..']);

  it('checks bounds', () => {
    expect(inBounds(map, { x: 0, y: 0 })).toBe(true);
    expect(inBounds(map, { x: 2, y: 1 })).toBe(true);
    expect(inBounds(map, { x: 3, y: 0 })).toBe(false);
    expect(inBounds(map, { x: -1, y: 0 })).toBe(false);
  });

  it('reads tiles row-major', () => {
    expect(tileAt(map, { x: 2, y: 0 })?.kind).toBe('wall');
    expect(tileAt(map, { x: 0, y: 1 })?.kind).toBe('rough');
    expect(tileAt(map, { x: 9, y: 9 })).toBeUndefined();
  });

  it('measures chebyshev distance', () => {
    expect(chebyshev({ x: 0, y: 0 }, { x: 3, y: 1 })).toBe(3);
  });

  it.each([
    [{ x: 0, y: -1 }, 0],
    [{ x: 1, y: -1 }, 1],
    [{ x: 1, y: 0 }, 2],
    [{ x: 1, y: 1 }, 3],
    [{ x: 0, y: 1 }, 4],
    [{ x: -1, y: 1 }, 5],
    [{ x: -1, y: 0 }, 6],
    [{ x: -1, y: -1 }, 7],
    [{ x: 5, y: 1 }, 2],
  ])('faces toward %o as %i', (to, facing) => {
    expect(facingToward({ x: 0, y: 0 }, to)).toBe(facing);
  });

  it('uses the fallback when target equals origin', () => {
    expect(facingToward({ x: 1, y: 1 }, { x: 1, y: 1 }, 6)).toBe(6);
  });
});
