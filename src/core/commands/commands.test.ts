import { describe, expect, it } from 'vitest';
import { applyCommand, applyCommands } from './index';
import { sideCanSee } from '../rules/visibility';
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

describe('interrupted moves (GDD §4.7, Q27)', () => {
  // A wall hides the bandit at (2,0) from the corridor below it until Mira passes its end.
  const map = makeMap([
    '.........', //
    '###......',
    '.........',
  ]);
  const mira = makeUnit({
    id: 'p1',
    pos: { x: 0, y: 2 },
    attributes: makeAttributes({ agility: 100 }),
  }); // 8 MP
  const bandit = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 2, y: 0 } });
  const move = { type: 'move', side: 'player', unitId: 'p1', to: { x: 8, y: 2 } } as const;
  /** First x on the corridor from which the bandit is in sight. */
  const firstSeenX = () => {
    for (let x = 0; x <= 8; x++) {
      const probe = makeState(map, [{ ...mira, pos: { x, y: 2 } }, bandit]);
      if (sideCanSee(probe, 'player', bandit.pos)) return x;
    }
    return -1;
  };

  it('stops on the tile where a hidden enemy comes into view and pays only for that part', () => {
    const stopX = firstSeenX();
    expect(stopX).toBeGreaterThan(0);
    expect(stopX).toBeLessThan(8);
    const result = applyCommand(makeState(map, [mira, bandit]), move);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const p1 = result.state.units.p1!;
    expect(p1.pos).toEqual({ x: stopX, y: 2 });
    expect(p1.mp).toBe(8 - stopX);
    expect(p1.freeFacing).toBe(true);
    expect(result.events).toEqual([
      {
        type: 'unitMoved',
        unitId: 'p1',
        cost: stopX,
        path: Array.from({ length: stopX + 1 }, (_, x) => ({ x, y: 2 })),
      },
      { type: 'moveInterrupted', unitId: 'p1', spotted: ['e1'] },
    ]);
    expect(result.state.intel.player.e1).toEqual(bandit.pos);
    // The remaining MP can be used: the same order again goes all the way now.
    const again = applyCommand(result.state, move);
    expect(again.ok && again.state.units.p1!.pos).toEqual({ x: 8, y: 2 });
    expect(again.ok && again.events.some((e) => e.type === 'moveInterrupted')).toBe(false);
  });

  it('enemies already in view, downed enemies and own units do not interrupt', () => {
    const inView = makeUnit({ id: 'e2', side: 'enemy', pos: { x: 8, y: 0 } });
    const downed = { ...bandit, downed: true };
    const friend = makeUnit({ id: 'p2', pos: { x: 3, y: 0 } });
    const result = applyCommand(makeState(map, [mira, downed, inView, friend]), move);
    expect(result.ok && result.state.units.p1!.pos).toEqual({ x: 8, y: 2 });
  });

  it('no interrupt when the enemy comes into view on the last tile', () => {
    const stopX = firstSeenX();
    const result = applyCommand(makeState(map, [mira, bandit]), {
      ...move,
      to: { x: stopX, y: 2 },
    });
    expect(result.ok && result.events.map((e) => e.type)).toEqual(['unitMoved']);
  });

  it('plans the path with what the side knows: a hidden enemy does not steer it', () => {
    // The hidden bandit stands on the shortest path; the planned path goes through it,
    // and the move stops when the bandit comes into view, before reaching its tile.
    const blocker = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 7, y: 2 } });
    const longMap = makeMap(['.........', '.........', '.........']);
    const far = makeUnit({ ...mira, attributes: makeAttributes({ agility: 100, perception: 0 }) });
    const state = makeState(longMap, [{ ...far, pos: { x: 0, y: 2 } }, blocker]);
    expect(sideCanSee(state, 'player', blocker.pos)).toBe(false); // 7 tiles > sight 6
    const result = applyCommand(state, move);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.units.p1!.pos).toEqual({ x: 1, y: 2 });
    expect(result.events[1]).toEqual({ type: 'moveInterrupted', unitId: 'p1', spotted: ['e1'] });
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

describe('flee command (GDD §4.8, Q36)', () => {
  const map = makeMap(['......', '......', '......', '......']);
  const enemyTurn = { turn: { number: 1, side: 'enemy' as const } };

  it('a unit on an edge tile leaves the battle for 1 MP and is forgotten by both sides', () => {
    const mira = makeUnit({ id: 'p1', pos: { x: 2, y: 1 } });
    const runner = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 5, y: 1 }, mp: 1, hp: 5 });
    const other = makeUnit({ id: 'e2', side: 'enemy', pos: { x: 4, y: 2 }, mp: 4 });
    const state = makeState(map, [mira, runner, other], {
      ...enemyTurn,
      intel: { player: { e1: { x: 5, y: 1 }, e2: { x: 4, y: 2 } }, enemy: { p1: { x: 2, y: 1 } } },
    });
    const result = applyCommand(state, { type: 'flee', side: 'enemy', unitId: 'e1' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.events).toEqual([{ type: 'unitFled', unitId: 'e1', pos: { x: 5, y: 1 } }]);
    expect(result.state.units.e1).toBeUndefined();
    expect(result.state.unitOrder).toEqual(['p1', 'e2']);
    expect(result.state.intel.player.e1).toBeUndefined();
    expect(result.state.status).toBe('playing');
  });

  it('needs an edge tile and 1 MP', () => {
    const inside = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 3, y: 1 }, mp: 4 });
    const tired = makeUnit({ id: 'e2', side: 'enemy', pos: { x: 0, y: 3 }, mp: 0 });
    const mira = makeUnit({ id: 'p1', pos: { x: 1, y: 1 } });
    const state = makeState(map, [mira, inside, tired], enemyTurn);
    const a = applyCommand(state, { type: 'flee', side: 'enemy', unitId: 'e1' });
    expect(a.ok || a.reason).toBe('notAtEdge');
    const b = applyCommand(state, { type: 'flee', side: 'enemy', unitId: 'e2' });
    expect(b.ok || b.reason).toBe('notEnoughMp');
  });

  it('the player wins when the last enemy standing flees', () => {
    const mira = makeUnit({ id: 'p1', pos: { x: 2, y: 1 } });
    const down = makeUnit({ id: 'e1', side: 'enemy', pos: { x: 3, y: 2 }, downed: true, hp: 0 });
    const runner = makeUnit({ id: 'e2', side: 'enemy', pos: { x: 5, y: 0 }, mp: 2 });
    const state = makeState(map, [mira, down, runner], enemyTurn);
    const result = applyCommand(state, { type: 'flee', side: 'enemy', unitId: 'e2' });
    expect(result.ok && result.state.status).toBe('won');
    expect(result.ok && result.events.at(-1)).toEqual({ type: 'battleEnded', status: 'won' });
  });
});
