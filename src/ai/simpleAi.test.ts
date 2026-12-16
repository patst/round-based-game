import { describe, expect, it } from 'vitest';
import {
  applyCommands,
  coverAgainst,
  createSkirmish,
  updateIntel,
  type Command,
  type GameState,
  type Unit,
} from '../core';
import { planTurn } from './simpleAi';
import { makeMap, makeState, makeUnit } from '../../tests/helpers';

/** Enemy-turn state with intel computed like after a real command. */
function enemyTurn(rows: string[], units: Unit[], partial: Partial<GameState> = {}): GameState {
  const state = makeState(makeMap(rows), units, { turn: { number: 1, side: 'enemy' }, ...partial });
  return { ...state, intel: partial.intel ?? updateIntel(state) };
}

function play(state: GameState): GameState {
  const r = applyCommands(state, planTurn(state, state.turn.side));
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

const types = (commands: Command[]) => commands.map((c) => c.type);

describe('enemy AI (GDD §4.9, M1)', () => {
  it('guards when it knows no enemy (fair: no peeking through fog)', () => {
    const state = enemyTurn(
      ['....................'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 } }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 19, y: 0 } }), // 19 tiles: out of sight
      ],
    );
    expect(planTurn(state)).toEqual([{ type: 'endTurn', side: 'enemy' }]);
  });

  it('walks towards the last known position of a hidden enemy', () => {
    const state = enemyTurn(
      ['....................'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 } }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 19, y: 0 }, weapon: 'sword' }),
      ],
      { intel: { player: {}, enemy: { p: { x: 3, y: 0 } } } },
    );
    const after = play(state);
    expect(after.units.e!.pos.x).toBeLessThan(19);
  });

  it('shoots a visible enemy in range: two snap shots with a bow', () => {
    const state = enemyTurn(
      ['........'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 }, mp: 0 }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 5, y: 0 } }),
      ],
    );
    const commands = planTurn(state);
    expect(types(commands).filter((t) => t === 'attack')).toHaveLength(2);
    expect(commands.at(-1)).toEqual({ type: 'endTurn', side: 'enemy' });
  });

  it('melee units close in and strike', () => {
    const state = enemyTurn(
      ['........'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 }, mp: 0 }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 4, y: 0 }, weapon: 'sword', mp: 6 }),
      ],
    );
    const commands = planTurn(state);
    expect(types(commands)).toContain('move');
    expect(types(commands)).toContain('attack');
    const after = applyCommands(state, commands);
    expect(after.ok && after.state.units.e!.pos).toEqual({ x: 1, y: 0 });
  });

  it('prefers a tile with cover from which it can still shoot', () => {
    const state = enemyTurn(
      [
        '..........', //
        '......c...',
        '..........',
      ],
      [
        makeUnit({ id: 'p', pos: { x: 2, y: 1 }, mp: 0 }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 8, y: 0 }, mp: 3 }),
      ],
    );
    const commands = planTurn(state);
    expect(types(commands)).toContain('attack');
    const after = applyCommands(state, commands);
    if (!after.ok) throw new Error(after.message);
    expect(coverAgainst(after.state.map, after.state.units.e!.pos, { x: 2, y: 1 })).toBe('half');
  });

  it('moves to where the target has no cover', () => {
    const state = enemyTurn(
      [
        '..........', //
        '......c...',
        '..........',
      ],
      [
        makeUnit({ id: 'p', pos: { x: 6, y: 0 }, mp: 0 }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 8, y: 2 }, mp: 3 }),
      ],
    );
    const after = play(state);
    expect(coverAgainst(after.map, { x: 6, y: 0 }, after.units.e!.pos)).toBe('none');
  });

  it('bandages itself when it bleeds badly', () => {
    const state = enemyTurn(
      ['....................'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 } }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 19, y: 0 }, bleeding: 2, hp: 30 }),
      ],
    );
    expect(planTurn(state)[0]).toEqual({
      type: 'bandage',
      side: 'enemy',
      unitId: 'e',
      targetId: 'e',
    });
  });

  it('stands up for free after an auto-duck (combat.md C8, Q23)', () => {
    const state = enemyTurn(
      ['....................'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 } }),
        makeUnit({
          id: 'e',
          side: 'enemy',
          pos: { x: 19, y: 0 },
          stance: 'ducked',
          freeStandUp: true,
        }),
      ],
    );
    expect(planTurn(state)[0]).toEqual({
      type: 'setStance',
      side: 'enemy',
      unitId: 'e',
      stance: 'standing',
    });
  });

  it('reloads an unloaded crossbow before shooting', () => {
    const state = enemyTurn(
      ['........'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 }, mp: 0 }),
        makeUnit({
          id: 'e',
          side: 'enemy',
          pos: { x: 5, y: 0 },
          weapon: 'crossbow',
          loaded: false,
        }),
      ],
    );
    const t = types(planTurn(state));
    expect(t.indexOf('reload')).toBeGreaterThanOrEqual(0);
    expect(t.indexOf('reload')).toBeLessThan(t.indexOf('attack'));
  });

  it('is deterministic', () => {
    const state = enemyTurn(
      ['........'],
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 } }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 5, y: 0 } }),
      ],
    );
    expect(planTurn(state)).toEqual(planTurn(state));
  });

  it('AI vs AI skirmishes only issue valid commands and end with a winner', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let state = createSkirmish(seed);
      // Let the player side know where the enemies are, so both sides engage.
      const enemyPositions = Object.fromEntries(
        state.unitOrder
          .filter((id) => state.units[id]!.side === 'enemy')
          .map((id) => [id, state.units[id]!.pos]),
      );
      state = { ...state, intel: { ...state.intel, player: enemyPositions } };
      for (let turn = 0; turn < 120 && state.status === 'playing'; turn++) state = play(state);
      expect(state.status).not.toBe('playing');
    }
  });
  it('stops when a soldier comes into view mid-move, then attacks (GDD §4.7, Q27)', () => {
    // The archer remembers Mira at (8,2), but she has moved behind the wall at (2,0).
    const archer = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 0, y: 2 }, mp: 8 });
    const mira = makeUnit({ id: 'p1', pos: { x: 2, y: 0 } });
    const state = enemyTurn(['.........', '###......', '.........'], [archer, mira], {
      intel: { player: {}, enemy: { p1: { x: 8, y: 2 } } },
    });
    const commands = planTurn(state, 'enemy');
    const result = applyCommands(state, commands);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.events.some((e) => e.type === 'moveInterrupted')).toBe(true);
    expect(commands.some((c) => c.type === 'attack' && c.targetId === 'p1')).toBe(true);
  });
});
