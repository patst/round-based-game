/**
 * Game state types. GameState is plain, JSON-serializable data (ADR-0003):
 * no classes, no Map/Set, no functions.
 */

export type SideId = 'player' | 'enemy';

export interface Coord {
  readonly x: number;
  readonly y: number;
}

/**
 * Eight facing directions, clockwise starting at north (−y).
 * Index into DIRECTIONS in grid.ts. GDD §6 (facing), combat.md C5.
 */
export type Facing = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Tile kinds. GDD §4.1:
 * - grass: walkable, cost 1
 * - rough: walkable, cost 2
 * - cover: crate or low wall — half cover, not walkable, does not block sight (M1)
 * - wall: full cover, not walkable, blocks sight
 */
export type TileKind = 'grass' | 'rough' | 'cover' | 'wall';

export interface Tile {
  kind: TileKind;
  /** Height level. Always 0 until height is added (GDD §4.1, Q13). */
  height: number;
}

export interface MapData {
  width: number;
  height: number;
  /** Row-major: index = y * width + x. */
  tiles: Tile[];
}

/** Soldier attributes, 1–100. GDD §4.5. */
export interface Attributes {
  agility: number;
  marksmanship: number;
  strength: number;
  health: number;
  perception: number;
  medicine: number;
}

export type Stance = 'standing' | 'ducked';

/** combat.md C3. */
export type BodyPart = 'head' | 'torso' | 'legs';

/** Keys of BALANCE.weapons (combat.md C2). */
export type WeaponId = 'shortBow' | 'crossbow' | 'sword' | 'mace';

/** Armor percentage per body part (combat.md C4). */
export type ArmorValues = Record<BodyPart, number>;

export interface Unit {
  id: string;
  name: string;
  side: SideId;
  pos: Coord;
  facing: Facing;
  stance: Stance;
  attributes: Attributes;
  hp: number;
  maxHp: number;
  /** Movement points left this turn. GDD §4.3. */
  mp: number;
  /** Action points left this turn. GDD §4.3. */
  ap: number;
  /** Total weight carried. Items are not in M0, so this is 0 for now. GDD §5.4. */
  load: number;
  /** True right after a move: choosing the look direction is free (GDD §6, Q21). */
  freeFacing: boolean;
  weapon: WeaponId;
  /** False after a shot with a weapon that needs reloading (crossbow). */
  loaded: boolean;
  armor: ArmorValues;
  /** Untreated bleeding wounds (0–3). GDD §4.6. */
  bleeding: number;
  /** Leg wounds this battle; each costs 1 MP per turn (combat.md C3). */
  legWounds: number;
  /** Bandages carried (GDD §5.5). */
  bandages: number;
  /** At 0 HP the unit is downed for the rest of the battle (GDD §5.3). */
  downed: boolean;
  /** Auto-duck already used since this unit's own turn started (combat.md C8). */
  autoDuckUsed: boolean;
  /** Auto-ducked during the last enemy turn: standing up is free this turn (combat.md C8, Q23). */
  freeStandUp: boolean;
  /** GDD §4.9 (Q35): never retreats, e.g. a cornered deserter. Missing = may retreat. */
  holdsGround?: boolean;
}

export interface TurnState {
  /** Counts full rounds; starts at 1 and increases when the player's turn starts again. */
  number: number;
  side: SideId;
}

export interface RngState {
  /** The seed the game started with (for bug reports / replays). */
  seed: number;
  /** Current internal state of the PRNG. */
  state: number;
}

export type GameStatus = 'playing' | 'won' | 'lost';

/**
 * What each side knows about enemy units it can't see right now (GDD §4.7):
 * the last position where it saw them. Keyed by side, then unit id.
 */
export type Intel = Record<SideId, Record<string, Coord>>;

export interface GameState {
  /** Save format version. Bump and migrate in serialization.ts when the shape changes. */
  version: 2;
  map: MapData;
  units: Record<string, Unit>;
  /** Stable order for iteration (AI order, UI lists). */
  unitOrder: string[];
  turn: TurnState;
  rng: RngState;
  status: GameStatus;
  /** Last known enemy positions per side (fog of war, GDD §4.7). */
  intel: Intel;
}
