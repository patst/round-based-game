import { describe, expect, it } from 'vitest';
import { makeAttributes, makeMap, makeState, makeUnit } from '../../../tests/helpers';
import type { GameState } from '../types';
import { applyCommand, applyCommands, battleStatus, type GameEvent } from './index';

const map = makeMap([
  '..........', //
  '..........',
  '..........',
]);

function duel(partial: { attacker?: object; target?: object; seed?: number } = {}): GameState {
  const a = makeUnit({ id: 'a', pos: { x: 0, y: 1 }, ...partial.attacker });
  const t = makeUnit({
    id: 't',
    side: 'enemy',
    pos: { x: 4, y: 1 },
    facing: 6,
    mp: 0,
    ...partial.target,
  });
  const b = makeUnit({ id: 'b', side: 'enemy', pos: { x: 9, y: 0 }, mp: 0 }); // keeps the battle going
  const seed = partial.seed ?? 1;
  return makeState(map, [a, t, b], { rng: { seed, state: seed } });
}

function attackEvent(events: GameEvent[]) {
  const e = events.find((x) => x.type === 'attacked');
  if (!e || e.type !== 'attacked') throw new Error('no attack event');
  return e;
}

/** Deterministic search for a seed with the wanted outcome (the RNG is seeded, ADR-0003). */
function findSeed(
  make: (seed: number) => GameState,
  pred: (events: GameEvent[]) => boolean,
  extra: { aimed?: boolean; bodyPart?: 'head' | 'torso' | 'legs' } = {},
) {
  for (let seed = 1; seed < 500; seed++) {
    const r = applyCommand(make(seed), {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
      ...extra,
    });
    if (r.ok && pred(r.events)) return seed;
  }
  throw new Error('no seed found');
}

describe('attack command (combat.md)', () => {
  it('costs 2 AP snap / 3 AP aimed and turns the attacker to the target', () => {
    const state = duel({ attacker: { facing: 0 } });
    const snap = applyCommand(state, {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    expect(snap.ok && snap.state.units.a!.ap).toBe(2);
    expect(snap.ok && snap.state.units.a!.facing).toBe(2);
    const aimed = applyCommand(state, {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: true,
      bodyPart: 'legs',
    });
    expect(aimed.ok && aimed.state.units.a!.ap).toBe(1);
  });

  it('does not mutate the input state and advances the RNG', () => {
    const state = duel();
    const before = structuredClone(state);
    const r = applyCommand(state, {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    expect(state).toEqual(before);
    expect(r.ok && r.state.rng.state).not.toBe(state.rng.state);
  });

  it('is deterministic for the same RNG state', () => {
    const cmd = {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    } as const;
    expect(applyCommand(duel({ seed: 7 }), cmd)).toEqual(applyCommand(duel({ seed: 7 }), cmd));
  });

  it('a hit deals damage and causes bleeding (GDD §4.6)', () => {
    const seed = findSeed(
      (s) => duel({ seed: s }),
      (ev) => attackEvent(ev).hit && !attackEvent(ev).critical,
    );
    const r = applyCommand(duel({ seed }), {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    if (!r.ok) throw new Error(r.message);
    const e = attackEvent(r.events);
    const t = r.state.units.t!;
    expect(e.damage).toBeGreaterThan(0);
    expect(t.hp).toBe(t.maxHp - e.damage);
    expect(t.bleeding).toBe(1);
  });

  it('a miss changes nothing on the target (no grazes, C7)', () => {
    const seed = findSeed(
      (s) => duel({ seed: s }),
      (ev) => !attackEvent(ev).hit,
    );
    const r = applyCommand(duel({ seed }), {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.units.t!.hp).toBe(r.state.units.t!.maxHp);
    expect(r.state.units.t!.bleeding).toBe(0);
  });

  it('a critical hit adds two bleeding wounds', () => {
    const make = (s: number) => duel({ seed: s, target: { facing: 2 } }); // attacked from behind
    const seed = findSeed(make, (ev) => attackEvent(ev).critical);
    const r = applyCommand(make(seed), {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    expect(r.ok && r.state.units.t!.bleeding).toBe(2);
  });

  it('a leg hit costs MP now and every later turn (C3)', () => {
    const make = (s: number) => duel({ seed: s, target: { mp: 3 } });
    const seed = findSeed(make, (ev) => attackEvent(ev).hit, { aimed: true, bodyPart: 'legs' });
    const r = applyCommand(make(seed), {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: true,
      bodyPart: 'legs',
    });
    if (!r.ok) throw new Error(r.message);
    const t = r.state.units.t!;
    expect(t.legWounds).toBe(1);
    expect(t.mp).toBe(3 - 1 - 1); // auto-duck 1, leg wound 1
    const next = applyCommand(r.state, { type: 'endTurn', side: 'player' });
    if (!next.ok) throw new Error(next.message);
    const healthy = makeUnit({ id: 'x', hp: t.hp, maxHp: t.maxHp });
    expect(next.state.units.t!.mp).toBe(healthy.mp - 1 + t.mp); // −1 per leg wound, + carried MP
  });

  it('auto-ducks a standing target with MP once per turn (C8)', () => {
    const state = duel({ target: { mp: 2 } });
    const cmd = {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    } as const;
    const first = applyCommand(state, cmd);
    if (!first.ok) throw new Error(first.message);
    expect(first.events[0]).toEqual({ type: 'autoDucked', unitId: 't' });
    expect(first.state.units.t!.stance).toBe('ducked');
    expect(first.state.units.t!.autoDuckUsed).toBe(true);
    const standAgain = {
      ...first.state,
      units: { ...first.state.units, t: { ...first.state.units.t!, stance: 'standing' as const } },
    };
    const second = applyCommand(standAgain, cmd);
    expect(second.ok && second.events.some((e) => e.type === 'autoDucked')).toBe(false);
  });

  it('downs the target at 0 HP and ends the battle when no enemy stands (GDD §4.8)', () => {
    const make = (s: number) => {
      const st = duel({ seed: s, target: { hp: 1 } });
      const units = { ...st.units };
      delete units.b;
      return { ...st, units, unitOrder: ['a', 't'] };
    };
    const seed = findSeed(make, (ev) => attackEvent(ev).hit);
    const r = applyCommand(make(seed), {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.units.t!.downed).toBe(true);
    expect(r.state.units.t!.hp).toBe(0);
    expect(r.events.map((e) => e.type)).toEqual(['attacked', 'unitDowned', 'battleEnded']);
    expect(r.state.status).toBe('won');
    const after = applyCommand(r.state, { type: 'endTurn', side: 'player' });
    expect(after.ok).toBe(false);
  });

  it('rejects attacks the rules forbid', () => {
    const state = duel();
    const base = { type: 'attack', side: 'player', unitId: 'a', aimed: false } as const;
    const bad = (cmd: object, reason: string) =>
      expect(applyCommand(state, { ...base, ...cmd } as never)).toMatchObject({
        ok: false,
        reason,
      });
    bad({ targetId: 'nobody' }, 'unknownUnit');
    bad({ targetId: 'a' }, 'invalidTarget');
    bad({ targetId: 't', aimed: true, bodyPart: 'tail' }, 'invalidTarget');
    const noAp = { ...state, units: { ...state.units, a: { ...state.units.a!, ap: 1 } } };
    expect(applyCommand(noAp, { ...base, targetId: 't' })).toMatchObject({
      ok: false,
      reason: 'notEnoughAp',
    });
  });

  it('hit rate matches the previewed chance (statistical, fixed seeds)', () => {
    let hits = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const r = applyCommand(duel({ seed }), {
        type: 'attack',
        side: 'player',
        unitId: 'a',
        targetId: 't',
        aimed: false,
      });
      if (r.ok && attackEvent(r.events).hit) hits++;
    }
    // Chance: 30 + 25 + 5 − 5 = 55 %.
    expect(hits / 400).toBeGreaterThan(0.47);
    expect(hits / 400).toBeLessThan(0.63);
  });
});

describe('free stand-up after auto-duck (combat.md C8, Q23)', () => {
  it('a unit that auto-ducked may stand up for free on its next turn, once', () => {
    const state = duel({ target: { mp: 2 } });
    const shot = applyCommand(state, {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    if (!shot.ok) throw new Error(shot.message);
    const enemyTurn = applyCommand(shot.state, { type: 'endTurn', side: 'player' });
    if (!enemyTurn.ok) throw new Error(enemyTurn.message);
    const t = enemyTurn.state.units.t!;
    expect(t).toMatchObject({ stance: 'ducked', freeStandUp: true, autoDuckUsed: false });

    const stand = applyCommand(enemyTurn.state, {
      type: 'setStance',
      side: 'enemy',
      unitId: 't',
      stance: 'standing',
    });
    if (!stand.ok) throw new Error(stand.message);
    expect(stand.state.units.t).toMatchObject({ stance: 'standing', mp: t.mp, freeStandUp: false });
    expect(stand.events).toContainEqual({
      type: 'stanceChanged',
      unitId: 't',
      stance: 'standing',
      cost: 0,
    });

    // Ducking and standing again costs the normal 1 MP each.
    const duck = applyCommands(stand.state, [
      { type: 'setStance', side: 'enemy', unitId: 't', stance: 'ducked' },
      { type: 'setStance', side: 'enemy', unitId: 't', stance: 'standing' },
    ]);
    expect(duck.ok && duck.state.units.t!.mp).toBe(t.mp - 2);
  });

  it('a unit that ducked on purpose pays 1 MP to stand up', () => {
    const state = duel({ attacker: { stance: 'ducked' } });
    const r = applyCommands(state, [
      { type: 'endTurn', side: 'player' },
      { type: 'endTurn', side: 'enemy' },
    ]);
    if (!r.ok) throw new Error(r.message);
    expect(r.state.units.a!.freeStandUp).toBe(false);
  });
});

describe('reload (GDD §4.4)', () => {
  it('a crossbow must reload (2 AP) after a shot', () => {
    const state = duel({ attacker: { weapon: 'crossbow' } });
    const shot = applyCommand(state, {
      type: 'attack',
      side: 'player',
      unitId: 'a',
      targetId: 't',
      aimed: false,
    });
    if (!shot.ok) throw new Error(shot.message);
    expect(shot.state.units.a!.loaded).toBe(false);
    expect(
      applyCommand(shot.state, {
        type: 'attack',
        side: 'player',
        unitId: 'a',
        targetId: 't',
        aimed: false,
      }),
    ).toMatchObject({ ok: false, reason: 'notLoaded' });
    const reload = applyCommand(shot.state, { type: 'reload', side: 'player', unitId: 'a' });
    expect(reload.ok && reload.state.units.a).toMatchObject({ loaded: true, ap: 0 });
    expect(applyCommand(state, { type: 'reload', side: 'player', unitId: 'a' })).toMatchObject({
      ok: false,
      reason: 'noChange',
    });
  });
});

describe('bandage (GDD §5.5)', () => {
  const twoSoldiers = (medicine: number) =>
    makeState(map, [
      makeUnit({ id: 'm', pos: { x: 0, y: 0 }, attributes: makeAttributes({ medicine }) }),
      makeUnit({ id: 'w', pos: { x: 1, y: 1 }, bleeding: 2, hp: 20 }),
      makeUnit({ id: 'e', side: 'enemy', pos: { x: 9, y: 2 } }),
    ]);

  it('stops the bleeding of an adjacent ally without healing', () => {
    const r = applyCommand(twoSoldiers(55), {
      type: 'bandage',
      side: 'player',
      unitId: 'm',
      targetId: 'w',
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.units.w).toMatchObject({ bleeding: 0, hp: 20 });
    expect(r.state.units.m).toMatchObject({ ap: 3, bandages: 1 });
  });

  it('rejects when not bleeding, too far, or out of bandages', () => {
    const state = twoSoldiers(20);
    const cmd = { type: 'bandage', side: 'player', unitId: 'm', targetId: 'w' } as const;
    expect(applyCommand(state, { ...cmd, targetId: 'm' })).toMatchObject({
      ok: false,
      reason: 'noChange',
    });
    const far = {
      ...state,
      units: { ...state.units, w: { ...state.units.w!, pos: { x: 3, y: 0 } } },
    };
    expect(applyCommand(far, cmd)).toMatchObject({ ok: false, reason: 'outOfRange' });
    const empty = { ...state, units: { ...state.units, m: { ...state.units.m!, bandages: 0 } } };
    expect(applyCommand(empty, cmd)).toMatchObject({ ok: false, reason: 'noChange' });
    expect(applyCommand(state, { ...cmd, targetId: 'e' })).toMatchObject({
      ok: false,
      reason: 'invalidTarget',
    });
  });
});

describe('bleeding and downed at turn start (GDD §4.6, §5.3)', () => {
  it('bleeding units lose 1 HP per wound when their turn starts', () => {
    const state = makeState(map, [
      makeUnit({ id: 'p', pos: { x: 0, y: 0 } }),
      makeUnit({ id: 'e', side: 'enemy', pos: { x: 9, y: 0 }, bleeding: 3, hp: 20 }),
      makeUnit({ id: 'e2', side: 'enemy', pos: { x: 9, y: 2 } }),
    ]);
    const r = applyCommand(state, { type: 'endTurn', side: 'player' });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.units.e!.hp).toBe(17);
    expect(r.events).toContainEqual({ type: 'bled', unitId: 'e', damage: 3 });
  });

  it('bleeding can down a unit and lose the battle', () => {
    const state = makeState(
      map,
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 }, bleeding: 2, hp: 1 }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 9, y: 0 } }),
      ],
      { turn: { number: 1, side: 'enemy' } },
    );
    const r = applyCommand(state, { type: 'endTurn', side: 'enemy' });
    if (!r.ok) throw new Error(r.message);
    expect(r.state.units.p).toMatchObject({ hp: 0, downed: true, bleeding: 0, mp: 0, ap: 0 });
    expect(r.state.status).toBe('lost');
    expect(r.events.at(-1)).toEqual({ type: 'battleEnded', status: 'lost' });
  });

  it('downed units cannot act or be commanded', () => {
    const state = makeState(map, [
      makeUnit({ id: 'p', pos: { x: 0, y: 0 }, downed: true, hp: 0 }),
      makeUnit({ id: 'q', pos: { x: 0, y: 2 } }),
      makeUnit({ id: 'e', side: 'enemy', pos: { x: 9, y: 0 } }),
    ]);
    expect(
      applyCommand(state, { type: 'move', side: 'player', unitId: 'p', to: { x: 1, y: 0 } }),
    ).toMatchObject({ ok: false, reason: 'downed' });
    expect(battleStatus(state)).toBe('playing');
  });

  it('applyCommands stops after the battle ends', () => {
    const state = makeState(
      map,
      [
        makeUnit({ id: 'p', pos: { x: 0, y: 0 }, bleeding: 1, hp: 1 }),
        makeUnit({ id: 'e', side: 'enemy', pos: { x: 9, y: 0 } }),
      ],
      { turn: { number: 1, side: 'enemy' } },
    );
    const r = applyCommands(state, [
      { type: 'endTurn', side: 'enemy' },
      { type: 'endTurn', side: 'player' },
    ]);
    expect(r.ok && r.state.status).toBe('lost');
  });
});
