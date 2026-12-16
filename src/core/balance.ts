/**
 * Tunable numbers. Balancing changes go here, not into rule code.
 * Each value references the design section it comes from.
 */
export const BALANCE = {
  movement: {
    /** GDD §4.3.1: MP = base + floor(agility / agilityDivisor). */
    baseMp: 3,
    agilityDivisor: 20,
    /** GDD §4.3.1: −1 MP per this fraction of max HP lost. */
    woundStep: 0.25,
    /** GDD §4.3.1: a soldier who can stand keeps at least this many MP. */
    minMp: 1,
    /** GDD §4.3.2: leftover MP that carry over to the next turn. */
    maxCarryOverMp: 2,
    /** GDD §4.3.1: carry limit = strength × this factor (items arrive later). */
    carryLimitPerStrength: 0.5,
    /** GDD §4.3.1: load above limit → −1 MP, above limit × heavyFactor → −2 MP. */
    heavyLoadFactor: 1.5,
  },
  actions: {
    /** GDD §4.3.1: AP are the same for every soldier. */
    baseAp: 4,
  },
  costs: {
    /** GDD §4.4: diagonal steps cost 1.5 × the tile cost; totals are rounded up per path. */
    diagonalFactor: 1.5,
    /** GDD §4.4: moving while ducked costs 2 MP per tile. */
    duckedMoveFactor: 2,
    /** GDD §4.4: change stance. */
    stanceMp: 1,
    /** GDD §6 / Q21: turning on the spot (when not free after a move). */
    turnMp: 1,
  },
  /** GDD §4.4: movement cost per tile kind. null = not walkable. */
  tileMoveCost: {
    grass: 1,
    rough: 2,
    cover: null,
    wall: null,
  },
  /** GDD §4.8 / §4.9 (Q35, Q36): retreating and fleeing. */
  retreat: {
    /** A unit at or below this share of its max HP retreats (unless it holds its ground). */
    hpFraction: 1 / 3,
    /** MP to leave the map from an edge tile. */
    fleeMp: 1,
  },
  /** GDD §4.5: derived HP. Starting soldiers have ~40 HP at health 50 (combat.md C6). */
  hp: {
    base: 15,
    perHealth: 0.5,
  },
  /** GDD §4.7 / M1: sight range = base + floor(perception / perceptionDivisor), Chebyshev tiles. */
  sight: {
    base: 6,
    perceptionDivisor: 10,
  },
  /** combat.md C1 / M1: cover values (hit chance −%). */
  cover: {
    half: 20,
    full: 40,
  },
  /** combat.md C1, C3, C5 / M1: attack resolution. */
  attack: {
    snapAp: 2,
    aimedAp: 3,
    /** C1, Q22: aimed attacks get a clearly bigger bonus than snap attacks. */
    aimedBonus: 30,
    rangedBase: 30,
    marksmanshipFactor: 0.5,
    meleeBase: 40,
    meleeStrengthFactor: 0.25,
    meleeAgilityFactor: 0.25,
    /** −% per tile beyond the weapon's effective range (Q29: steep, so long shots are a gamble). */
    rangePenaltyPerTile: 10,
    duckedTarget: 10,
    /** Dodge: −(agility / dodgeDivisor) %, at most −10 % at agility 100 (C1). */
    dodgeDivisor: 10,
    /** −% per wound step (25 % HP lost) of the attacker. */
    woundPenaltyPerStep: 5,
    minChance: 5,
    maxChance: 95,
    /** C3: snap attacks hit a random part (percent, must add up to 100). */
    snapBodyParts: { torso: 70, legs: 20, head: 10 },
    bodyParts: {
      head: { hit: -25, damage: 1.5, crit: 10 },
      torso: { hit: 0, damage: 1, crit: 0 },
      legs: { hit: -10, damage: 0.75, crit: 0 },
    },
    /** C5: crit chance = base + skill / critSkillDivisor + body part + angle. */
    critBase: 5,
    critSkillDivisor: 20,
    critFlank: 10,
    critBehind: 20,
    critMultiplier: 1.5,
    /** C2: melee damage bonus = floor((strength − 50) / 10), never below 0. */
    meleeStrengthPivot: 50,
    meleeStrengthDivisor: 10,
    minDamage: 1,
  },
  /** combat.md C2 / M1: weapon table. Ranges in Chebyshev tiles. */
  weapons: {
    shortBow: {
      name: 'Short bow',
      melee: false,
      damage: [8, 12],
      armorPiercing: 0,
      accuracy: 5,
      effectiveRange: 6,
      maxRange: 12,
      reloadAp: 0,
    },
    crossbow: {
      name: 'Crossbow',
      melee: false,
      damage: [12, 18],
      armorPiercing: 20,
      accuracy: 10,
      effectiveRange: 8,
      maxRange: 14,
      reloadAp: 2,
    },
    sword: {
      name: 'Sword',
      melee: true,
      damage: [10, 14],
      armorPiercing: 0,
      accuracy: 5,
      effectiveRange: 1,
      maxRange: 1,
      reloadAp: 0,
    },
    mace: {
      name: 'Mace',
      melee: true,
      damage: [9, 13],
      armorPiercing: 25,
      accuracy: 0,
      effectiveRange: 1,
      maxRange: 1,
      reloadAp: 0,
    },
  },
  /** combat.md C4 / M1: armor percentages. */
  armor: {
    leather: 15,
  },
  /** GDD §4.6, §5.5 / M1: wounds, bleeding and treatment. */
  wounds: {
    /** Bleeding wounds per hit and per critical hit. */
    bleedPerHit: 1,
    bleedPerCrit: 2,
    maxBleeding: 3,
    /** HP lost per bleeding wound at the start of the unit's turn. */
    bleedHpPerWound: 1,
    /** MP lost per leg wound (combat.md C3). */
    legWoundMp: 1,
    bandageAp: 2,
    bandageSkilledAp: 1,
    bandageSkilledMedicine: 50,
    bandageSelfExtraAp: 1,
    soldierBandages: 2,
    enemyBandages: 1,
  },
  /** combat.md C8: auto-duck when attacked while standing. */
  autoDuck: {
    mp: 1,
  },
} as const;
