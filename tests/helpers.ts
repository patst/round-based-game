import { baseActionPoints, baseMovementPoints, maxHpFor } from '../src/core';
import type { Attributes, GameState, MapData, Tile, TileKind, Unit } from '../src/core';

/**
 * Scenario builders for tests. Prefer these small builders over large fixtures
 * (docs/guidelines/testing.md).
 */

/**
 * Builds a map from rows of characters:
 *   '.' grass, ',' rough, 'c' cover (crate), '#' wall
 */
export function makeMap(rows: string[]): MapData {
  const kinds: Record<string, TileKind> = { '.': 'grass', ',': 'rough', c: 'cover', '#': 'wall' };
  const height = rows.length;
  const width = rows[0]!.length;
  const tiles: Tile[] = [];
  for (const row of rows) {
    if (row.length !== width) throw new Error('All rows must have the same length.');
    for (const ch of row) {
      const kind = kinds[ch];
      if (!kind) throw new Error(`Unknown map character "${ch}".`);
      tiles.push({ kind, height: 0 });
    }
  }
  return { width, height, tiles };
}

export function makeAttributes(partial: Partial<Attributes> = {}): Attributes {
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

export function makeUnit(partial: Partial<Unit> & Pick<Unit, 'id'>): Unit {
  const attributes = partial.attributes ?? makeAttributes();
  const maxHp = partial.maxHp ?? maxHpFor(attributes);
  const base: Unit = {
    name: partial.id,
    side: 'player',
    pos: { x: 0, y: 0 },
    facing: 4,
    stance: 'standing',
    attributes,
    hp: maxHp,
    maxHp,
    mp: 0,
    ap: 0,
    load: 0,
    freeFacing: false,
    weapon: 'shortBow',
    loaded: true,
    armor: { head: 0, torso: 0, legs: 0 },
    bleeding: 0,
    legWounds: 0,
    bandages: 2,
    downed: false,
    autoDuckUsed: false,
    freeStandUp: false,
    ...partial,
  };
  return {
    ...base,
    mp: partial.mp ?? baseMovementPoints(base),
    ap: partial.ap ?? baseActionPoints(),
  };
}

export function makeState(
  map: MapData,
  units: Unit[],
  partial: Partial<GameState> = {},
): GameState {
  const record: Record<string, Unit> = {};
  for (const u of units) record[u.id] = u;
  return {
    version: 2,
    map,
    units: record,
    unitOrder: units.map((u) => u.id),
    turn: { number: 1, side: 'player' },
    rng: { seed: 1, state: 1 },
    status: 'playing',
    intel: { player: {}, enemy: {} },
    ...partial,
  };
}
