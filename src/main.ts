import './ui/styles.css';
import { SCENARIOS, isScenarioId, type GameState, type ScenarioId } from './core';
import { GameController } from './app/controller';
import { installDebugApi } from './app/debugApi';
import { attachInput } from './app/input';
import { clearSave, loadGame } from './app/persistence';
import { GameView } from './render/gameView';
import { Hud } from './ui/hud';

/**
 * Entry point. URL parameters:
 *   ?seed=123         start a new game with a fixed seed (ignores the save)
 *   ?scenario=duel    start a scenario (skirmish | duel; ignores the save)
 *   ?fresh            ignore and delete the save
 */
function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

const params = new URLSearchParams(window.location.search);
const scenarioParam = params.get('scenario') ?? '';
const scenario: ScenarioId = isScenarioId(scenarioParam) ? scenarioParam : 'skirmish';

function newBattle(seed: number = newSeed()): GameState {
  return SCENARIOS[scenario](seed);
}

function initialState(): GameState {
  const seedParam = params.get('seed');
  const seed = seedParam !== null && Number.isFinite(Number(seedParam)) ? Number(seedParam) : null;
  if (seed !== null || params.has('scenario')) return newBattle(seed ?? newSeed());
  if (params.has('fresh')) clearSave();
  return loadGame() ?? newBattle();
}

function boot(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud');
  if (!canvas || !hudRoot) throw new Error('Missing #game-canvas or #hud element.');

  const view = new GameView(canvas, (f) => hud.floatText(f.x, f.y, f.text, f.kind));
  // The HUD's actions call the controller, which is created right after (closures run later).
  const hud = new Hud(hudRoot, {
    endTurn: () => void controller.endTurn(),
    rotate: (d) => controller.rotate(d),
    toggleOverview: () => controller.toggleOverview(),
    toggleLook: () => controller.toggleLook(),
    toggleStance: () => controller.toggleStance(),
    newGame: () => {
      clearSave();
      controller.start(newBattle());
    },
    cancel: () => controller.cancel(),
    selectUnit: (id) => controller.selectUnit(id),
    targetEnemy: (id) => controller.targetEnemy(id),
    setAimed: (aimed) => controller.setAimed(aimed),
    setBodyPart: (part) => controller.setBodyPart(part),
    attack: () => void controller.attack(),
    bandage: () => controller.bandage(),
    reload: () => controller.reload(),
  });
  const controller = new GameController(view, hud);
  view.onOverviewChange = (active) => hud.setOverview(active);

  attachInput(canvas, {
    onTap: (x, y) => controller.handleTap(x, y),
    onHover: (x, y) => controller.handleHover(x, y),
    onPanStart: (x, y) => controller.panStart(x, y),
    onPan: (x, y) => controller.pan(x, y),
    onZoom: (f) => controller.zoom(f),
    onTwist: (r) => controller.twist(r),
    onTwistEnd: () => controller.endTwist(),
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'q' || e.key === 'Q') controller.rotate(-1);
    else if (e.key === 'e' || e.key === 'E') controller.rotate(1);
    else if (e.key === 'm' || e.key === 'M') controller.toggleOverview();
    else if (e.key === 'Enter') void controller.endTurn();
    else if (e.key === 'Escape') controller.cancel();
  });

  controller.start(initialState());
  installDebugApi(controller, view);
  document.body.dataset.ready = 'true';
}

boot();
