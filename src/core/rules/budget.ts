import { BALANCE } from '../balance';
import type { Attributes, Unit } from '../types';

/** GDD §4.5: derived max HP from the health attribute. */
export function maxHpFor(attributes: Attributes): number {
  return Math.round(BALANCE.hp.base + attributes.health * BALANCE.hp.perHealth);
}

/** GDD §4.3.1: carry limit from strength. */
export function carryLimit(attributes: Attributes): number {
  return attributes.strength * BALANCE.movement.carryLimitPerStrength;
}

/** GDD §4.3.1: −1 MP per 25 % of max HP lost (also when bandaged). */
export function woundPenalty(unit: Pick<Unit, 'hp' | 'maxHp'>): number {
  if (unit.maxHp <= 0) return 0;
  const lostFraction = (unit.maxHp - unit.hp) / unit.maxHp;
  return Math.floor(lostFraction / BALANCE.movement.woundStep + 1e-9);
}

/** GDD §4.3.1: −1 MP above the carry limit, −2 MP above 1.5 × the limit. */
export function loadPenalty(unit: Pick<Unit, 'load' | 'attributes'>): number {
  const limit = carryLimit(unit.attributes);
  if (unit.load > limit * BALANCE.movement.heavyLoadFactor) return 2;
  if (unit.load > limit) return 1;
  return 0;
}

/** GDD §4.3.1: the MP budget for a new turn, before carry-over. */
export function baseMovementPoints(
  unit: Pick<Unit, 'attributes' | 'hp' | 'maxHp' | 'load'>,
): number {
  const { baseMp, agilityDivisor, minMp } = BALANCE.movement;
  const raw =
    baseMp +
    Math.floor(unit.attributes.agility / agilityDivisor) -
    woundPenalty(unit) -
    loadPenalty(unit);
  return Math.max(minMp, raw);
}

/** GDD §4.3.1: AP are the same for everyone. */
export function baseActionPoints(): number {
  return BALANCE.actions.baseAp;
}

/** GDD §4.3.2: new budgets at the start of the unit's turn. Leftover AP are discarded. */
export function refreshBudget(unit: Unit): Unit {
  const carried = Math.min(unit.mp, BALANCE.movement.maxCarryOverMp);
  return {
    ...unit,
    mp: baseMovementPoints(unit) + carried,
    ap: baseActionPoints(),
    freeFacing: false,
  };
}
