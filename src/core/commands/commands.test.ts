import { describe, expect, it } from 'vitest';
import { applyCommand, applyCommands } from './index';
import { makeAttributes, makeMap, makeState, makeUnit } from '../../../tests/helpers';

function setup() {
  const mira = makeUnit({
    id: 'p1',
    pos: { x: 0, y: 0 },
    attributes: makeAttributes({ agility: 60 }),
  }); // 6 MP
  const bandit = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 5, y: 0 }, mp: 0 });
  const state = makeState(makeMap(['......', '......', '......']), [mira, bandit]);
  return { state, mira, bandit };
}

describe('move command', () => {
  it('moves the unit, spends MP and emits a unitMoved event', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'move',
      side: 'player',
      unitId: 'p1',
      to: { x: 3, y: 0 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.p1!.pos).toEqual({ x: 3, y: 0 });
    expect(result.state.units.p1!.mp).toBe(3);
    expect(result.events).toEqual([
      {
        type: 'unitMoved',
        unitId: 'p1',
        cost: 3,
        path: [0, 1, 2, 3].map((x) => ({ x, y: 0 })),
      },
    ]);
  });

  it('faces the direction of the last step and allows free facing afterwards', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'move',
      side: 'player',
      unitId: 'p1',
      to: { x: 0, y: 2 },
    });
    expect(result.ok && result.state.units.p1!.facing).toBe(4); // south
    expect(result.ok && result.state.units.p1!.freeFacing).toBe(true);
  });

  it('does not mutate the input state', () => {
    const { state } = setup();
    const before = JSON.stringify(state);
    applyCommand(state, { type: 'move', side: 'player', unitId: 'p1', to: { x: 2, y: 0 } });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('rejects moves beyond the MP budget', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'move',
      side: 'player',
      unitId: 'p1',
      to: { x: 4, y: 2 },
    });
    // 2 diagonals (3 MP) + 2 straight = 5 → reachable; (5,2) next to the bandit costs 6.
    expect(result.ok).toBe(true);
    const tooFar = applyCommand(
      makeState(state.map, [{ ...state.units.p1!, mp: 1 }, state.units.e1!]),
      { type: 'move', side: 'player', unitId: 'p1', to: { x: 3, y: 0 } },
    );
    expect(tooFar).toMatchObject({ ok: false, reason: 'unreachable' });
  });

  it('rejects moving enemy units', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'move',
      side: 'player',
      unitId: 'e1',
      to: { x: 4, y: 0 },
    });
    expect(result).toMatchObject({ ok: false, reason: 'notYourUnit' });
  });

  it('rejects commands from the side that is not on turn', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'move',
      side: 'enemy',
      unitId: 'e1',
      to: { x: 4, y: 0 },
    });
    expect(result).toMatchObject({ ok: false, reason: 'notYourTurn' });
  });

  it('rejects unknown units', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'move',
      side: 'player',
      unitId: 'nope',
      to: { x: 1, y: 0 },
    });
    expect(result).toMatchObject({ ok: false, reason: 'unknownUnit' });
  });

  it('rejects commands when the game is over', () => {
    const { state } = setup();
    const result = applyCommand(
      { ...state, status: 'won' },
      { type: 'move', side: 'player', unitId: 'p1', to: { x: 1, y: 0 } },
    );
    expect(result).toMatchObject({ ok: false, reason: 'gameOver' });
  });
});

describe('face command (GDD §6, Q21)', () => {
  it('is free right after a move', () => {
    const { state } = setup();
    const result = applyCommands(state, [
      { type: 'move', side: 'player', unitId: 'p1', to: { x: 2, y: 0 } },
      { type: 'face', side: 'player', unitId: 'p1', facing: 0 },
    ]);
    expect(result.ok && result.state.units.p1!.mp).toBe(4);
    expect(result.ok && result.state.units.p1!.facing).toBe(0);
  });

  it('costs 1 MP when not right after a move', () => {
    const { state } = setup();
    const result = applyCommand(state, { type: 'face', side: 'player', unitId: 'p1', facing: 0 });
    expect(result.ok && result.state.units.p1!.mp).toBe(5);
  });

  it('rejects turning without MP', () => {
    const { state } = setup();
    const noMp = makeState(state.map, [{ ...state.units.p1!, mp: 0 }, state.units.e1!]);
    const result = applyCommand(noMp, { type: 'face', side: 'player', unitId: 'p1', facing: 0 });
    expect(result).toMatchObject({ ok: false, reason: 'notEnoughMp' });
  });

  it('rejects facing the same direction', () => {
    const { state } = setup();
    const result = applyCommand(state, { type: 'face', side: 'player', unitId: 'p1', facing: 4 });
    expect(result).toMatchObject({ ok: false, reason: 'noChange' });
  });
});

describe('setStance command (GDD §4.4)', () => {
  it('costs 1 MP and ends free facing', () => {
    const { state } = setup();
    const result = applyCommands(state, [
      { type: 'move', side: 'player', unitId: 'p1', to: { x: 1, y: 0 } },
      { type: 'setStance', side: 'player', unitId: 'p1', stance: 'ducked' },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.p1!.stance).toBe('ducked');
    expect(result.state.units.p1!.mp).toBe(4);
    expect(result.state.units.p1!.freeFacing).toBe(false);
  });

  it('rejects the stance the unit already has', () => {
    const { state } = setup();
    const result = applyCommand(state, {
      type: 'setStance',
      side: 'player',
      unitId: 'p1',
      stance: 'standing',
    });
    expect(result).toMatchObject({ ok: false, reason: 'noChange' });
  });
});

describe('endTurn command (GDD §4.2, §4.3.2)', () => {
  it('hands the turn to the enemy and refreshes enemy budgets', () => {
    const { state } = setup();
    const result = applyCommand(state, { type: 'endTurn', side: 'player' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.turn).toEqual({ number: 1, side: 'enemy' });
    expect(result.state.units.e1!.mp).toBe(5); // agility 50 → 5 MP, 0 carried
    expect(result.events.map((e) => e.type)).toEqual(['turnEnded', 'turnStarted']);
  });

  it('starts a new round for the player with up to 2 carried MP', () => {
    const { state } = setup();
    const result = applyCommands(state, [
      { type: 'move', side: 'player', unitId: 'p1', to: { x: 1, y: 0 } }, // 5 MP left
      { type: 'endTurn', side: 'player' },
      { type: 'endTurn', side: 'enemy' },
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.turn).toEqual({ number: 2, side: 'player' });
    expect(result.state.units.p1!.mp).toBe(6 + 2);
    expect(result.state.units.p1!.ap).toBe(4);
  });
});
