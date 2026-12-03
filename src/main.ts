import './ui/styles.css';
import { createSkirmish } from './core';
import { GameController } from './app/controller';
import { installDebugApi } from './app/debugApi';
import { attachInput } from './app/input';
import { clearSave, loadGame } from './app/persistence';
import { GameView } from './render/gameView';
import { Hud } from './ui/hud';

/**
 * Entry point. URL parameters:
 *   ?seed=123   start a new game with a fixed seed (ignores the save)
 *   ?fresh      ignore and delete the save
 */
function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function initialState() {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  if (seedParam !== null && Number.isFinite(Number(seedParam))) {
    return createSkirmish(Number(seedParam));
  }
  if (params.has('fresh')) clearSave();
  return loadGame() ?? createSkirmish(newSeed());
}

function boot(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud');
  if (!canvas || !hudRoot) throw new Error('Missing #game-canvas or #hud element.');

  const view = new GameView(canvas);
  // The HUD's actions call the controller, which is created right after (closures run later).
  const hud = new Hud(hudRoot, {
    endTurn: () => void controller.endTurn(),
    rotate: (d) => controller.rotate(d),
    toggleLook: () => controller.toggleLook(),
    toggleStance: () => controller.toggleStance(),
    newGame: () => {
      clearSave();
      controller.start(createSkirmish(newSeed()));
    },
    cancel: () => controller.cancel(),
  });
  const controller = new GameController(view, hud);

  attachInput(canvas, {
    onTap: (x, y) => controller.handleTap(x, y),
    onHover: (x, y) => controller.handleHover(x, y),
    onPanStart: (x, y) => controller.panStart(x, y),
    onPan: (x, y) => controller.pan(x, y),
    onZoom: (f) => controller.zoom(f),
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'q' || e.key === 'Q') controller.rotate(-1);
    else if (e.key === 'e' || e.key === 'E') controller.rotate(1);
    else if (e.key === 'Enter') void controller.endTurn();
    else if (e.key === 'Escape') controller.cancel();
  });

  controller.start(initialState());
  installDebugApi(controller, view);
  document.body.dataset.ready = 'true';
}

boot();
