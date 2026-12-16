import { describe, expect, it } from 'vitest';
import { makeAttributes, makeMap, makeState, makeUnit } from '../../../tests/helpers';
import {
  hasLineOfSight,
  sightRange,
  updateIntel,
  viewFor,
  visibleEnemyIds,
  visibleTiles,
} from './visibility';

describe('line of sight (GDD §4.7)', () => {
  const map = makeMap([
    '.......', //
    '...#...',
    '.......',
    '..c....',
    '.......',
  ]);

  it('is clear on open ground and symmetric', () => {
    expect(hasLineOfSight(map, { x: 0, y: 0 }, { x: 6, y: 4 })).toBe(
      hasLineOfSight(map, { x: 6, y: 4 }, { x: 0, y: 0 }),
    );
    expect(hasLineOfSight(map, { x: 0, y: 4 }, { x: 6, y: 4 })).toBe(true);
  });

  it('is blocked by a wall', () => {
    expect(hasLineOfSight(map, { x: 3, y: 0 }, { x: 3, y: 2 })).toBe(false);
    expect(hasLineOfSight(map, { x: 1, y: 1 }, { x: 5, y: 1 })).toBe(false);
  });

  it('is not blocked by cover crates', () => {
    expect(hasLineOfSight(map, { x: 0, y: 3 }, { x: 5, y: 3 })).toBe(true);
  });

  it('passes a diagonal corner unless both side tiles are walls', () => {
    const corner = makeMap([
      '.#.', //
      '...',
      '...',
    ]);
    expect(hasLineOfSight(corner, { x: 0, y: 0 }, { x: 2, y: 2 })).toBe(true);
    const pinched = makeMap([
      '.#.', //
      '#..',
      '...',
    ]);
    expect(hasLineOfSight(pinched, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(false);
  });

  it('never blocks on the end tiles themselves', () => {
    expect(hasLineOfSight(map, { x: 3, y: 1 }, { x: 3, y: 3 })).toBe(true);
  });
});

describe('sight range and fog (GDD §4.7)', () => {
  it('grows with perception', () => {
    expect(sightRange({ attributes: makeAttributes({ perception: 50 }) })).toBe(11);
    expect(sightRange({ attributes: makeAttributes({ perception: 0 }) })).toBe(6);
  });

  it('hides enemies beyond range or behind walls', () => {
    const map = makeMap([
      '...............', //
      '.....#.........',
      '...............',
    ]);
    const p = makeUnit({ id: 'p', pos: { x: 0, y: 1 } });
    const near = makeUnit({ id: 'near', side: 'enemy', pos: { x: 4, y: 0 } });
    const behind = makeUnit({ id: 'behind', side: 'enemy', pos: { x: 8, y: 1 } });
    const far = makeUnit({ id: 'far', side: 'enemy', pos: { x: 14, y: 2 } });
    const state = makeState(map, [p, near, behind, far]);
    expect(visibleEnemyIds(state, 'player')).toEqual(['near']);
    const tiles = visibleTiles(state, 'player');
    expect(tiles[1 * 15 + 8]).toBe(false);
    expect(tiles[0 * 15 + 4]).toBe(true);
  });

  it('downed units see nothing', () => {
    const map = makeMap(['.....']);
    const p = makeUnit({ id: 'p', pos: { x: 0, y: 0 }, downed: true, hp: 0 });
    const e = makeUnit({ id: 'e', side: 'enemy', pos: { x: 3, y: 0 } });
    expect(visibleEnemyIds(makeState(map, [p, e]), 'player')).toEqual([]);
  });

  it('viewFor removes unseen enemies and hides the other side’s intel', () => {
    const map = makeMap(['.....#......']);
    const p = makeUnit({ id: 'p', pos: { x: 0, y: 0 } });
    const seen = makeUnit({ id: 'seen', side: 'enemy', pos: { x: 3, y: 0 } });
    const hidden = makeUnit({ id: 'hidden', side: 'enemy', pos: { x: 8, y: 0 } });
    const state = makeState(map, [p, seen, hidden], {
      intel: { player: {}, enemy: { p: { x: 0, y: 0 } } },
    });
    const view = viewFor(state, 'player');
    expect(view.unitOrder).toEqual(['p', 'seen']);
    expect(view.units.hidden).toBeUndefined();
    expect(view.intel.enemy).toEqual({});
    expect(state.units.hidden).toBeDefined(); // input unchanged
  });
});

describe('intel: last known positions (GDD §4.7)', () => {
  it('remembers seen enemies and forgets them when the spot is seen empty', () => {
    const map = makeMap(['............']);
    const p = makeUnit({ id: 'p', pos: { x: 0, y: 0 } });
    const e = makeUnit({ id: 'e', side: 'enemy', pos: { x: 5, y: 0 } });
    let state = makeState(map, [p, e]);
    state = { ...state, intel: updateIntel(state) };
    expect(state.intel.player.e).toEqual({ x: 5, y: 0 });
    expect(state.intel.enemy.p).toEqual({ x: 0, y: 0 });

    // The player's sight shrinks to 6 tiles and the enemy has moved to x=11 (out of sight):
    // the old spot x=5 is now seen empty, so it is forgotten.
    const blind = { ...p, attributes: makeAttributes({ perception: 0 }) };
    const later = {
      ...state,
      units: { ...state.units, p: blind, e: { ...e, pos: { x: 11, y: 0 } } },
    };
    expect(updateIntel(later).player.e).toBeUndefined();
  });

  it('keeps the last position while that spot is out of sight', () => {
    const map = makeMap(['............']);
    const p = makeUnit({
      id: 'p',
      pos: { x: 0, y: 0 },
      attributes: makeAttributes({ perception: 0 }),
    });
    const e = makeUnit({ id: 'e', side: 'enemy', pos: { x: 11, y: 0 } });
    const state = makeState(map, [p, e], { intel: { player: { e: { x: 9, y: 0 } }, enemy: {} } });
    expect(updateIntel(state).player.e).toEqual({ x: 9, y: 0 });
  });
});
