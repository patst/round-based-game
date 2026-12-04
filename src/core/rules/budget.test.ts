import { describe, expect, it } from 'vitest';
import { baseMovementPoints, loadPenalty, maxHpFor, refreshBudget, woundPenalty } from './budget';
import { makeAttributes, makeUnit } from '../../../tests/helpers';

describe('movement points (GDD §4.3.1)', () => {
  it.each([
    [0, 3],
    [19, 3],
    [20, 4],
    [60, 6],
    [100, 8],
  ])('agility %i gives %i MP', (agility, mp) => {
    const unit = makeUnit({ id: 'u', attributes: makeAttributes({ agility }) });
    expect(baseMovementPoints(unit)).toBe(mp);
  });

  it('loses 1 MP per 25 % of max HP lost', () => {
    const unit = makeUnit({ id: 'u', maxHp: 40, hp: 40 });
    expect(woundPenalty(unit)).toBe(0);
    expect(woundPenalty({ ...unit, hp: 31 })).toBe(0);
    expect(woundPenalty({ ...unit, hp: 30 })).toBe(1);
    expect(woundPenalty({ ...unit, hp: 20 })).toBe(2);
    expect(woundPenalty({ ...unit, hp: 1 })).toBe(3);
  });

  it('loses MP when carrying too much', () => {
    const unit = makeUnit({ id: 'u', attributes: makeAttributes({ strength: 40 }) }); // limit 20
    expect(loadPenalty({ ...unit, load: 20 })).toBe(0);
    expect(loadPenalty({ ...unit, load: 21 })).toBe(1);
    expect(loadPenalty({ ...unit, load: 31 })).toBe(2);
  });

  it('never drops below 1 MP', () => {
    const unit = makeUnit({
      id: 'u',
      attributes: makeAttributes({ agility: 0, strength: 10 }),
      maxHp: 40,
      hp: 1,
      load: 100,
    });
    expect(baseMovementPoints(unit)).toBe(1);
  });
});

describe('turn budget refresh (GDD §4.3.2)', () => {
  it('carries over at most 2 MP and resets AP to 4', () => {
    const unit = makeUnit({ id: 'u', attributes: makeAttributes({ agility: 60 }), mp: 5, ap: 1 });
    const refreshed = refreshBudget(unit);
    expect(refreshed.mp).toBe(6 + 2);
    expect(refreshed.ap).toBe(4);
  });

  it('carries over leftover MP below the cap exactly', () => {
    const unit = makeUnit({ id: 'u', attributes: makeAttributes({ agility: 60 }), mp: 1 });
    expect(refreshBudget(unit).mp).toBe(7);
  });

  it('clears free facing', () => {
    const unit = makeUnit({ id: 'u', freeFacing: true });
    expect(refreshBudget(unit).freeFacing).toBe(false);
  });
});

describe('derived HP (combat.md C6)', () => {
  it('gives a starting soldier with health 50 about 40 HP', () => {
    expect(maxHpFor(makeAttributes({ health: 50 }))).toBe(40);
  });
});
