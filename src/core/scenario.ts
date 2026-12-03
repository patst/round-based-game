import { BALANCE } from './balance';
import { DIRECTIONS, coordKey, inBounds, isDiagonal, tileAt } from './grid';
import { baseActionPoints, baseMovementPoints, maxHpFor } from './rules/budget';
import { RngCursor, createRng } from './rng';
import type { Attributes, Coord, Facing, GameState, MapData, SideId, Tile, Unit } from './types';

/**
 * M0 test skirmish: a small generated map with two player soldiers and two enemies.
 * Deterministic for a given seed (ADR-0003).
 */

export interface SkirmishOptions {
  width?: number;
  height?: number;
}

interface UnitSpec {
  id: string;
  name: string;
  side: SideId;
  pos: Coord;
  facing: Facing;
  attributes: Attributes;
}

const PLAYER_SPAWNS: Coord[] = [
  { x: 2, y: 13 },
  { x: 3, y: 12 },
];
const ENEMY_SPAWNS: Coord[] = [
  { x: 12, y: 2 },
  { x: 13, y: 4 },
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
  },
  {
    id: 'p2',
    name: 'Bren',
    side: 'player',
    pos: PLAYER_SPAWNS[1]!,
    facing: 1,
    attributes: attrs({ agility: 35, strength: 70, medicine: 45 }),
  },
  {
    id: 'e1',
    name: 'Bandit',
    side: 'enemy',
    pos: ENEMY_SPAWNS[0]!,
    facing: 5,
    attributes: attrs({ agility: 40 }),
  },
  {
    id: 'e2',
    name: 'Bandit archer',
    side: 'enemy',
    pos: ENEMY_SPAWNS[1]!,
    facing: 5,
    attributes: attrs({ agility: 50, marksmanship: 55 }),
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

  // Rough patches (bushes, mud).
  const patches = rng.int(4, 7);
  for (let i = 0; i < patches; i++) {
    const cx = rng.int(1, width - 2);
    const cy = rng.int(1, height - 2);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (rng.float() < 0.6) set({ x: cx + dx, y: cy + dy }, 'rough');
      }
    }
  }

  // Short wall segments (ruins).
  const walls = rng.int(5, 8);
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

function createUnit(spec: UnitSpec): Unit {
  const maxHp = maxHpFor(spec.attributes);
  const unit: Unit = {
    ...spec,
    pos: { ...spec.pos },
    stance: 'standing',
    hp: maxHp,
    maxHp,
    mp: 0,
    ap: 0,
    load: 0,
    freeFacing: false,
  };
  return { ...unit, mp: baseMovementPoints(unit), ap: baseActionPoints() };
}

export function createSkirmish(seed: number, options: SkirmishOptions = {}): GameState {
  const width = options.width ?? 16;
  const height = options.height ?? 16;
  const rng = new RngCursor(createRng(seed));

  let map = generateMap(rng, width, height);
  for (let attempt = 0; attempt < 50 && !isConnected(map); attempt++) {
    map = generateMap(rng, width, height);
  }

  const units: Record<string, Unit> = {};
  for (const spec of UNIT_SPECS) units[spec.id] = createUnit(spec);

  return {
    version: 1,
    map,
    units,
    unitOrder: UNIT_SPECS.map((s) => s.id),
    turn: { number: 1, side: 'player' },
    rng: rng.state,
    status: 'playing',
  };
}
