import type { GameState } from './types';

/**
 * Save/load. GameState is plain data, so saving is JSON (ADR-0003).
 * When the GameState shape changes: bump `version` in types.ts and add a migration here.
 */

/**
 * Version history:
 * - 1 (M0): no combat fields.
 * - 2 (M1): weapons, armor, wounds, downed, intel. Version 1 saves are rejected (no migration:
 *   M0 had no progress worth keeping, docs/milestones/M1-vertical-slice.md).
 */
export const CURRENT_VERSION = 2 as const;

export function serializeState(state: GameState): string {
  return JSON.stringify(state);
}

export class SaveFormatError extends Error {
  override name = 'SaveFormatError';
}

export function deserializeState(text: string): GameState {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveFormatError('Save data is not valid JSON.');
  }
  if (typeof data !== 'object' || data === null)
    throw new SaveFormatError('Save data is not an object.');
  const candidate = data as Partial<GameState>;
  if (candidate.version !== CURRENT_VERSION) {
    throw new SaveFormatError(`Unsupported save version: ${String(candidate.version)}.`);
  }
  if (
    !candidate.map ||
    !Array.isArray(candidate.map.tiles) ||
    candidate.map.tiles.length !== candidate.map.width * candidate.map.height ||
    typeof candidate.units !== 'object' ||
    !Array.isArray(candidate.unitOrder) ||
    !candidate.turn ||
    !candidate.rng ||
    !candidate.intel
  ) {
    throw new SaveFormatError('Save data is incomplete.');
  }
  return candidate as GameState;
}
