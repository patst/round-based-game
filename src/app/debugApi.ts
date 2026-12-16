import type { Coord, GameState } from '../core';
import type { GameView } from '../render/gameView';
import type { ThreatOverlay } from '../render/threatLayer';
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
  /** Screen point `height` world units above a tile centre (e.g. a unit's head at 1.0). */
  pointToScreen(c: Coord, height: number): { x: number; y: number };
  /** How many walls and crates are see-through now (GDD §6, Q28). */
  seeThroughCount(): number;
  /** What the threat preview shows now (GDD §6), or null. A copy. */
  threatPreview(): ThreatOverlay | null;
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
    pointToScreen: (c, height) => view.pointToScreen(c, height),
    seeThroughCount: () => view.seeThroughCount,
    threatPreview: () => structuredClone(controller.threatOverlay),
  };
}
