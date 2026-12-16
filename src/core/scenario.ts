import { BALANCE } from './balance';
import { DIRECTIONS, coordKey, inBounds, isDiagonal, tileAt } from './grid';
import { baseActionPoints, baseMovementPoints, maxHpFor } from './rules/budget';
import { RngCursor, createRng } from './rng';
import { updateIntel } from './rules/visibility';
import type {
  Attributes,
  Coord,
  Facing,
  GameState,
  MapData,
  SideId,
  Tile,
  Unit,
  WeaponId,
} from './types';

/**
 * Battle scenarios. Deterministic for a given seed (ADR-0003).
 * - skirmish: generated 22×22 map (Q30), 2 soldiers vs 3 bandits (M1 vertical slice, GDD §8)
 * - duel: small fixed map, 1 vs 1 wounded deserter, visible from the start (tests, quick checks)
 */

export interface SkirmishOptions {
  width?: number;
  height?: number;
}

export interface UnitSpec {
  id: string;
  name: string;
  side: SideId;
  pos: Coord;
  facing: Facing;
  attributes: Attributes;
  weapon: WeaponId;
  /** Start with fewer HP than max (e.g. an already wounded unit). */
  hp?: number;
  /** GDD §4.9: never retreats. */
  holdsGround?: boolean;
}

/** Q30: skirmish maps are 22×22 so that distances matter. */
const SKIRMISH_SIZE = 22;

const PLAYER_SPAWNS: Coord[] = [
  { x: 2, y: 19 },
  { x: 3, y: 18 },
];
const ENEMY_SPAWNS: Coord[] = [
  { x: 19, y: 2 },
  { x: 19, y: 5 },
  { x: 16, y: 2 },
];

function attrs(partial: Partial<Attributes>): Attributes {
  return {
    agility: 50,
    marksmanship: 50,
    strength: 50,
    health: 50,
    perception: 50,
    medicine: 20,
    ...partial,
  };
}

const UNIT_SPECS: UnitSpec[] = [
  {
    id: 'p1',
    name: 'Mira',
    side: 'player',
    pos: PLAYER_SPAWNS[0]!,
    facing: 1,
    attributes: attrs({ agility: 60, marksmanship: 65 }),
    weapon: 'shortBow',
  },
  {
    id: 'p2',
    name: 'Bren',
    side: 'player',
    pos: PLAYER_SPAWNS[1]!,
    facing: 1,
    attributes: attrs({ agility: 35, strength: 70, medicine: 55 }),
    weapon: 'crossbow',
  },
  {
    id: 'e1',
    name: 'Bandit',
    side: 'enemy',
    pos: ENEMY_SPAWNS[0]!,
    facing: 5,
    attributes: attrs({ agility: 40, health: 30, strength: 55 }),
    weapon: 'mace',
  },
  {
    id: 'e2',
    name: 'Bandit archer',
    side: 'enemy',
    pos: ENEMY_SPAWNS[1]!,
    facing: 5,
    attributes: attrs({ agility: 45, health: 30, marksmanship: 45 }),
    weapon: 'shortBow',
  },
  {
    id: 'e3',
    name: 'Crossbowman',
    side: 'enemy',
    pos: ENEMY_SPAWNS[2]!,
    facing: 5,
    attributes: attrs({ agility: 35, health: 30, marksmanship: 40 }),
    weapon: 'crossbow',
  },
];

function isNearSpawn(c: Coord): boolean {
  return [...PLAYER_SPAWNS, ...ENEMY_SPAWNS].some(
    (s) => Math.abs(s.x - c.x) <= 1 && Math.abs(s.y - c.y) <= 1,
  );
}

function generateMap(rng: RngCursor, width: number, height: number): MapData {
  const tiles: Tile[] = [];
  for (let i = 0; i < width * height; i++) tiles.push({ kind: 'grass', height: 0 });
  const set = (c: Coord, kind: Tile['kind']) => {
    if (inBounds({ width, height, tiles }, c) && !isNearSpawn(c))
      tiles[c.y * width + c.x]!.kind = kind;
  };

  // Obstacle counts were tuned on 18×18; scale them with the area (Q30).
  const scale = (width * height) / (18 * 18);
  const count = (min: number, max: number) =>
    rng.int(Math.round(min * scale), Math.round(max * scale));

  // Rough patches (bushes, mud).
  const patches = count(4, 7);
  for (let i = 0; i < patches; i++) {
    const cx = rng.int(1, width - 2);
    const cy = rng.int(1, height - 2);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (rng.float() < 0.6) set({ x: cx + dx, y: cy + dy }, 'rough');
      }
    }
  }

  // Crates and low walls: half cover (M1).
  const crates = count(7, 10);
  for (let i = 0; i < crates; i++) {
    const cx = rng.int(1, width - 2);
    const cy = rng.int(1, height - 2);
    set({ x: cx, y: cy }, 'cover');
    if (rng.float() < 0.5)
      set(rng.float() < 0.5 ? { x: cx + 1, y: cy } : { x: cx, y: cy + 1 }, 'cover');
  }

  // Short wall segments (ruins).
  const walls = count(5, 8);
  for (let i = 0; i < walls; i++) {
    const horizontal = rng.float() < 0.5;
    const length = rng.int(2, 4);
    const sx = rng.int(1, width - 2);
    const sy = rng.int(1, height - 2);
    for (let k = 0; k < length; k++) {
      set(horizontal ? { x: sx + k, y: sy } : { x: sx, y: sy + k }, 'wall');
    }
  }
  return { width, height, tiles };
}

/** True if every walkable tile is reachable from the first player spawn (ignoring units). */
function isConnected(map: MapData): boolean {
  const start = PLAYER_SPAWNS[0]!;
  const seen = new Set<string>([coordKey(start)]);
  const queue: Coord[] = [start];
  while (queue.length > 0) {
    const c = queue.shift()!;
    for (const d of DIRECTIONS) {
      if (isDiagonal(d)) continue;
      const n = { x: c.x + d.x, y: c.y + d.y };
      const tile = tileAt(map, n);
      if (!tile || BALANCE.tileMoveCost[tile.kind] === null || seen.has(coordKey(n))) continue;
      seen.add(coordKey(n));
      queue.push(n);
    }
  }
  const walkable = map.tiles.filter((t) => BALANCE.tileMoveCost[t.kind] !== null).length;
  return seen.size === walkable;
}

/** Builds a unit at full budget with the M1 starting kit (leather jerkin, bandages). */
export function createUnit(spec: UnitSpec): Unit {
  const maxHp = maxHpFor(spec.attributes);
  const unit: Unit = {
    id: spec.id,
    name: spec.name,
    side: spec.side,
    pos: { ...spec.pos },
    facing: spec.facing,
    attributes: { ...spec.attributes },
    stance: 'standing',
    hp: spec.hp ?? maxHp,
    maxHp,
    mp: 0,
    ap: 0,
    load: 0,
    freeFacing: false,
    weapon: spec.weapon,
    loaded: true,
    armor: { head: 0, torso: BALANCE.armor.leather, legs: 0 },
    bleeding: 0,
    legWounds: 0,
    bandages:
      spec.side === 'player' ? BALANCE.wounds.soldierBandages : BALANCE.wounds.enemyBandages,
    downed: false,
    autoDuckUsed: false,
    freeStandUp: false,
    ...(spec.holdsGround ? { holdsGround: true } : {}),
  };
  return { ...unit, mp: baseMovementPoints(unit), ap: baseActionPoints() };
}

/** Assembles a GameState from a map and units, with intel already computed. */
export function buildBattle(map: MapData, specs: UnitSpec[], rng: GameState['rng']): GameState {
  const units: Record<string, Unit> = {};
  for (const spec of specs) units[spec.id] = createUnit(spec);
  const state: GameState = {
    version: 2,
    map,
    units,
    unitOrder: specs.map((s) => s.id),
    turn: { number: 1, side: 'player' },
    rng,
    status: 'playing',
    intel: { player: {}, enemy: {} },
  };
  return { ...state, intel: updateIntel(state) };
}

export function createSkirmish(seed: number, options: SkirmishOptions = {}): GameState {
  const width = options.width ?? SKIRMISH_SIZE;
  const height = options.height ?? SKIRMISH_SIZE;
  const rng = new RngCursor(createRng(seed));

  let map = generateMap(rng, width, height);
  for (let attempt = 0; attempt < 50 && !isConnected(map); attempt++) {
    map = generateMap(rng, width, height);
  }
  return buildBattle(map, UNIT_SPECS, rng.state);
}

/** Map rows: '.' grass, ',' rough, 'c' cover, '#' wall. */
export function mapFromRows(rows: readonly string[]): MapData {
  const kinds: Record<string, Tile['kind']> = {
    '.': 'grass',
    ',': 'rough',
    c: 'cover',
    '#': 'wall',
  };
  const tiles: Tile[] = [];
  for (const row of rows) {
    for (const ch of row) tiles.push({ kind: kinds[ch] ?? 'grass', height: 0 });
  }
  return { width: rows[0]?.length ?? 0, height: rows.length, tiles };
}

const DUEL_MAP = [
  '..........',
  '..c....#..',
  '..c....#..',
  '..........',
  '..........',
  '...,,.....',
  '.....#c...',
  '..........',
];

/** A tiny 1-vs-1 for tests and quick manual checks: the enemy is visible from the start. */
export function createDuel(seed: number): GameState {
  return buildBattle(
    mapFromRows(DUEL_MAP),
    [
      {
        id: 'p1',
        name: 'Mira',
        side: 'player',
        pos: { x: 2, y: 4 },
        facing: 2,
        attributes: attrs({ agility: 60, marksmanship: 65 }),
        weapon: 'shortBow',
      },
      {
        id: 'e1',
        name: 'Deserter',
        side: 'enemy',
        pos: { x: 7, y: 4 },
        facing: 6,
        attributes: attrs({ agility: 30, health: 30, marksmanship: 40 }),
        weapon: 'shortBow',
        hp: 4,
        // Cornered: fights to the end, so the duel stays a fight (GDD §4.9).
        holdsGround: true,
      },
    ],
    createRng(seed),
  );
}

export type ScenarioId = 'skirmish' | 'duel';

/** Scenario registry (URL parameter `?scenario=`). */
export const SCENARIOS: Record<ScenarioId, (seed: number) => GameState> = {
  skirmish: (seed) => createSkirmish(seed),
  duel: (seed) => createDuel(seed),
};

export function isScenarioId(value: string): value is ScenarioId {
  return value in SCENARIOS;
}
