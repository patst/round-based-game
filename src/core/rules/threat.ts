import { BALANCE } from '../balance';
import { chebyshev } from '../grid';
import type { Coord, GameState, Unit } from '../types';
import { baseActionPoints } from './budget';
import {
  attackAngle,
  attackBlock,
  coverAgainst,
  previewAttack,
  weaponOf,
  type AttackAngle,
  type AttackOptions,
  type CoverLevel,
} from './combat';
import { hasLineOfSight } from './visibility';

/**
 * Threat and target preview (GDD §6 "Threat preview", Q24–Q26).
 * Pure helpers for the UI. They take the PLAYER'S VIEW of the game (`viewFor`), so they only
 * use enemies the side sees now or remembers, and never reveal hidden ones.
 */

export interface Threat {
  enemyId: string;
  /** Where the enemy stands (or was last seen). */
  from: Coord;
  /** False when the enemy is only remembered (last known position, GDD §4.7). */
  seen: boolean;
  /** Hit chance of the enemy's best attack without moving; null when unknown (remembered). */
  chance: number | null;
  aimed: boolean;
  /** Cover the soldier would have against this enemy. */
  cover: CoverLevel;
  /** Where the enemy is relative to the soldier's facing: side and back raise criticals (Q33). */
  angle: AttackAngle;
}

export interface TargetPreview {
  enemyId: string;
  pos: Coord;
  /** Hit chance of the best attack the soldier can still afford this turn. */
  chance: number;
  aimed: boolean;
  cover: CoverLevel;
}

/** Longest range of any weapon: the reach of a remembered enemy with an unknown weapon. */
const LONGEST_RANGE = Math.max(...Object.values(BALANCE.weapons).map((w) => w.maxRange));

/** The view with one unit placed on another tile (a "what if I stood there" state). */
function withUnitAt(
  view: GameState,
  unit: Unit,
  at: Coord,
  mp: number,
  facing: Unit['facing'] = unit.facing,
): GameState {
  return { ...view, units: { ...view.units, [unit.id]: { ...unit, pos: at, mp, facing } } };
}

/** AP needed to reload first, if the weapon must be reloaded. */
function reloadCost(unit: Unit): number {
  const weapon = weaponOf(unit);
  return weapon.reloadAp > 0 && !unit.loaded ? weapon.reloadAp : 0;
}

/** GDD §6 [Proposed]: aimed (torso) if reload + aimed fits into `ap`, else snap, else none. */
function bestAffordableAttack(unit: Unit, ap: number): AttackOptions | null {
  const reload = reloadCost(unit);
  if (reload + BALANCE.attack.aimedAp <= ap) return { aimed: true, bodyPart: 'torso' };
  if (reload + BALANCE.attack.snapAp <= ap) return { aimed: false };
  return null;
}

/**
 * GDD §6 (Q24, Q25): known enemies that could attack `unitId` standing on `at` with `mpLeft` MP,
 * in their next turn and without moving. `facing` is the soldier's facing there (Q33).
 */
export function threatsAt(
  view: GameState,
  unitId: string,
  at: Coord,
  mpLeft: number,
  facing?: Unit['facing'],
): Threat[] {
  const unit = view.units[unitId];
  if (!unit || unit.downed) return [];
  const state = withUnitAt(view, unit, at, mpLeft, facing);
  const target = state.units[unitId]!;

  const shooters: { enemy: Unit; options: AttackOptions }[] = [];
  for (const id of view.unitOrder) {
    const enemy = view.units[id]!;
    if (enemy.side === unit.side || enemy.downed) continue;
    const options = bestAffordableAttack(enemy, baseActionPoints());
    if (!options) continue;
    const ready: Unit = { ...enemy, ap: baseActionPoints(), loaded: true };
    if (attackBlock(state, ready, target, options) === null)
      shooters.push({ enemy: ready, options });
  }

  // A soldier auto-ducks only once per enemy turn (combat.md C8): with several threats,
  // show the worse, standing chance for all of them.
  const defender: Unit = shooters.length > 1 ? { ...target, autoDuckUsed: true } : target;
  const threats: Threat[] = shooters.map(({ enemy, options }) => {
    const preview = previewAttack(state, enemy, defender, options);
    return {
      enemyId: enemy.id,
      from: enemy.pos,
      seen: true,
      chance: preview.hitChance,
      aimed: options.aimed,
      cover: preview.cover,
      angle: preview.angle,
    };
  });

  // Remembered enemies (GDD §4.7): weapon and state unknown, so only line of sight counts.
  for (const [id, pos] of Object.entries(view.intel[unit.side] ?? {})) {
    if (view.units[id]) continue;
    if (chebyshev(pos, at) > LONGEST_RANGE || !hasLineOfSight(view.map, pos, at)) continue;
    threats.push({
      enemyId: id,
      from: pos,
      seen: false,
      chance: null,
      aimed: false,
      cover: coverAgainst(view.map, at, pos),
      angle: attackAngle(target, pos),
    });
  }
  return threats;
}

/**
 * GDD §6 (Q26): visible enemies that `unitId` could attack from `at` this turn, with the chance
 * of the best attack it can still afford (reloading first if needed).
 */
export function targetsFrom(
  view: GameState,
  unitId: string,
  at: Coord,
  mpLeft: number,
): TargetPreview[] {
  const unit = view.units[unitId];
  if (!unit || unit.downed) return [];
  const options = bestAffordableAttack(unit, unit.ap);
  if (!options) return [];
  const state = withUnitAt(view, unit, at, mpLeft);
  const attacker: Unit = { ...state.units[unitId]!, ap: unit.ap - reloadCost(unit), loaded: true };
  const targets: TargetPreview[] = [];
  for (const id of view.unitOrder) {
    const enemy = view.units[id]!;
    if (enemy.side === unit.side || enemy.downed) continue;
    if (attackBlock(state, attacker, enemy, options) !== null) continue;
    const preview = previewAttack(state, attacker, enemy, options);
    targets.push({
      enemyId: id,
      pos: enemy.pos,
      chance: preview.hitChance,
      aimed: options.aimed,
      cover: preview.cover,
    });
  }
  return targets;
}
