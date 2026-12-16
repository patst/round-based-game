import { deserializeState, serializeState, type GameState } from '../core';

/**
 * Autosave (GDD §6, Q12): the game is saved at the start of each player turn,
 * so a closed mobile tab continues at the start of that turn.
 */
export const SAVE_KEY = 'rbg.save.v1';

/**
 * PR previews (ADR-0006) share one origin with the main game on GitHub Pages,
 * so each preview gets its own key. Otherwise a preview with a newer save
 * format would discard the main game's save.
 */
export function saveKeyFor(pathname: string): string {
  const match = /\/pr-preview\/pr-(\d+)\//.exec(pathname);
  return match ? `${SAVE_KEY}.pr-${match[1]}` : SAVE_KEY;
}

function currentKey(): string {
  return saveKeyFor(window.location.pathname);
}

export function saveGame(state: GameState, storage: Storage = window.localStorage): void {
  try {
    storage.setItem(currentKey(), serializeState(state));
  } catch (error) {
    // Storage full or blocked (private mode): the game keeps running without a save.
    console.warn('Autosave failed', error);
  }
}

export function loadGame(storage: Storage = window.localStorage): GameState | null {
  const key = currentKey();
  const text = storage.getItem(key);
  if (!text) return null;
  try {
    return deserializeState(text);
  } catch (error) {
    console.warn('Ignoring unreadable save', error);
    storage.removeItem(key);
    return null;
  }
}

export function clearSave(storage: Storage = window.localStorage): void {
  storage.removeItem(currentKey());
}
