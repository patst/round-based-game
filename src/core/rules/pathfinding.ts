import { BALANCE } from '../balance';
import { DIRECTIONS, coordKey, inBounds, isDiagonal, tileAt, unitAt } from '../grid';
import type { Coord, GameState, Unit } from '../types';

/**
 * Movement pathfinding. GDD §4.4:
 * - orthogonal step = tile cost, diagonal step = 1.5 × tile cost,
 * - the total is rounded up once per path,
 * - moving while ducked doubles the cost,
 * - no corner cutting: a diagonal step needs both orthogonal neighbours to be walkable,
 * - units block tiles (no moving through any unit).
 *
 * Internally costs are kept in HALF movement points (integers) so 1.5 stays exact.
 */

export interface ReachNode {
  /** Cost in half movement points. */
  half: number;
  /** coordKey of the previous tile, null for the start tile. */
  prev: string | null;
  pos: Coord;
}

export type ReachMap = Record<string, ReachNode>;

/** Cost of entering a tile in half-MP for one orthogonal step, or null if not walkable. */
function enterCostHalf(state: GameState, c: Coord): number | null {
  const tile = tileAt(state.map, c);
  if (!tile) return null;
  const cost = BALANCE.tileMoveCost[tile.kind];
  if (cost === null) return null;
  return cost * 2;
}

function isWalkableTerrain(state: GameState, c: Coord): boolean {
  return enterCostHalf(state, c) !== null;
}

/** Converts a half-MP total into whole MP (rounded up once per path). */
export function halfToMp(half: number): number {
  return Math.ceil(half / 2);
}

/**
 * All tiles the unit can reach with `budgetMp` movement points (Dijkstra).
 * Includes the start tile with cost 0.
 */
export function reachableTiles(state: GameState, unit: Unit, budgetMp: number = unit.mp): ReachMap {
  const maxHalf = budgetMp * 2;
  const stanceFactor = unit.stance === 'ducked' ? BALANCE.costs.duckedMoveFactor : 1;
  const startKey = coordKey(unit.pos);
  const result: ReachMap = { [startKey]: { half: 0, prev: null, pos: unit.pos } };
  // Small maps (≤ 40×40): a simple array-based priority queue is fast enough.
  const open: ReachNode[] = [result[startKey]!];
  const closed = new Set<string>();

  while (open.length > 0) {
    let bestIndex = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i]!.half < open[bestIndex]!.half) bestIndex = i;
    }
    const current = open.splice(bestIndex, 1)[0]!;
    const currentKey = coordKey(current.pos);
    if (closed.has(currentKey)) continue;
    closed.add(currentKey);

    for (const d of DIRECTIONS) {
      const next = { x: current.pos.x + d.x, y: current.pos.y + d.y };
      if (!inBounds(state.map, next)) continue;
      const base = enterCostHalf(state, next);
      if (base === null) continue;
      if (unitAt(state, next)) continue;
      if (isDiagonal(d)) {
        const sideA = { x: current.pos.x + d.x, y: current.pos.y };
        const sideB = { x: current.pos.x, y: current.pos.y + d.y };
        if (!isWalkableTerrain(state, sideA) || !isWalkableTerrain(state, sideB)) continue;
      }
      const stepHalf = (isDiagonal(d) ? base * BALANCE.costs.diagonalFactor : base) * stanceFactor;
      const total = current.half + stepHalf;
      if (total > maxHalf) continue;
      const key = coordKey(next);
      const known = result[key];
      if (!known || total < known.half) {
        const node: ReachNode = { half: total, prev: currentKey, pos: next };
        result[key] = node;
        open.push(node);
      }
    }
  }
  return result;
}

/** Path from the unit's position to `target` (both included), or null if unreachable. */
export function pathTo(reach: ReachMap, target: Coord): Coord[] | null {
  let node = reach[coordKey(target)];
  if (!node) return null;
  const path: Coord[] = [];
  while (node) {
    path.push(node.pos);
    node = node.prev === null ? undefined : reach[node.prev];
  }
  return path.reverse();
}

export interface PlannedMove {
  path: Coord[];
  /** Whole MP the move costs. */
  cost: number;
}

/** Plans a move for a unit to `target` within its current MP. */
export function planMove(state: GameState, unit: Unit, target: Coord): PlannedMove | null {
  const reach = reachableTiles(state, unit);
  const path = pathTo(reach, target);
  const node = reach[coordKey(target)];
  if (!path || !node || path.length < 2) return null;
  return { path, cost: halfToMp(node.half) };
}
