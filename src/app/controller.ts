import type * as THREE from 'three';
import { planTurn } from '../ai/simpleAi';
import {
  applyCommand,
  attackBlock,
  attackHint,
  bandageApCost,
  chebyshev,
  coordKey,
  DIRECTIONS,
  facingToward,
  planMove,
  previewAttack,
  reachableTiles,
  sameCoord,
  targetsFrom,
  tileAt,
  threatsAt,
  unitAt,
  viewFor,
  visibleTiles,
  type BodyPart,
  type Command,
  type Coord,
  type GameState,
  type PlannedMove,
  type Unit,
} from '../core';
import type { GameView } from '../render/gameView';
import type { ThreatOverlay } from '../render/threatLayer';
import type { AttackPanelView, Hud } from '../ui/hud';
import { terrainText } from '../ui/terrainText';
import { clearSave, saveGame } from './persistence';

/**
 * Glue between input, rules core, view and HUD.
 * Turns taps into Commands, applies them through the core, then lets the view animate the events.
 * The view and HUD only get the player's view of the game (`viewFor`, GDD §4.7).
 *
 * Tap flow (GDD §6): tap a soldier to select → tap a tile to preview path and cost →
 * tap the same tile again to confirm. Tap a visible enemy to open the attack panel →
 * tap it again (or press Attack) to attack. Hover (desktop) only adds a preview.
 */
export class GameController {
  state!: GameState;
  /** What the player may see: hidden enemies removed. */
  view!: GameState;
  selectedId: string | null = null;
  pendingTarget: Coord | null = null;
  attackTargetId: string | null = null;
  attackAimed = false;
  attackPart: BodyPart = 'torso';
  private hoverTarget: Coord | null = null;
  /** What the threat preview shows now (GDD §6); read by the debug API. */
  threatOverlay: ThreatOverlay | null = null;
  lookMode = false;
  busy = false;
  private panAnchor: THREE.Vector3 | null = null;

  constructor(
    private readonly gameView: GameView,
    private readonly hud: Hud,
    private readonly autosave = true,
  ) {}

  start(state: GameState): void {
    this.setGameState(state);
    this.selectedId = null;
    this.pendingTarget = null;
    this.attackTargetId = null;
    this.lookMode = false;
    this.busy = false;
    this.gameView.setState(this.view);
    this.selectFirstReadyUnit();
    const focus = this.selected ?? this.firstUnitOf('player');
    if (focus) this.gameView.centerOn(focus.pos);
    this.refresh();
    if (state.status !== 'playing') return;
    if (state.turn.side === 'enemy') void this.runEnemyTurn();
    else if (this.autosave) saveGame(state);
  }

  get selected(): Unit | null {
    return this.selectedId ? (this.state.units[this.selectedId] ?? null) : null;
  }

  get isPlayerTurn(): boolean {
    return this.state.turn.side === 'player' && this.state.status === 'playing';
  }

  private get canCommand(): boolean {
    return this.isPlayerTurn && !this.busy;
  }

  // ---- input -------------------------------------------------------------

  handleTap(clientX: number, clientY: number): void {
    if (!this.canCommand) return;
    const tile = this.gameView.pickTile(clientX, clientY);
    if (this.lookMode) {
      if (tile) void this.lookToward(tile);
      else this.cancel();
      return;
    }

    // Only units the player can see are tappable (fog, GDD §4.7). A tap on a unit's figure
    // counts as well as a tap on its tile (GDD §6, Q28).
    const unit = this.unitForTap(this.gameView.pickUnit(clientX, clientY), tile);
    if (unit) {
      if (unit.side === 'player') {
        if (!unit.downed) this.select(unit.id);
        else this.hud.showToast(`${unit.name} is down.`);
      } else {
        this.tapEnemy(unit);
      }
      return;
    }

    if (!tile) {
      this.cancel();
      return;
    }
    const selected = this.selected;
    this.attackTargetId = null;
    if (!selected) return;
    if (this.pendingTarget && sameCoord(this.pendingTarget, tile)) {
      const target = tile;
      this.pendingTarget = null;
      void this.dispatch({ type: 'move', side: 'player', unitId: selected.id, to: target });
      return;
    }
    if (planMove(this.view, selected, tile)) {
      this.pendingTarget = tile;
    } else {
      this.pendingTarget = null;
      // GDD §6 (Q32): say what the tile is, so blocked or slow tiles explain themselves.
      const kind = tileAt(this.view.map, tile)?.kind;
      const info = kind ? terrainText(kind) : null;
      const blocked = kind === 'cover' || kind === 'wall';
      const reach = `${selected.name} can't reach that tile.`;
      this.hud.showToast(blocked && info ? info : info ? `${reach} ${info}` : reach);
    }
    this.refresh();
  }

  handleHover(clientX: number, clientY: number): void {
    if (!this.canCommand || this.lookMode || this.attackTargetId) return;
    const tile = this.gameView.pickTile(clientX, clientY);
    const changed =
      (tile === null) !== (this.hoverTarget === null) ||
      (tile && this.hoverTarget && !sameCoord(tile, this.hoverTarget));
    if (!changed) return;
    this.hoverTarget = tile;
    this.refreshHighlights();
  }

  panStart(clientX: number, clientY: number): void {
    this.panAnchor = this.gameView.groundPoint(clientX, clientY);
  }

  pan(clientX: number, clientY: number): void {
    if (!this.panAnchor) return;
    const now = this.gameView.groundPoint(clientX, clientY);
    if (now) this.gameView.panGround(this.panAnchor, now);
  }

  zoom(factor: number): void {
    this.gameView.zoomBy(factor);
  }

  rotate(delta: 1 | -1): void {
    this.gameView.rotate(delta);
  }

  /** GDD §6 (Q37): two-finger twist or right-drag; settles on a 90° step at the end. */
  twist(radians: number): void {
    this.gameView.twist(radians);
  }

  endTwist(): void {
    this.gameView.endTwist();
  }

  /** GDD §6 (Q37): the whole map at once, and back. */
  toggleOverview(): void {
    this.gameView.toggleOverview();
  }

  cancel(): void {
    this.pendingTarget = null;
    this.attackTargetId = null;
    this.lookMode = false;
    this.refresh();
  }

  /**
   * GDD §6 (Q28) [Proposed]: which unit a tap means. An enemy figure always wins (attacking
   * enemies behind obstacles); then the unit on the tapped tile; a soldier's figure only
   * when the tile is not a move target of the selected soldier (so moving behind her works).
   */
  private unitForTap(pickedId: string | null, tile: Coord | null): Unit | undefined {
    const picked = pickedId ? this.view.units[pickedId] : undefined;
    if (picked && picked.side !== 'player') return picked;
    const onTile = tile ? unitAt(this.view, tile) : undefined;
    if (onTile || !picked) return onTile;
    const selected = this.selected;
    const isMoveTarget = !!selected && !!tile && !!planMove(this.view, selected, tile);
    return isMoveTarget ? undefined : picked;
  }

  /** Enemy bar (GDD §6, Q28): open the attack panel for a visible enemy; never attacks. */
  targetEnemy(unitId: string): void {
    const enemy = this.view.units[unitId];
    if (!enemy || enemy.side === 'player' || !this.canCommand) return;
    if (this.attackTargetId === unitId) {
      this.gameView.focusUpper(enemy.pos);
      return;
    }
    this.tapEnemy(enemy);
  }

  selectUnit(unitId: string): void {
    const unit = this.state.units[unitId];
    if (!unit || unit.side !== 'player' || this.busy) return;
    if (unit.downed) {
      this.hud.showToast(`${unit.name} is down.`);
      return;
    }
    this.select(unitId);
    this.gameView.centerOn(unit.pos);
  }

  toggleLook(): void {
    if (this.busy || !this.selected) return;
    this.lookMode = !this.lookMode;
    this.pendingTarget = null;
    this.attackTargetId = null;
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

  setAimed(aimed: boolean): void {
    this.attackAimed = aimed;
    this.refresh();
  }

  setBodyPart(part: BodyPart): void {
    this.attackPart = part;
    this.attackAimed = true;
    this.refresh();
  }

  async attack(): Promise<void> {
    const unit = this.selected;
    const targetId = this.attackTargetId;
    if (!this.canCommand || !unit || !targetId) return;
    const ok = await this.dispatch({
      type: 'attack',
      side: 'player',
      unitId: unit.id,
      targetId,
      aimed: this.attackAimed,
      ...(this.attackAimed ? { bodyPart: this.attackPart } : {}),
    });
    if (ok) this.keepAttackPanelIfUseful();
  }

  bandage(): void {
    const unit = this.selected;
    const target = this.bandageTarget();
    if (!this.canCommand || !unit || !target) return;
    void this.dispatch({ type: 'bandage', side: 'player', unitId: unit.id, targetId: target.id });
  }

  reload(): void {
    const unit = this.selected;
    if (!this.canCommand || !unit) return;
    void this.dispatch({ type: 'reload', side: 'player', unitId: unit.id });
  }

  async endTurn(): Promise<void> {
    if (!this.canCommand) return;
    this.pendingTarget = null;
    this.attackTargetId = null;
    this.lookMode = false;
    const ok = await this.dispatch({ type: 'endTurn', side: 'player' });
    if (ok && this.state.status === 'playing') await this.runEnemyTurn();
  }

  // ---- internals ---------------------------------------------------------

  private setGameState(state: GameState): void {
    this.state = state;
    this.view = viewFor(state, 'player');
  }

  private tapEnemy(enemy: Unit): void {
    const selected = this.selected;
    if (!selected) {
      this.hud.showToast(`${enemy.name} · ${enemy.hp}/${enemy.maxHp} HP`);
      return;
    }
    this.pendingTarget = null;
    this.lookMode = false;
    if (this.attackTargetId === enemy.id) {
      void this.attack();
      return;
    }
    this.attackTargetId = enemy.id;
    this.attackAimed = false;
    this.attackPart = 'torso';
    // Keep the target visible above the attack panel.
    this.gameView.focusUpper(enemy.pos);
    this.refresh();
  }

  /** After an attack, keep the panel open if the soldier can attack the same target again. */
  private keepAttackPanelIfUseful(): void {
    const unit = this.selected;
    const target = this.attackTargetId ? this.state.units[this.attackTargetId] : undefined;
    if (!unit || !target || this.state.status !== 'playing') {
      this.attackTargetId = null;
    } else if (attackBlock(this.state, unit, target, { aimed: false })) {
      this.attackTargetId = null;
    } else if (this.attackAimed && unit.ap < 3) {
      this.attackAimed = false;
    }
    this.refresh();
  }

  private select(unitId: string): void {
    this.selectedId = unitId;
    this.pendingTarget = null;
    this.attackTargetId = null;
    this.lookMode = false;
    this.gameView.setSelected(unitId);
    this.refresh();
  }

  private selectFirstReadyUnit(): void {
    const current = this.selected;
    if (current && current.side === 'player' && !current.downed) {
      this.gameView.setSelected(current.id);
      return;
    }
    const first = this.firstUnitOf('player');
    this.selectedId = first?.id ?? null;
    this.gameView.setSelected(this.selectedId);
  }

  private firstUnitOf(side: Unit['side']): Unit | undefined {
    return this.state.unitOrder
      .map((id) => this.state.units[id]!)
      .find((u) => u.side === side && !u.downed);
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
    this.setGameState(result.state);
    this.busy = true;
    this.refresh();
    await this.gameView.playEvents(result.events, this.view);
    this.busy = false;
    this.afterCommand();
    this.refresh();
    return true;
  }

  private afterCommand(): void {
    if (this.state.status !== 'playing') {
      this.attackTargetId = null;
      if (this.autosave) clearSave();
      return;
    }
    if (this.selected?.downed) {
      this.selectedId = null;
      this.selectFirstReadyUnit();
    }
  }

  private async runEnemyTurn(): Promise<void> {
    this.busy = true;
    this.refresh();
    for (const command of planTurn(this.state, 'enemy')) {
      const result = applyCommand(this.state, command);
      if (!result.ok) {
        // The AI planned against a stale state; skip the command.
        console.warn('AI command rejected', command, result.message);
        continue;
      }
      this.setGameState(result.state);
      await this.gameView.playEvents(result.events, this.view);
      this.refresh();
      if (this.state.status !== 'playing') break;
    }
    if (this.state.status === 'playing' && this.state.turn.side === 'enemy') {
      const result = applyCommand(this.state, { type: 'endTurn', side: 'enemy' });
      if (result.ok) {
        this.setGameState(result.state);
        await this.gameView.playEvents(result.events, this.view);
      }
    }
    this.busy = false;
    this.afterCommand();
    this.selectFirstReadyUnit();
    if (this.autosave && this.state.status === 'playing') saveGame(this.state);
    this.refresh();
  }

  /** GDD §5.5: an adjacent bleeding ally first (cheaper), otherwise the soldier itself. */
  private bandageTarget(): Unit | null {
    const unit = this.selected;
    if (!unit || unit.downed || unit.bandages <= 0) return null;
    const allies = this.state.unitOrder
      .map((id) => this.state.units[id]!)
      .filter(
        (u) =>
          u.side === 'player' &&
          !u.downed &&
          u.bleeding > 0 &&
          u.id !== unit.id &&
          chebyshev(u.pos, unit.pos) <= 1,
      )
      .sort((a, b) => b.bleeding - a.bleeding);
    if (allies[0]) return allies[0];
    return unit.bleeding > 0 ? unit : null;
  }

  /** GDD §6 (Q32): the move preview names rough ground when the path crosses it. */
  private movePreviewText(plan: PlannedMove): string {
    const text = `${plan.cost} MP · tap again to move`;
    const rough = plan.path.slice(1).some((c) => tileAt(this.view.map, c)?.kind === 'rough');
    return rough ? `${text} · ${terrainText('rough')}` : text;
  }

  private previewMove(): { target: Coord; plan: PlannedMove } | null {
    const unit = this.selected;
    const target = this.pendingTarget ?? this.hoverTarget;
    if (!unit || !target || !this.canCommand) return null;
    const plan = planMove(this.view, unit, target);
    return plan ? { target, plan } : null;
  }

  private attackPanel(): AttackPanelView | null {
    const unit = this.selected;
    const target = this.attackTargetId ? this.view.units[this.attackTargetId] : undefined;
    if (!unit || !target || target.downed || !this.isPlayerTurn) return null;
    const options = { aimed: this.attackAimed, bodyPart: this.attackPart };
    const preview = previewAttack(this.state, unit, target, options);
    return {
      target,
      preview,
      hint: attackHint(unit, preview),
      aimed: this.attackAimed,
      bodyPart: this.attackPart,
    };
  }

  /** Enemies in range and in sight of the selected soldier (AP and reloading aside). */
  private attackableEnemies(unit: Unit): Coord[] {
    const ready: Unit = { ...unit, ap: Math.max(unit.ap, 4), loaded: true };
    return this.view.unitOrder
      .map((id) => this.view.units[id]!)
      .filter(
        (u) =>
          u.side !== 'player' &&
          !u.downed &&
          attackBlock(this.state, ready, u, { aimed: false }) === null,
      )
      .map((u) => u.pos);
  }

  private refreshHighlights(): void {
    const unit = this.selected;
    if (!unit || !this.canCommand) {
      this.gameView.setHighlights({});
      this.setThreats(null);
      return;
    }
    if (this.lookMode) {
      this.gameView.setHighlights({
        look: DIRECTIONS.map((d) => ({ x: unit.pos.x + d.x, y: unit.pos.y + d.y })),
      });
      this.setThreats(this.threatOverlayFor(unit, unit.pos, unit.mp, false));
      return;
    }
    const attackTarget = this.attackTargetId ? this.view.units[this.attackTargetId] : undefined;
    const attackable = this.attackableEnemies(unit);
    if (attackTarget) {
      this.gameView.setHighlights({ attackable, target: attackTarget.pos });
      this.setThreats(this.threatOverlayFor(unit, unit.pos, unit.mp, false));
      return;
    }
    const reach = reachableTiles(this.view, unit);
    const ownKey = coordKey(unit.pos);
    const reachable = Object.entries(reach)
      .filter(([key]) => key !== ownKey)
      .map(([, node]) => node.pos);
    const preview = this.previewMove();
    this.gameView.setHighlights({
      reachable,
      path: preview?.plan.path.slice(1) ?? [],
      target: this.pendingTarget,
      attackable,
    });
    // GDD §6 (Q25, Q26): threat where the soldier stands, or at the previewed destination.
    this.setThreats(
      preview
        ? this.threatOverlayFor(
            unit,
            preview.target,
            unit.mp - preview.plan.cost,
            true,
            facingAfter(preview.plan.path, unit.facing),
          )
        : this.threatOverlayFor(unit, unit.pos, unit.mp, false),
    );
  }

  private threatOverlayFor(
    unit: Unit,
    at: Coord,
    mpLeft: number,
    withTargets: boolean,
    facing: Unit['facing'] = unit.facing,
  ): ThreatOverlay {
    return {
      to: at,
      threats: threatsAt(this.view, unit.id, at, mpLeft, facing),
      targets: withTargets ? targetsFrom(this.view, unit.id, at, mpLeft) : [],
    };
  }

  private setThreats(overlay: ThreatOverlay | null): void {
    this.threatOverlay = overlay;
    this.gameView.setThreats(overlay);
  }

  refresh(): void {
    this.gameView.syncUnits(this.view);
    this.gameView.setFog(visibleTiles(this.state, 'player'));
    this.gameView.setSelected(this.selectedId);
    this.refreshHighlights();
    const pending =
      this.pendingTarget && this.selected
        ? planMove(this.view, this.selected, this.pendingTarget)
        : null;
    const bandageTarget = this.bandageTarget();
    const selected = this.selected;
    this.hud.render({
      state: this.view,
      selected,
      previewText: pending ? this.movePreviewText(pending) : null,
      lookMode: this.lookMode,
      busy: this.busy,
      attack: this.attackPanel(),
      bandageTarget,
      bandageCost: bandageTarget && selected ? bandageApCost(selected, bandageTarget) : 0,
    });
  }
}

/** The facing after walking `path`: the way of the last step, as the move command sets it. */
function facingAfter(path: readonly Coord[], fallback: Unit['facing']): Unit['facing'] {
  const last = path[path.length - 1];
  const before = path[path.length - 2];
  return last && before ? facingToward(before, last, fallback) : fallback;
}
