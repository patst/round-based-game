import { describe, expect, it } from 'vitest';
import { makeMap, makeState, makeUnit } from '../../../tests/helpers';
import { previewAttack } from './combat';
import { targetsFrom, threatsAt } from './threat';
import { viewFor } from './visibility';

const map = makeMap([
  '..........', //
  '..........',
  '....#.....',
  '..........',
  '..c.......',
  '..........',
]);

const soldier = (partial: Partial<Parameters<typeof makeUnit>[0]> = {}) =>
  makeUnit({ id: 'mira', pos: { x: 2, y: 5 }, mp: 0, ap: 4, ...partial });
const archer = (partial: Partial<Parameters<typeof makeUnit>[0]> = {}) =>
  makeUnit({ id: 'archer', side: 'enemy', pos: { x: 2, y: 1 }, ...partial });

describe('threatsAt (GDD §6, Q24/Q25)', () => {
  it('a visible ranged enemy with line of sight threatens with its aimed chance', () => {
    const view = viewFor(makeState(map, [soldier(), archer()]), 'player');
    const threats = threatsAt(view, 'mira', { x: 2, y: 5 }, 0);
    expect(threats).toHaveLength(1);
    const t = threats[0]!;
    expect(t).toMatchObject({ enemyId: 'archer', from: { x: 2, y: 1 }, seen: true, aimed: true });
    expect(t.cover).toBe('half'); // the crate at (2,4) is between them
    const expected = previewAttack(view, { ...view.units.archer!, ap: 4 }, view.units.mira!, {
      aimed: true,
      bodyPart: 'torso',
    }).hitChance;
    expect(t.chance).toBe(expected);
  });

  it('marks whether the enemy attacks from the front, side or back (Q33)', () => {
    // The archer is north of Mira (facing 0 = north).
    const view = viewFor(makeState(map, [soldier({ facing: 0 }), archer()]), 'player');
    const at = { x: 2, y: 5 };
    expect(threatsAt(view, 'mira', at, 0)[0]!.angle).toBe('front');
    expect(threatsAt(view, 'mira', at, 0, 2)[0]!.angle).toBe('flank'); // facing east
    expect(threatsAt(view, 'mira', at, 0, 4)[0]!.angle).toBe('behind'); // facing south
  });

  it('walls and range limit the threat', () => {
    const behindWall = viewFor(
      makeState(map, [soldier({ pos: { x: 4, y: 4 } }), archer({ pos: { x: 4, y: 0 } })]),
      'player',
    );
    // The wall at (4,2) blocks sight, so the archer isn't even visible.
    expect(threatsAt(behindWall, 'mira', { x: 4, y: 4 }, 0)).toEqual([]);
    const wide = makeMap(['.'.repeat(16)]);
    const far = makeState(wide, [
      soldier({ pos: { x: 0, y: 0 }, attributes: { ...soldier().attributes, perception: 100 } }),
      archer({ pos: { x: 15, y: 0 } }),
    ]);
    expect(threatsAt(viewFor(far, 'player'), 'mira', { x: 0, y: 0 }, 0)).toEqual([]); // 15 > 12
  });

  it('a melee enemy threatens only adjacent tiles', () => {
    const bandit = makeUnit({ id: 'bandit', side: 'enemy', pos: { x: 6, y: 5 }, weapon: 'mace' });
    const view = viewFor(makeState(map, [soldier({ pos: { x: 5, y: 5 } }), bandit]), 'player');
    expect(threatsAt(view, 'mira', { x: 5, y: 5 }, 0).map((t) => t.enemyId)).toEqual(['bandit']);
    expect(threatsAt(view, 'mira', { x: 4, y: 5 }, 0)).toEqual([]);
  });

  it('an unloaded crossbow can only snap (reload 2 AP + aimed 3 AP > 4 AP)', () => {
    const cross = archer({ weapon: 'crossbow', loaded: false });
    const view = viewFor(makeState(map, [soldier(), cross]), 'player');
    expect(threatsAt(view, 'mira', { x: 2, y: 5 }, 0)[0]).toMatchObject({ aimed: false });
  });

  it('auto-duck counts only when a single enemy threatens (combat.md C8)', () => {
    const one = viewFor(makeState(map, [soldier(), archer()]), 'player');
    const standing = threatsAt(one, 'mira', { x: 2, y: 5 }, 0)[0]!.chance!;
    const ducking = threatsAt(one, 'mira', { x: 2, y: 5 }, 2)[0]!.chance!;
    expect(ducking).toBeLessThan(standing);

    const two = viewFor(
      makeState(map, [soldier(), archer(), archer({ id: 'archer2', pos: { x: 6, y: 5 } })]),
      'player',
    );
    const threats = threatsAt(two, 'mira', { x: 2, y: 5 }, 2);
    expect(threats).toHaveLength(2);
    expect(threats.find((t) => t.enemyId === 'archer')!.chance).toBe(standing);
  });

  it('a remembered enemy gives a threat without a chance; a hidden unknown one gives none', () => {
    const hidden = archer({ pos: { x: 4, y: 0 } });
    const state = makeState(map, [soldier({ pos: { x: 4, y: 5 } }), hidden]);
    expect(threatsAt(viewFor(state, 'player'), 'mira', { x: 6, y: 5 }, 0)).toEqual([]);

    const remembered = viewFor(
      { ...state, intel: { player: { archer: { x: 4, y: 0 } }, enemy: {} } },
      'player',
    );
    expect(remembered.units.archer).toBeUndefined();
    expect(threatsAt(remembered, 'mira', { x: 6, y: 5 }, 0)).toEqual([
      {
        enemyId: 'archer',
        from: { x: 4, y: 0 },
        seen: false,
        chance: null,
        aimed: false,
        cover: 'none',
        angle: 'behind', // Mira faces south, the archer is to the north
      },
    ]);
    // Straight below the wall: no line of sight from the remembered position.
    expect(threatsAt(remembered, 'mira', { x: 4, y: 5 }, 0)).toEqual([]);
  });

  it('downed enemies and unknown units give nothing, and the view is not changed', () => {
    const view = viewFor(makeState(map, [soldier(), archer({ downed: true })]), 'player');
    const before = structuredClone(view);
    expect(threatsAt(view, 'mira', { x: 2, y: 5 }, 0)).toEqual([]);
    expect(threatsAt(view, 'nobody', { x: 2, y: 5 }, 0)).toEqual([]);
    expect(view).toEqual(before);
  });
});

describe('targetsFrom (GDD §6, Q26)', () => {
  it('lists visible enemies the soldier could attack from the destination', () => {
    const view = viewFor(makeState(map, [soldier(), archer()]), 'player');
    const targets = targetsFrom(view, 'mira', { x: 2, y: 3 }, 0);
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ enemyId: 'archer', aimed: true, cover: 'none' });
    expect(targets[0]!.chance).toBeGreaterThan(5);
  });

  it('uses a snap attack when only 2 AP are left, and nothing with 1 AP', () => {
    const two = viewFor(makeState(map, [soldier({ ap: 2 }), archer()]), 'player');
    expect(targetsFrom(two, 'mira', { x: 2, y: 3 }, 0)[0]).toMatchObject({ aimed: false });
    const one = viewFor(makeState(map, [soldier({ ap: 1 }), archer()]), 'player');
    expect(targetsFrom(one, 'mira', { x: 2, y: 3 }, 0)).toEqual([]);
  });

  it('accounts for reloading first', () => {
    const view = viewFor(
      makeState(map, [soldier({ weapon: 'crossbow', loaded: false, ap: 4 }), archer()]),
      'player',
    );
    expect(targetsFrom(view, 'mira', { x: 2, y: 3 }, 0)[0]).toMatchObject({ aimed: false });
  });

  it('no target behind a wall', () => {
    // Bren spots the archer, so it is in the view; from (4,4) the wall at (4,2) blocks Mira.
    const bren = makeUnit({ id: 'bren', pos: { x: 0, y: 0 } });
    const view = viewFor(
      makeState(map, [soldier({ pos: { x: 3, y: 5 } }), bren, archer({ pos: { x: 4, y: 0 } })]),
      'player',
    );
    expect(view.units.archer).toBeDefined();
    expect(targetsFrom(view, 'mira', { x: 4, y: 4 }, 0)).toEqual([]);
    expect(targetsFrom(view, 'mira', { x: 1, y: 2 }, 0)).toHaveLength(1);
  });
});
