import type { Coord, GameState } from '../core';
import type { GameView } from '../render/gameView';
import type { GameController } from './controller';

/**
 * A small read-only window API for automated tests (Playwright e2e) and debugging in the console.
 * It must never change game state: tests drive the game through real pointer input.
 */
export interface DebugApi {
  version: string;
  getState(): GameState;
  selectedUnitId(): string | null;
  isBusy(): boolean;
  /** Tile centre in client (CSS pixel) coordinates. */
  tileToScreen(c: Coord): { x: number; y: number };
}

declare global {
  interface Window {
    __rbg?: DebugApi;
  }
}

export function installDebugApi(controller: GameController, view: GameView): void {
  window.__rbg = {
    version: __APP_VERSION__,
    getState: () => structuredClone(controller.state),
    selectedUnitId: () => controller.selectedId,
    isBusy: () => controller.busy || view.isAnimating,
    tileToScreen: (c) => view.tileToScreen(c),
  };
}
