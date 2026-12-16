import { BALANCE } from '../balance';
import { chebyshev, inBounds, sameCoord, tileAt } from '../grid';
import type { Coord, GameState, Intel, MapData, SideId, Unit } from '../types';

/**
 * Line of sight, sight range and fog of war. GDD §4.7, docs/milestones/M1-vertical-slice.md.
 */

function blocksSight(map: MapData, c: Coord): boolean {
  return tileAt(map, c)?.kind === 'wall';
}

/**
 * True if nothing blocks the line from the centre of `from` to the centre of `to`.
 * Walks every tile the line crosses (supercover). Walls block; cover and units don't.
 * When the line passes exactly through a tile corner, it is blocked only if both
 * tiles beside the corner block. The end tiles themselves never block.
 */
export function hasLineOfSight(map: MapData, from: Coord, to: Coord): boolean {
  if (!inBounds(map, from) || !inBounds(map, to)) return false;
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const sx = Math.sign(to.x - from.x);
  const sy = Math.sign(to.y - from.y);
  let x = from.x;
  let y = from.y;
  let ix = 0;
  let iy = 0;
  while (ix < dx || iy < dy) {
    // Compare where the line crosses the next vertical vs horizontal grid line (integer maths).
    const decision = (1 + 2 * ix) * dy - (1 + 2 * iy) * dx;
    if (decision === 0) {
      if (blocksSight(map, { x: x + sx, y }) && blocksSight(map, { x, y: y + sy })) return false;
      x += sx;
      y += sy;
      ix++;
      iy++;
    } else if (decision < 0) {
      x += sx;
      ix++;
    } else {
      y += sy;
      iy++;
    }
    if ((x !== to.x || y !== to.y) && blocksSight(map, { x, y })) return false;
  }
  return true;
}

/** GDD §4.7: sight range in tiles (Chebyshev). */
export function sightRange(unit: Pick<Unit, 'attributes'>): number {
  return (
    BALANCE.sight.base + Math.floor(unit.attributes.perception / BALANCE.sight.perceptionDivisor)
  );
}

/** Can this unit see the tile? Downed units see nothing. */
export function unitCanSee(state: GameState, viewer: Unit, c: Coord): boolean {
  if (viewer.downed) return false;
  if (sameCoord(viewer.pos, c)) return true;
  if (chebyshev(viewer.pos, c) > sightRange(viewer)) return false;
  return hasLineOfSight(state.map, viewer.pos, c);
}

function sideUnits(state: GameState, side: SideId): Unit[] {
  return state.unitOrder.map((id) => state.units[id]!).filter((u) => u && u.side === side);
}

/** Can any unit of `side` see the tile? */
export function sideCanSee(state: GameState, side: SideId, c: Coord): boolean {
  return sideUnits(state, side).some((u) => unitCanSee(state, u, c));
}

/** Tiles the side sees right now, row-major like `map.tiles`. */
export function visibleTiles(state: GameState, side: SideId): boolean[] {
  const { width, height } = state.map;
  const viewers = sideUnits(state, side).filter((u) => !u.downed);
  const result: boolean[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = { x, y };
      result.push(viewers.some((u) => unitCanSee(state, u, c)));
    }
  }
  return result;
}

/** Ids of the opponents that `side` sees right now. */
export function visibleEnemyIds(state: GameState, side: SideId): string[] {
  return state.unitOrder.filter((id) => {
    const u = state.units[id];
    return u !== undefined && u.side !== side && sideCanSee(state, side, u.pos);
  });
}

export function otherSide(side: SideId): SideId {
  return side === 'player' ? 'enemy' : 'player';
}

/**
 * Updates the last known enemy positions of both sides (GDD §4.7):
 * - a visible enemy is remembered at its current position,
 * - a remembered position that the side now sees empty is forgotten.
 */
export function updateIntel(state: GameState): Intel {
  const next: Intel = { player: {}, enemy: {} };
  for (const side of ['player', 'enemy'] as const) {
    const known = { ...(state.intel?.[side] ?? {}) };
    for (const id of state.unitOrder) {
      const u = state.units[id]!;
      if (u.side === side) continue;
      if (sideCanSee(state, side, u.pos)) {
        known[id] = { x: u.pos.x, y: u.pos.y };
      } else {
        const last = known[id];
        if (last && sideCanSee(state, side, last)) delete known[id];
      }
    }
    next[side] = known;
  }
  return next;
}

/**
 * The game as `side` may know it (ADR-0003): opponents it can't see are removed,
 * and the other side's intel is hidden. The renderer and a future network client use this.
 */
export function viewFor(state: GameState, side: SideId): GameState {
  const visible = new Set(visibleEnemyIds(state, side));
  const unitOrder = state.unitOrder.filter((id) => {
    const u = state.units[id]!;
    return u.side === side || visible.has(id);
  });
  const units: Record<string, Unit> = {};
  for (const id of unitOrder) units[id] = state.units[id]!;
  const intel: Intel = { player: {}, enemy: {} };
  intel[side] = state.intel[side];
  return { ...state, units, unitOrder, intel };
}

/** Helper for the UI and AI: is a coordinate in a boolean tile array. */
export function isTileVisible(map: MapData, tiles: boolean[], c: Coord): boolean {
  return inBounds(map, c) && tiles[c.y * map.width + c.x] === true;
}
