import { BALANCE } from '../balance';
import { chebyshev, facingToward, tileAt } from '../grid';
import type { BodyPart, Coord, GameState, MapData, Unit } from '../types';
import { woundPenalty } from './budget';
import { hasLineOfSight, sideCanSee } from './visibility';

/**
 * Attack rules: cover, hit chance, critical chance, damage. combat.md C1–C8,
 * numbers in BALANCE.attack / BALANCE.weapons (docs/milestones/M1-vertical-slice.md).
 * All functions here are pure and draw no random numbers; the attack command rolls.
 */

export type CoverLevel = 'none' | 'half' | 'full';
export type AttackAngle = 'front' | 'flank' | 'behind';

export interface AttackOptions {
  aimed: boolean;
  /** Only used for aimed attacks (combat.md C3). Default torso. */
  bodyPart?: BodyPart;
}

export type AttackBlock =
  | 'attackerDowned'
  | 'sameSide'
  | 'targetDowned'
  | 'notEnoughAp'
  | 'notLoaded'
  | 'outOfRange'
  | 'noLineOfSight';

export interface ChanceTerm {
  label: string;
  value: number;
}

export interface AttackPreview {
  /** null if the attack is allowed. */
  blocked: AttackBlock | null;
  apCost: number;
  melee: boolean;
  distance: number;
  cover: CoverLevel;
  angle: AttackAngle;
  /** True if the target will auto-duck before the hit roll (combat.md C8). */
  targetWillDuck: boolean;
  /** Hit chance in percent, clamped. For snap attacks without a body-part modifier. */
  hitChance: number;
  /** The terms that make up the hit chance (for the "Numbers" view, C9). */
  hitTerms: ChanceTerm[];
  /** Critical chance in percent for the chosen body part (torso for snap attacks). */
  critChance: number;
  /** True when flank, rear or a head shot raise the crit chance (C9 icon). */
  critRaised: boolean;
  /** Damage range of a normal hit on the chosen part (torso for snap) after armor. */
  damage: { min: number; max: number };
  /** Highest possible damage (critical, worst body part for the target). */
  maxDamage: number;
}

const ORTHOGONAL: readonly Coord[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * combat.md C1 / M1: cover of a target against an attacker.
 * A cover or wall tile orthogonally next to the target counts when the attacker is
 * on that side: at least as far along that direction as sideways (a 90° cone).
 */
export function coverAgainst(map: MapData, target: Coord, attacker: Coord): CoverLevel {
  const ax = attacker.x - target.x;
  const ay = attacker.y - target.y;
  let best: CoverLevel = 'none';
  for (const d of ORTHOGONAL) {
    const along = ax * d.x + ay * d.y;
    const side = Math.abs(ax * d.y - ay * d.x);
    if (along <= 0 || along < side) continue;
    const kind = tileAt(map, { x: target.x + d.x, y: target.y + d.y })?.kind;
    if (kind === 'wall') return 'full';
    if (kind === 'cover') best = 'half';
  }
  return best;
}

/** combat.md C5: where the attacker stands relative to the target's facing. */
export function attackAngle(target: Pick<Unit, 'pos' | 'facing'>, attackerPos: Coord): AttackAngle {
  const dir = facingToward(target.pos, attackerPos, target.facing);
  const raw = Math.abs(dir - target.facing);
  const diff = Math.min(raw, 8 - raw);
  if (diff <= 1) return 'front';
  if (diff === 2) return 'flank';
  return 'behind';
}

export function weaponOf(unit: Pick<Unit, 'weapon'>) {
  return BALANCE.weapons[unit.weapon];
}

export function attackApCost(options: AttackOptions): number {
  return options.aimed ? BALANCE.attack.aimedAp : BALANCE.attack.snapAp;
}

/** combat.md C8: would this target auto-duck when attacked now? */
export function willAutoDuck(target: Unit): boolean {
  return (
    !target.downed &&
    target.stance === 'standing' &&
    !target.autoDuckUsed &&
    target.mp >= BALANCE.autoDuck.mp
  );
}

function clampChance(value: number): number {
  const { minChance, maxChance } = BALANCE.attack;
  return Math.max(minChance, Math.min(maxChance, Math.round(value)));
}

/** combat.md C1: hit chance with its terms. `ducked` is the target stance at roll time. */
export function hitChanceTerms(
  map: MapData,
  attacker: Unit,
  target: Unit,
  options: AttackOptions,
  targetDucked: boolean,
): ChanceTerm[] {
  const a = BALANCE.attack;
  const weapon = weaponOf(attacker);
  const terms: ChanceTerm[] = [];
  if (weapon.melee) {
    terms.push({ label: 'Base', value: a.meleeBase });
    terms.push({ label: 'Strength', value: attacker.attributes.strength * a.meleeStrengthFactor });
    terms.push({ label: 'Agility', value: attacker.attributes.agility * a.meleeAgilityFactor });
  } else {
    terms.push({ label: 'Base', value: a.rangedBase });
    terms.push({
      label: 'Marksmanship',
      value: attacker.attributes.marksmanship * a.marksmanshipFactor,
    });
  }
  if (weapon.accuracy !== 0) terms.push({ label: weapon.name, value: weapon.accuracy });
  if (options.aimed) terms.push({ label: 'Aimed', value: a.aimedBonus });
  if (!weapon.melee) {
    const beyond = chebyshev(attacker.pos, target.pos) - weapon.effectiveRange;
    if (beyond > 0) terms.push({ label: 'Range', value: -beyond * a.rangePenaltyPerTile });
    const cover = coverAgainst(map, target.pos, attacker.pos);
    if (cover !== 'none')
      terms.push({
        label: cover === 'full' ? 'Full cover' : 'Half cover',
        value: -(cover === 'full' ? BALANCE.cover.full : BALANCE.cover.half),
      });
    if (targetDucked) terms.push({ label: 'Ducked', value: -a.duckedTarget });
  }
  const dodge = target.attributes.agility / a.dodgeDivisor;
  if (dodge > 0) terms.push({ label: 'Dodge', value: -dodge });
  const wounds = woundPenalty(attacker);
  if (wounds > 0) terms.push({ label: 'Own wounds', value: -wounds * a.woundPenaltyPerStep });
  if (options.aimed) {
    const part = options.bodyPart ?? 'torso';
    const mod = a.bodyParts[part].hit;
    if (mod !== 0) terms.push({ label: part === 'head' ? 'Head' : 'Legs', value: mod });
  }
  return terms.map((t) => ({ label: t.label, value: Math.round(t.value * 10) / 10 }));
}

export function sumChance(terms: ChanceTerm[]): number {
  return clampChance(terms.reduce((sum, t) => sum + t.value, 0));
}

/** combat.md C5: critical chance in percent. */
export function critChance(attacker: Unit, target: Unit, bodyPart: BodyPart): number {
  const a = BALANCE.attack;
  const skill = weaponOf(attacker).melee
    ? attacker.attributes.strength
    : attacker.attributes.marksmanship;
  const angle = attackAngle(target, attacker.pos);
  const angleBonus = angle === 'behind' ? a.critBehind : angle === 'flank' ? a.critFlank : 0;
  return clampChance(
    a.critBase + skill / a.critSkillDivisor + a.bodyParts[bodyPart].crit + angleBonus,
  );
}

/** combat.md C2: flat damage bonus for melee weapons from strength. */
export function meleeBonus(attacker: Unit): number {
  if (!weaponOf(attacker).melee) return 0;
  const a = BALANCE.attack;
  return Math.max(
    0,
    Math.floor((attacker.attributes.strength - a.meleeStrengthPivot) / a.meleeStrengthDivisor),
  );
}

/** combat.md C2–C5: damage after body part, critical and armor. */
export function finalDamage(
  attacker: Unit,
  target: Unit,
  roll: number,
  bodyPart: BodyPart,
  critical: boolean,
): number {
  const a = BALANCE.attack;
  const weapon = weaponOf(attacker);
  const armor = Math.max(0, target.armor[bodyPart] - weapon.armorPiercing);
  let dmg = (roll + meleeBonus(attacker)) * a.bodyParts[bodyPart].damage;
  if (critical) dmg *= a.critMultiplier;
  dmg *= 1 - armor / 100;
  return Math.max(a.minDamage, Math.round(dmg));
}

/** Checks whether `attacker` may attack `target` now, ignoring whose turn it is. */
export function attackBlock(
  state: GameState,
  attacker: Unit,
  target: Unit,
  options: AttackOptions,
): AttackBlock | null {
  const weapon = weaponOf(attacker);
  if (attacker.downed) return 'attackerDowned';
  if (attacker.side === target.side) return 'sameSide';
  if (target.downed) return 'targetDowned';
  if (weapon.reloadAp > 0 && !attacker.loaded) return 'notLoaded';
  if (attacker.ap < attackApCost(options)) return 'notEnoughAp';
  if (chebyshev(attacker.pos, target.pos) > weapon.maxRange) return 'outOfRange';
  if (
    !hasLineOfSight(state.map, attacker.pos, target.pos) ||
    !sideCanSee(state, attacker.side, target.pos)
  )
    return 'noLineOfSight';
  return null;
}

/** Everything the UI and the AI need to judge an attack (combat.md C9). */
export function previewAttack(
  state: GameState,
  attacker: Unit,
  target: Unit,
  options: AttackOptions,
): AttackPreview {
  const weapon = weaponOf(attacker);
  const targetWillDuck = willAutoDuck(target);
  const ducked = target.stance === 'ducked' || targetWillDuck;
  const hitTerms = hitChanceTerms(state.map, attacker, target, options, ducked);
  const part: BodyPart = options.aimed ? (options.bodyPart ?? 'torso') : 'torso';
  const [lo, hi] = weapon.damage;
  let maxDamage = 0;
  for (const p of ['head', 'torso', 'legs'] as const) {
    if (options.aimed && p !== part) continue;
    maxDamage = Math.max(maxDamage, finalDamage(attacker, target, hi, p, true));
  }
  const crit = critChance(attacker, target, part);
  return {
    blocked: attackBlock(state, attacker, target, options),
    apCost: attackApCost(options),
    melee: weapon.melee,
    distance: chebyshev(attacker.pos, target.pos),
    cover: weapon.melee ? 'none' : coverAgainst(state.map, target.pos, attacker.pos),
    angle: attackAngle(target, attacker.pos),
    targetWillDuck,
    hitChance: sumChance(hitTerms),
    hitTerms,
    critChance: crit,
    critRaised: part === 'head' || attackAngle(target, attacker.pos) !== 'front',
    damage: {
      min: finalDamage(attacker, target, lo, part, false),
      max: finalDamage(attacker, target, hi, part, false),
    },
    maxDamage,
  };
}

/**
 * Why an attack can't be made, in more detail than `AttackBlock` (combat.md C9 panel hint):
 * a missing reload is reported together with whether the AP are enough to reload and attack.
 */
export type AttackHint = AttackBlock | 'noApLeft' | 'tooFewApToReload' | 'reloadThenTooFewAp';

export function attackHint(
  attacker: Unit,
  preview: Pick<AttackPreview, 'blocked' | 'apCost'>,
): AttackHint | null {
  const blocked = preview.blocked;
  if (!blocked) return null;
  if (blocked === 'notLoaded') {
    const reload = weaponOf(attacker).reloadAp;
    if (attacker.ap === 0) return 'noApLeft';
    if (attacker.ap < reload) return 'tooFewApToReload';
    if (attacker.ap < reload + preview.apCost) return 'reloadThenTooFewAp';
    return 'notLoaded';
  }
  if (blocked === 'notEnoughAp' && attacker.ap === 0) return 'noApLeft';
  return blocked;
}

/** combat.md C9: hit chance label. */
export function hitLabel(chance: number): string {
  if (chance >= 85) return 'almost certain';
  if (chance >= 60) return 'likely';
  if (chance >= 35) return 'uncertain';
  if (chance >= 15) return 'unlikely';
  return 'very unlikely';
}

/** combat.md C9: damage label relative to the target's HP. */
export function damageLabel(
  preview: Pick<AttackPreview, 'damage' | 'maxDamage'>,
  targetHp: number,
): string {
  if (preview.damage.max >= targetHp || preview.maxDamage >= targetHp) return 'may down the target';
  const avg = (preview.damage.min + preview.damage.max) / 2;
  if (avg >= 12) return 'heavy';
  if (avg >= 8) return 'moderate';
  return 'light';
}

/** GDD §5.5 / M1: bandage cost in AP. */
export function bandageApCost(medic: Unit, patient: Unit): number {
  const w = BALANCE.wounds;
  const base =
    medic.attributes.medicine >= w.bandageSkilledMedicine ? w.bandageSkilledAp : w.bandageAp;
  return base + (medic.id === patient.id ? w.bandageSelfExtraAp : 0);
}
