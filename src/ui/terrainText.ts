import { BALANCE, type Tile } from '../core';

/**
 * GDD §6 "Terrain explained" (Q32): short texts that say what a tile does.
 * Numbers come from balance.ts so the texts stay true when the balance changes.
 */
export function terrainText(kind: Tile['kind']): string | null {
  switch (kind) {
    case 'rough':
      return `Rough ground: ${BALANCE.tileMoveCost.rough} MP per step`;
    case 'cover':
      return "Crate: half cover, can't walk there";
    case 'wall':
      return "Wall: full cover, blocks sight, can't walk there";
    default:
      return null;
  }
}
