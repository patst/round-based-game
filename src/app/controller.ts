import type * as THREE from 'three';
import { planTurn } from '../ai/simpleAi';
import {
  applyCommand,
  coordKey,
  DIRECTIONS,
  facingToward,
  planMove,
  reachableTiles,
  sameCoord,
  unitAt,
  type Command,
  type Coord,
  type GameState,
  type PlannedMove,
  type Unit,
} from '../core';
import type { GameView } from '../render/gameView';
import type { Hud } from '../ui/hud';
import { saveGame } from './persistence';

/**
 * Glue between input, rules core, view and HUD.
 * Turns taps into Commands, applies them through the core, then lets the view animate the events.
 *
 * Tap flow (GDD §6): tap a soldier to select → tap a tile to preview path and cost →
 * tap the same tile again to confirm. Hover (desktop) only adds a preview.
 */
export class GameController {
  state!: GameState;
  selectedId: string | null = null;
  pendingTarget: Coord | null = null;
  private hoverTarget: Coord | null = null;
  lookMode = false;
  busy = false;
  private panAnchor: THREE.Vector3 | null = null;

  constructor(
    private readonly view: GameView,
    private readonly hud: Hud,
    private readonly autosave = true,
  ) {}

  start(state: GameState): void {
    this.state = state;
    this.selectedId = null;
    this.pendingTarget = null;
    this.lookMode = false;
    this.busy = false;
    this.view.setState(state);
    this.selectFirstReadyUnit();
    const focus = this.selected ?? this.firstUnitOf('player');
    if (focus) this.view.centerOn(focus.pos);
    this.refresh();
    if (state.turn.side === 'enemy') void this.runEnemyTurn();
    else if (this.autosave) saveGame(state);
  }

  get selected(): Unit | null {
    return this.selectedId ? (this.state.units[this.selectedId] ?? null) : null;
  }

  get isPlayerTurn(): boolean {
    return this.state.turn.side === 'player' && this.state.status === 'playing';
  }

  // ---- input -------------------------------------------------------------

  handleTap(clientX: number, clientY: number): void {
    if (this.busy || !this.isPlayerTurn) return;
    const tile = this.view.pickTile(clientX, clientY);
    if (!tile) {
      this.cancel();
      return;
    }
    if (this.lookMode) {
      void this.lookToward(tile);
      return;
    }

    const unit = unitAt(this.state, tile);
    if (unit) {
      if (unit.side === 'player') {
        this.select(unit.id);
      } else {
        this.hud.showToast(`${unit.name} · ${unit.hp}/${unit.maxHp} HP`);
      }
      return;
    }

    const selected = this.selected;
    if (!selected) return;
    if (this.pendingTarget && sameCoord(this.pendingTarget, tile)) {
      const target = tile;
      this.pendingTarget = null;
      void this.dispatch({ type: 'move', side: 'player', unitId: selected.id, to: target });
      return;
    }
    if (planMove(this.state, selected, tile)) {
      this.pendingTarget = tile;
    } else {
      this.pendingTarget = null;
      this.hud.showToast(`${selected.name} can't reach that tile.`);
    }
    this.refresh();
  }

  handleHover(clientX: number, clientY: number): void {
    if (this.busy || !this.isPlayerTurn || this.lookMode) return;
    const tile = this.view.pickTile(clientX, clientY);
    const changed =
      (tile === null) !== (this.hoverTarget === null) ||
      (tile && this.hoverTarget && !sameCoord(tile, this.hoverTarget));
    if (!changed) return;
    this.hoverTarget = tile;
    this.refreshHighlights();
  }

  panStart(clientX: number, clientY: number): void {
    this.panAnchor = this.view.groundPoint(clientX, clientY);
  }

  pan(clientX: number, clientY: number): void {
    if (!this.panAnchor) return;
    const now = this.view.groundPoint(clientX, clientY);
    if (now) this.view.panGround(this.panAnchor, now);
  }

  zoom(factor: number): void {
    this.view.zoomBy(factor);
  }

  rotate(delta: 1 | -1): void {
    this.view.rotate(delta);
  }

  cancel(): void {
    this.pendingTarget = null;
    this.lookMode = false;
    this.refresh();
  }

  toggleLook(): void {
    if (this.busy || !this.selected) return;
    this.lookMode = !this.lookMode;
    this.pendingTarget = null;
    this.refresh();
  }

  toggleStance(): void {
    const unit = this.selected;
    if (this.busy || !unit) return;
    void this.dispatch({
      type: 'setStance',
      side: 'player',
      unitId: unit.id,
      stance: unit.stance === 'standing' ? 'ducked' : 'standing',
    });
  }

  async endTurn(): Promise<void> {
    if (this.busy || !this.isPlayerTurn) return;
    this.pendingTarget = null;
    this.lookMode = false;
    const ok = await this.dispatch({ type: 'endTurn', side: 'player' });
    if (ok) await this.runEnemyTurn();
  }

  // ---- internals ---------------------------------------------------------

  private select(unitId: string): void {
    this.selectedId = unitId;
    this.pendingTarget = null;
    this.lookMode = false;
    this.view.setSelected(unitId);
    this.refresh();
  }

  private selectFirstReadyUnit(): void {
    const current = this.selected;
    if (current && current.side === 'player') {
      this.view.setSelected(current.id);
      return;
    }
    const first = this.firstUnitOf('player');
    this.selectedId = first?.id ?? null;
    this.view.setSelected(this.selectedId);
  }

  private firstUnitOf(side: Unit['side']): Unit | undefined {
    return this.state.unitOrder.map((id) => this.state.units[id]!).find((u) => u.side === side);
  }

  private async lookToward(tile: Coord): Promise<void> {
    const unit = this.selected;
    this.lookMode = false;
    if (!unit || sameCoord(unit.pos, tile)) {
      this.refresh();
      return;
    }
    await this.dispatch({
      type: 'face',
      side: 'player',
      unitId: unit.id,
      facing: facingToward(unit.pos, tile, unit.facing),
    });
  }

  /** Applies a command through the rules core and animates the result. */
  async dispatch(command: Command): Promise<boolean> {
    const result = applyCommand(this.state, command);
    if (!result.ok) {
      this.hud.showToast(result.message);
      this.refresh();
      return false;
    }
    this.state = result.state;
    this.busy = true;
    this.refresh();
    await this.view.playEvents(result.events, this.state);
    this.busy = false;
    this.refresh();
    return true;
  }

  private async runEnemyTurn(): Promise<void> {
    this.busy = true;
    this.refresh();
    for (const command of planTurn(this.state, 'enemy')) {
      const result = applyCommand(this.state, command);
      if (!result.ok) {
        // The AI planned against a stale state; end its turn safely.
        console.warn('AI command rejected', command, result.message);
        continue;
      }
      this.state = result.state;
      await this.view.playEvents(result.events, this.state);
    }
    if (this.state.turn.side === 'enemy') {
      const result = applyCommand(this.state, { type: 'endTurn', side: 'enemy' });
      if (result.ok) this.state = result.state;
    }
    this.busy = false;
    this.selectFirstReadyUnit();
    if (this.autosave) saveGame(this.state);
    this.refresh();
  }

  private previewMove(): { target: Coord; plan: PlannedMove } | null {
    const unit = this.selected;
    const target = this.pendingTarget ?? this.hoverTarget;
    if (!unit || !target || !this.isPlayerTurn || this.busy) return null;
    const plan = planMove(this.state, unit, target);
    return plan ? { target, plan } : null;
  }

  private refreshHighlights(): void {
    const unit = this.selected;
    if (!unit || !this.isPlayerTurn || this.busy) {
      this.view.setHighlights({});
      return;
    }
    if (this.lookMode) {
      this.view.setHighlights({
        look: DIRECTIONS.map((d) => ({ x: unit.pos.x + d.x, y: unit.pos.y + d.y })),
      });
      return;
    }
    const reach = reachableTiles(this.state, unit);
    const ownKey = coordKey(unit.pos);
    const reachable = Object.entries(reach)
      .filter(([key]) => key !== ownKey)
      .map(([, node]) => node.pos);
    const preview = this.previewMove();
    this.view.setHighlights({
      reachable,
      path: preview?.plan.path.slice(1) ?? [],
      target: this.pendingTarget,
    });
  }

  refresh(): void {
    this.view.syncUnits(this.state);
    this.view.setSelected(this.selectedId);
    this.refreshHighlights();
    const pending =
      this.pendingTarget && this.selected
        ? planMove(this.state, this.selected, this.pendingTarget)
        : null;
    this.hud.render({
      state: this.state,
      selected: this.selected,
      previewText: pending ? `${pending.cost} MP · tap again to move` : null,
      lookMode: this.lookMode,
      busy: this.busy,
    });
  }
}
