import type { Coord, Facing, GameState, MapData, Tile, Unit } from './types';

/** Clockwise from north (−y). Index = Facing. */
export const DIRECTIONS: readonly Coord[] = [
  { x: 0, y: -1 }, // 0 N
  { x: 1, y: -1 }, // 1 NE
  { x: 1, y: 0 }, // 2 E
  { x: 1, y: 1 }, // 3 SE
  { x: 0, y: 1 }, // 4 S
  { x: -1, y: 1 }, // 5 SW
  { x: -1, y: 0 }, // 6 W
  { x: -1, y: -1 }, // 7 NW
];

export function coordKey(c: Coord): string {
  return `${c.x},${c.y}`;
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y;
}

export function inBounds(map: MapData, c: Coord): boolean {
  return c.x >= 0 && c.y >= 0 && c.x < map.width && c.y < map.height;
}

export function tileAt(map: MapData, c: Coord): Tile | undefined {
  if (!inBounds(map, c)) return undefined;
  return map.tiles[c.y * map.width + c.x];
}

export function isDiagonal(d: Coord): boolean {
  return d.x !== 0 && d.y !== 0;
}

/** Chebyshev distance (8-directional grid). */
export function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** The facing that points from `from` towards `to` (nearest of 8 directions). */
export function facingToward(from: Coord, to: Coord, fallback: Facing = 4): Facing {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return fallback;
  // Angle measured clockwise from north (−y).
  const angle = Math.atan2(dx, -dy);
  const index = Math.round(angle / (Math.PI / 4));
  return (((index % 8) + 8) % 8) as Facing;
}

export function unitAt(state: GameState, c: Coord): Unit | undefined {
  for (const id of state.unitOrder) {
    const u = state.units[id];
    if (u && u.pos.x === c.x && u.pos.y === c.y) return u;
  }
  return undefined;
}
