import { describe, expect, it } from 'vitest';
import { applyCommands, chebyshev, createSkirmish, type GameState } from '../core';
import { planTurn } from './simpleAi';
import { makeMap, makeState, makeUnit } from '../../tests/helpers';

function enemyTurnState(): GameState {
  const player = makeUnit({ id: 'p1', pos: { x: 0, y: 0 } });
  const enemy = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 9, y: 0 }, mp: 5 });
  return makeState(makeMap(['..........']), [player, enemy], {
    turn: { number: 1, side: 'enemy' },
  });
}

describe('simple enemy AI (M0)', () => {
  it('moves towards the nearest player unit and ends its turn', () => {
    const state = enemyTurnState();
    const commands = planTurn(state);
    expect(commands.at(-1)).toEqual({ type: 'endTurn', side: 'enemy' });
    const result = applyCommands(state, commands);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.e1!.pos).toEqual({ x: 4, y: 0 });
    expect(result.state.turn.side).toBe('player');
  });

  it('only issues valid commands', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const start = createSkirmish(seed);
      const afterPlayer = applyCommands(start, [{ type: 'endTurn', side: 'player' }]);
      expect(afterPlayer.ok).toBe(true);
      if (!afterPlayer.ok) return;
      expect(applyCommands(afterPlayer.state, planTurn(afterPlayer.state)).ok).toBe(true);
    }
  });

  it('stops next to its target and does not move when already adjacent', () => {
    const player = makeUnit({ id: 'p1', pos: { x: 0, y: 0 } });
    const enemy = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 3, y: 0 }, mp: 10 });
    const state = makeState(makeMap(['......']), [player, enemy], {
      turn: { number: 1, side: 'enemy' },
    });
    const first = applyCommands(state, planTurn(state));
    expect(first.ok && first.state.units.e1!.pos).toEqual({ x: 1, y: 0 });
    if (!first.ok) return;
    const again = { ...first.state, turn: { number: 1, side: 'enemy' as const } };
    expect(planTurn(again)).toEqual([{ type: 'endTurn', side: 'enemy' }]);
  });

  it('is deterministic', () => {
    const state = enemyTurnState();
    expect(planTurn(state)).toEqual(planTurn(state));
  });

  it('gets closer over several rounds in a generated skirmish', () => {
    let state = createSkirmish(2024);
    const distance = (s: GameState) => chebyshev(s.units.e1!.pos, s.units.p1!.pos);
    const start = distance(state);
    for (let round = 0; round < 3; round++) {
      const r1 = applyCommands(state, [{ type: 'endTurn', side: 'player' }]);
      if (!r1.ok) throw new Error(r1.message);
      const r2 = applyCommands(r1.state, planTurn(r1.state));
      if (!r2.ok) throw new Error(r2.message);
      state = r2.state;
    }
    expect(distance(state)).toBeLessThan(start);
  });
});
