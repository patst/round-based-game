import type { GameState, Unit } from '../core';

/**
 * HTML overlay (GDD §6): big touch targets, MP and AP as two rows of pips.
 * The HUD only displays data and forwards button presses; it holds no game logic.
 * Elements carry data-testid attributes for the e2e tests.
 */

export interface HudActions {
  endTurn(): void;
  rotate(delta: 1 | -1): void;
  toggleLook(): void;
  toggleStance(): void;
  newGame(): void;
  cancel(): void;
}

export interface HudView {
  state: GameState;
  selected: Unit | null;
  /** Text describing the current move preview, e.g. "3 MP – tap again to move". */
  previewText: string | null;
  lookMode: boolean;
  busy: boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  attrs: Record<string, string> = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function button(
  label: string,
  testId: string,
  title: string,
  onClick: () => void,
): HTMLButtonElement {
  const b = el('button', 'hud-button', { 'data-testid': testId, title, type: 'button' });
  b.textContent = label;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
}

export class Hud {
  private readonly turnLabel: HTMLElement;
  private readonly unitPanel: HTMLElement;
  private readonly unitName: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly mpPips: HTMLElement;
  private readonly apPips: HTMLElement;
  private readonly preview: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly lookButton: HTMLButtonElement;
  private readonly stanceButton: HTMLButtonElement;
  private readonly endTurnButton: HTMLButtonElement;
  private toastTimer: number | undefined;

  constructor(root: HTMLElement, actions: HudActions) {
    const top = el('div', 'hud-top');
    this.turnLabel = el('div', 'hud-turn', { 'data-testid': 'turn-label' });
    const camera = el('div', 'hud-camera');
    camera.append(
      button('⟲', 'rotate-left', 'Rotate view left (Q)', () => actions.rotate(-1)),
      button('⟳', 'rotate-right', 'Rotate view right (E)', () => actions.rotate(1)),
      button('New', 'new-game', 'Start a new game', () => actions.newGame()),
    );
    top.append(this.turnLabel, camera);

    this.preview = el('div', 'hud-preview', { 'data-testid': 'preview', role: 'status' });
    this.toast = el('div', 'hud-toast', { 'data-testid': 'toast', role: 'alert' });

    const bottom = el('div', 'hud-bottom');
    this.unitPanel = el('div', 'hud-unit', { 'data-testid': 'unit-panel' });
    this.unitName = el('div', 'hud-unit-name', { 'data-testid': 'unit-name' });
    const hpBar = el('div', 'hud-hp', { 'data-testid': 'hp-bar' });
    this.hpFill = el('div', 'hud-hp-fill');
    this.hpText = el('span', 'hud-hp-text');
    hpBar.append(this.hpFill, this.hpText);
    const mpRow = el('div', 'hud-pips-row');
    mpRow.append(el('span', 'hud-pips-label'));
    mpRow.lastElementChild!.textContent = 'MP';
    this.mpPips = el('div', 'hud-pips mp', { 'data-testid': 'mp-pips' });
    mpRow.append(this.mpPips);
    const apRow = el('div', 'hud-pips-row');
    apRow.append(el('span', 'hud-pips-label'));
    apRow.lastElementChild!.textContent = 'AP';
    this.apPips = el('div', 'hud-pips ap', { 'data-testid': 'ap-pips' });
    apRow.append(this.apPips);
    this.unitPanel.append(this.unitName, hpBar, mpRow, apRow);

    const actionsBar = el('div', 'hud-actions');
    this.lookButton = button('Look', 'look', 'Choose the look direction', () =>
      actions.toggleLook(),
    );
    this.stanceButton = button('Duck', 'stance', 'Change stance (1 MP)', () =>
      actions.toggleStance(),
    );
    this.endTurnButton = button('End turn', 'end-turn', 'End your turn (Enter)', () =>
      actions.endTurn(),
    );
    this.endTurnButton.classList.add('primary');
    actionsBar.append(this.lookButton, this.stanceButton, this.endTurnButton);
    bottom.append(this.unitPanel, actionsBar);

    root.append(top, this.preview, this.toast, bottom);
  }

  render(view: HudView): void {
    const { state, selected } = view;
    const sideText = state.turn.side === 'player' ? 'Your turn' : 'Enemy turn';
    this.turnLabel.textContent = `Round ${state.turn.number} · ${sideText}`;
    this.turnLabel.dataset.side = state.turn.side;
    this.turnLabel.dataset.round = String(state.turn.number);

    this.unitPanel.hidden = !selected;
    if (selected) {
      this.unitName.textContent = selected.name;
      const pct = Math.round((selected.hp / selected.maxHp) * 100);
      this.hpFill.style.width = `${pct}%`;
      this.hpText.textContent = `${selected.hp}/${selected.maxHp}`;
      this.renderPips(this.mpPips, selected.mp, 'mp');
      this.renderPips(this.apPips, selected.ap, 'ap');
      this.stanceButton.textContent = selected.stance === 'standing' ? 'Duck' : 'Stand';
      this.lookButton.textContent = selected.freeFacing ? 'Look (free)' : 'Look';
    }

    const playerTurn = state.turn.side === 'player' && state.status === 'playing';
    const canAct = playerTurn && !view.busy && !!selected;
    this.lookButton.disabled = !canAct;
    this.stanceButton.disabled = !canAct;
    this.endTurnButton.disabled = !playerTurn || view.busy;
    this.lookButton.classList.toggle('active', view.lookMode);

    const previewText = view.lookMode ? 'Tap a tile to look that way' : view.previewText;
    this.preview.textContent = previewText ?? '';
    this.preview.hidden = !previewText;
  }

  showToast(message: string): void {
    this.toast.textContent = message;
    this.toast.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('visible'), 2200);
  }

  private renderPips(container: HTMLElement, value: number, kind: string): void {
    container.dataset.value = String(value);
    container.replaceChildren(...Array.from({ length: value }, () => el('span', `pip ${kind}`)));
    container.setAttribute('aria-label', `${value} ${kind.toUpperCase()}`);
  }
}
