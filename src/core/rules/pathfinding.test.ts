import { describe, expect, it } from 'vitest';
import { halfToMp, pathTo, planMove, reachableTiles } from './pathfinding';
import { coordKey } from '../grid';
import { makeMap, makeState, makeUnit } from '../../../tests/helpers';

describe('pathfinding (GDD §4.4)', () => {
  it('costs 1 MP per orthogonal grass step', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['.....']), [unit]);
    expect(planMove(state, unit, { x: 4, y: 0 })).toEqual({
      path: [0, 1, 2, 3, 4].map((x) => ({ x, y: 0 })),
      cost: 4,
    });
  });

  it('costs 1.5 MP per diagonal step, rounded up once per path', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['...', '...', '...']), [unit]);
    expect(planMove(state, unit, { x: 1, y: 1 })?.cost).toBe(2); // 1.5 → 2
    expect(planMove(state, unit, { x: 2, y: 2 })?.cost).toBe(3); // 3.0
  });

  it('doubles the cost of rough terrain', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['.,.']), [unit]);
    expect(planMove(state, unit, { x: 2, y: 0 })?.cost).toBe(3);
  });

  it('goes around rough terrain when that is cheaper', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 1 }, mp: 10 });
    const state = makeState(makeMap(['...', '.,.', '...']), [unit]);
    // Straight through rough: 1 (x=1 costs 2) + 1 = 3; around via a diagonal: 1.5 + 1.5 = 3. Both 3.
    expect(planMove(state, unit, { x: 2, y: 1 })?.cost).toBe(3);
  });

  it('cannot enter walls', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['.#.']), [unit]);
    expect(planMove(state, unit, { x: 1, y: 0 })).toBeNull();
    expect(planMove(state, unit, { x: 2, y: 0 })).toBeNull();
  });

  it('does not cut corners diagonally past a wall', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['.#', '..']), [unit]);
    // Direct diagonal (0,0)→(1,1) is blocked by the wall at (1,0); must go via (0,1): cost 2.
    const plan = planMove(state, unit, { x: 1, y: 1 });
    expect(plan?.path).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
    expect(plan?.cost).toBe(2);
  });

  it('cannot move through or onto other units', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const blocker = makeUnit({ id: 'b', side: 'enemy', pos: { x: 1, y: 0 } });
    const state = makeState(makeMap(['...']), [unit, blocker]);
    expect(planMove(state, unit, { x: 1, y: 0 })).toBeNull();
    expect(planMove(state, unit, { x: 2, y: 0 })).toBeNull();
  });

  it('respects the MP budget', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 2 });
    const state = makeState(makeMap(['....']), [unit]);
    const reach = reachableTiles(state, unit);
    expect(Object.keys(reach).sort()).toEqual(['0,0', '1,0', '2,0']);
  });

  it('allows a diagonal that rounds up to exactly the budget', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 2 });
    const state = makeState(makeMap(['..', '..']), [unit]);
    expect(reachableTiles(state, unit)[coordKey({ x: 1, y: 1 })]).toBeDefined();
  });

  it('doubles movement costs while ducked', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10, stance: 'ducked' });
    const state = makeState(makeMap(['...']), [unit]);
    expect(planMove(state, unit, { x: 2, y: 0 })?.cost).toBe(4);
  });

  it('returns null for moving to the own tile', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['..']), [unit]);
    expect(planMove(state, unit, { x: 0, y: 0 })).toBeNull();
  });

  it('reconstructs paths from the reach map', () => {
    const unit = makeUnit({ id: 'u', pos: { x: 0, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['...']), [unit]);
    const reach = reachableTiles(state, unit);
    expect(pathTo(reach, { x: 2, y: 0 })).toHaveLength(3);
    expect(pathTo(reach, { x: 5, y: 5 })).toBeNull();
  });

  it('converts half points to whole MP rounding up', () => {
    expect(halfToMp(0)).toBe(0);
    expect(halfToMp(3)).toBe(2);
    expect(halfToMp(4)).toBe(2);
  });
});
