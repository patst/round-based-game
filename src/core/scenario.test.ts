import { describe, expect, it } from 'vitest';
import { SCENARIOS, createDuel, createSkirmish, isScenarioId } from './scenario';
import { visibleEnemyIds } from './rules/visibility';
import { tileAt } from './grid';
import { deserializeState, serializeState, SaveFormatError } from './serialization';

describe('skirmish scenario', () => {
  it('is deterministic for a seed', () => {
    expect(createSkirmish(1234)).toEqual(createSkirmish(1234));
  });

  it('differs between seeds', () => {
    expect(createSkirmish(1).map).not.toEqual(createSkirmish(2).map);
  });

  it('places every unit on walkable terrain with a fresh budget', () => {
    for (const seed of [1, 2, 3, 42, 999]) {
      const state = createSkirmish(seed);
      for (const id of state.unitOrder) {
        const unit = state.units[id]!;
        expect(['grass', 'rough']).toContain(tileAt(state.map, unit.pos)?.kind);
        expect(unit.mp).toBeGreaterThan(0);
        expect(unit.ap).toBe(4);
        expect(unit.hp).toBe(unit.maxHp);
      }
    }
  });

  it('starts with the player on turn 1', () => {
    expect(createSkirmish(5).turn).toEqual({ number: 1, side: 'player' });
  });

  it('has 2 soldiers against 3 enemies, with cover on the map (GDD §8, M1)', () => {
    const state = createSkirmish(5);
    const sides = state.unitOrder.map((id) => state.units[id]!.side);
    expect(sides.filter((s) => s === 'player')).toHaveLength(2);
    expect(sides.filter((s) => s === 'enemy')).toHaveLength(3);
    expect(state.map.tiles.some((t) => t.kind === 'cover')).toBe(true);
  });

  it('starts with the enemies out of sight', () => {
    for (const seed of [1, 2, 3, 42, 999]) {
      expect(visibleEnemyIds(createSkirmish(seed), 'player')).toEqual([]);
    }
  });

  it('stores height 0 on every tile (GDD §4.1)', () => {
    expect(createSkirmish(5).map.tiles.every((t) => t.height === 0)).toBe(true);
  });
});

describe('duel scenario', () => {
  it('shows the enemy from the start', () => {
    const state = createDuel(1);
    expect(visibleEnemyIds(state, 'player')).toEqual(['e1']);
    expect(state.intel.player.e1).toEqual({ x: 7, y: 4 });
  });

  it('is in the scenario registry', () => {
    expect(isScenarioId('duel')).toBe(true);
    expect(isScenarioId('nope')).toBe(false);
    expect(SCENARIOS.duel(3)).toEqual(createDuel(3));
  });
});

describe('serialization (ADR-0003)', () => {
  it('round-trips the game state', () => {
    const state = createSkirmish(77);
    expect(deserializeState(serializeState(state))).toEqual(state);
  });

  it('rejects invalid JSON', () => {
    expect(() => deserializeState('not json')).toThrow(SaveFormatError);
  });

  it('rejects unknown versions', () => {
    const text = JSON.stringify({ ...createSkirmish(1), version: 99 });
    expect(() => deserializeState(text)).toThrow(/Unsupported save version/);
  });

  it('rejects incomplete data', () => {
    expect(() => deserializeState(JSON.stringify({ version: 2 }))).toThrow(/incomplete/);
  });

  it('rejects version 1 saves from M0 (no migration, M1 milestone doc)', () => {
    const m0Save: Record<string, unknown> = { ...createSkirmish(1), version: 1 };
    delete m0Save.intel;
    expect(() => deserializeState(JSON.stringify(m0Save))).toThrow(/Unsupported save version: 1/);
  });
});
