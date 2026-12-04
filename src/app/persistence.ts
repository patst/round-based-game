import { deserializeState, serializeState, type GameState } from '../core';

/**
 * Autosave (GDD §6, Q12): the game is saved at the start of each player turn,
 * so a closed mobile tab continues at the start of that turn.
 */
export const SAVE_KEY = 'rbg.save.v1';

export function saveGame(state: GameState, storage: Storage = window.localStorage): void {
  try {
    storage.setItem(SAVE_KEY, serializeState(state));
  } catch (error) {
    // Storage full or blocked (private mode): the game keeps running without a save.
    console.warn('Autosave failed', error);
  }
}

export function loadGame(storage: Storage = window.localStorage): GameState | null {
  const text = storage.getItem(SAVE_KEY);
  if (!text) return null;
  try {
    return deserializeState(text);
  } catch (error) {
    console.warn('Ignoring unreadable save', error);
    storage.removeItem(SAVE_KEY);
    return null;
  }
}

export function clearSave(storage: Storage = window.localStorage): void {
  storage.removeItem(SAVE_KEY);
}
