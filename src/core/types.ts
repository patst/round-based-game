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

export type TileKind = 'grass' | 'rough' | 'wall';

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

export interface GameState {
  /** Save format version. Bump and migrate in serialization.ts when the shape changes. */
  version: 1;
  map: MapData;
  units: Record<string, Unit>;
  /** Stable order for iteration (AI order, UI lists). */
  unitOrder: string[];
  turn: TurnState;
  rng: RngState;
  status: GameStatus;
}
