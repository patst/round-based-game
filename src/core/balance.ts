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
    wall: null,
  },
  /** GDD §4.5: derived HP. Starting soldiers have ~40 HP at health 50 (combat.md C6). */
  hp: {
    base: 15,
    perHealth: 0.5,
  },
} as const;
