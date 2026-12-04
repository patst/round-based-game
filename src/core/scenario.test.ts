import { describe, expect, it } from 'vitest';
import { createSkirmish } from './scenario';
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
        expect(tileAt(state.map, unit.pos)?.kind).not.toBe('wall');
        expect(unit.mp).toBeGreaterThan(0);
        expect(unit.ap).toBe(4);
        expect(unit.hp).toBe(unit.maxHp);
      }
    }
  });

  it('starts with the player on turn 1', () => {
    expect(createSkirmish(5).turn).toEqual({ number: 1, side: 'player' });
  });

  it('stores height 0 on every tile (GDD §4.1)', () => {
    expect(createSkirmish(5).map.tiles.every((t) => t.height === 0)).toBe(true);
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
    expect(() => deserializeState(JSON.stringify({ version: 1 }))).toThrow(/incomplete/);
  });
});
