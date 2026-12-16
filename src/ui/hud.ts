import { legendEntries } from './legend';
import {
  BALANCE,
  damageLabel,
  hitLabel,
  type AttackHint,
  type AttackPreview,
  type BodyPart,
  type GameState,
  type Unit,
} from '../core';

/**
 * HTML overlay (GDD §6): big touch targets, MP and AP as two rows of pips.
 * The HUD only displays data and forwards button presses; it holds no game logic.
 * Elements carry data-testid attributes for the e2e tests.
 */

export interface HudActions {
  endTurn(): void;
  rotate(delta: 1 | -1): void;
  /** GDD §6 (Q37): the whole map at once, and back. */
  toggleOverview(): void;
  toggleLook(): void;
  toggleStance(): void;
  newGame(): void;
  cancel(): void;
  selectUnit(unitId: string): void;
  /** Enemy bar (GDD §6, Q28): open the attack panel for this enemy. */
  targetEnemy(unitId: string): void;
  setAimed(aimed: boolean): void;
  setBodyPart(part: BodyPart): void;
  attack(): void;
  bandage(): void;
  reload(): void;
}

export interface AttackPanelView {
  target: Unit;
  preview: AttackPreview;
  /** Why the attack is blocked, if it is (combat.md C9). */
  hint: AttackHint | null;
  aimed: boolean;
  bodyPart: BodyPart;
}

export interface HudView {
  /** The player's view of the game (fog applied). */
  state: GameState;
  selected: Unit | null;
  /** Text describing the current move preview, e.g. "3 MP – tap again to move". */
  previewText: string | null;
  lookMode: boolean;
  busy: boolean;
  attack: AttackPanelView | null;
  /** Who the Bandage button would treat, or null if nobody needs it. */
  bandageTarget: Unit | null;
  bandageCost: number;
}

/** How long the attack panel ignores input after it opens (ghost-click guard). */
const ATTACK_PANEL_ARMING_MS = 400;

const BLOCK_TEXT: Record<AttackHint, string> = {
  attackerDowned: 'is down',
  sameSide: 'is an ally',
  targetDowned: 'is already down',
  notEnoughAp: 'Not enough AP',
  noApLeft: 'No AP left this turn',
  notLoaded: 'Reload first',
  tooFewApToReload: 'Too few AP to reload this turn',
  reloadThenTooFewAp: 'Reload first, then too few AP to attack this turn',
  outOfRange: 'Out of range',
  noLineOfSight: 'No line of sight',
};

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
  private readonly helpOverlay: HTMLElement;
  private readonly squad: HTMLElement;
  private readonly enemies: HTMLElement;
  private enemiesKey = '';
  private readonly unitPanel: HTMLElement;
  private readonly unitName: HTMLElement;
  private readonly unitBleeding: HTMLElement;
  private readonly unitWeapon: HTMLElement;
  private readonly hpBar: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly mpPips: HTMLElement;
  private readonly apPips: HTMLElement;
  private readonly preview: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly fx: HTMLElement;
  private readonly lookButton: HTMLButtonElement;
  private readonly overviewButton: HTMLButtonElement;
  private readonly stanceButton: HTMLButtonElement;
  private readonly bandageButton: HTMLButtonElement;
  private readonly reloadButton: HTMLButtonElement;
  private readonly endTurnButton: HTMLButtonElement;
  private readonly attackPanel: HTMLElement;
  private readonly attackTitle: HTMLElement;
  private readonly snapButton: HTMLButtonElement;
  private readonly aimedButton: HTMLButtonElement;
  private readonly partButtons: Record<BodyPart, HTMLButtonElement>;
  private readonly hitLabelEl: HTMLElement;
  private readonly gaugeFill: HTMLElement;
  private readonly damageLabelEl: HTMLElement;
  private readonly critIcon: HTMLElement;
  private readonly numbersButton: HTMLButtonElement;
  private readonly details: HTMLElement;
  private readonly blockedText: HTMLElement;
  private readonly attackButton: HTMLButtonElement;
  private readonly endOverlay: HTMLElement;
  private readonly endTitle: HTMLElement;
  private showNumbers = false;
  private toastTimer: number | undefined;
  private armingTimer: number | undefined;
  private squadKey = '';

  constructor(
    root: HTMLElement,
    private readonly actions: HudActions,
  ) {
    const top = el('div', 'hud-top');
    const topLeft = el('div', 'hud-top-left');
    this.turnLabel = el('div', 'hud-turn', { 'data-testid': 'turn-label' });
    this.squad = el('div', 'hud-squad', { 'data-testid': 'squad' });
    this.enemies = el('div', 'hud-squad hud-enemies', { 'data-testid': 'enemies' });
    // Squad and enemy bar share one row and wrap only when needed (keeps the map visible).
    const units = el('div', 'hud-units');
    units.append(this.squad, this.enemies);
    topLeft.append(this.turnLabel, units);
    const camera = el('div', 'hud-camera');
    this.overviewButton = button('⤢', 'overview', 'Show the whole map (M)', () =>
      actions.toggleOverview(),
    );
    this.overviewButton.setAttribute('aria-pressed', 'false');
    camera.append(
      button('⟲', 'rotate-left', 'Rotate view left (Q)', () => actions.rotate(-1)),
      button('⟳', 'rotate-right', 'Rotate view right (E)', () => actions.rotate(1)),
      this.overviewButton,
      button('?', 'help', 'What tiles and markers mean', () => this.toggleHelp(true)),
      button('New', 'new-game', 'Start a new game', () => actions.newGame()),
    );
    top.append(topLeft, camera);

    this.preview = el('div', 'hud-preview', { 'data-testid': 'preview', role: 'status' });
    this.toast = el('div', 'hud-toast', { 'data-testid': 'toast', role: 'alert' });
    this.fx = el('div', 'hud-fx', { 'aria-hidden': 'true' });

    // ---- attack panel (combat.md C9) ----
    this.attackPanel = el('div', 'hud-attack', { 'data-testid': 'attack-panel' });
    this.attackTitle = el('div', 'hud-attack-title', { 'data-testid': 'attack-title' });
    const modes = el('div', 'hud-row');
    this.snapButton = button('Snap · 2 AP', 'attack-snap', 'Quick attack, random body part', () =>
      actions.setAimed(false),
    );
    this.aimedButton = button(
      'Aimed · 3 AP',
      'attack-aimed',
      `Aimed attack: +${BALANCE.attack.aimedBonus} %`,
      () => actions.setAimed(true),
    );
    modes.append(this.snapButton, this.aimedButton);
    const parts = el('div', 'hud-row');
    this.partButtons = {
      head: button('Head', 'part-head', 'Aim at the head', () => actions.setBodyPart('head')),
      torso: button('Torso', 'part-torso', 'Aim at the torso', () => actions.setBodyPart('torso')),
      legs: button('Legs', 'part-legs', 'Aim at the legs', () => actions.setBodyPart('legs')),
    };
    parts.append(this.partButtons.head, this.partButtons.torso, this.partButtons.legs);
    const chance = el('div', 'hud-chance');
    this.hitLabelEl = el('span', 'hud-hit-label', { 'data-testid': 'hit-label' });
    const gauge = el('div', 'hud-gauge', { 'data-testid': 'hit-gauge' });
    this.gaugeFill = el('div', 'hud-gauge-fill');
    gauge.append(this.gaugeFill);
    this.critIcon = el('span', 'hud-crit', {
      'data-testid': 'crit-icon',
      title: 'Raised critical chance',
    });
    this.critIcon.textContent = '✸';
    chance.append(this.hitLabelEl, gauge, this.critIcon);
    this.damageLabelEl = el('div', 'hud-damage', { 'data-testid': 'damage-label' });
    this.details = el('div', 'hud-details', { 'data-testid': 'attack-details' });
    this.blockedText = el('div', 'hud-blocked', { 'data-testid': 'attack-blocked' });
    const confirm = el('div', 'hud-row');
    this.numbersButton = button('Details', 'attack-numbers', 'Show exact numbers', () => {
      this.showNumbers = !this.showNumbers;
      this.details.hidden = !this.showNumbers;
      this.numbersButton.classList.toggle('active', this.showNumbers);
    });
    const cancel = button('Cancel', 'attack-cancel', 'Close (Esc)', () => actions.cancel());
    this.attackButton = button('Attack', 'attack-confirm', 'Attack (or tap the enemy again)', () =>
      actions.attack(),
    );
    this.attackButton.classList.add('primary', 'danger');
    confirm.append(this.numbersButton, cancel, this.attackButton);
    this.attackPanel.append(
      this.attackTitle,
      modes,
      parts,
      chance,
      this.damageLabelEl,
      this.details,
      this.blockedText,
      confirm,
    );
    this.details.hidden = true;
    this.attackPanel.hidden = true;
    // Ghost-click guard, second line of defence: drop clicks that still arrive while arming.
    this.attackPanel.addEventListener(
      'click',
      (e) => {
        if (this.attackPanel.classList.contains('arming')) {
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true,
    );

    // ---- bottom bar ----
    const bottom = el('div', 'hud-bottom');
    this.unitPanel = el('div', 'hud-unit', { 'data-testid': 'unit-panel' });
    const nameRow = el('div', 'hud-unit-name-row');
    this.unitName = el('div', 'hud-unit-name', { 'data-testid': 'unit-name' });
    this.unitBleeding = el('span', 'hud-bleeding', { 'data-testid': 'unit-bleeding' });
    nameRow.append(this.unitName, this.unitBleeding);
    this.unitWeapon = el('div', 'hud-unit-weapon', { 'data-testid': 'unit-weapon' });
    this.hpBar = el('div', 'hud-hp', { 'data-testid': 'hp-bar' });
    this.hpFill = el('div', 'hud-hp-fill');
    this.hpText = el('span', 'hud-hp-text');
    this.hpBar.append(this.hpFill, this.hpText);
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
    this.unitPanel.append(nameRow, this.unitWeapon, this.hpBar, mpRow, apRow);

    const actionsBar = el('div', 'hud-actions');
    // GDD §6 (Q33): "Turn" says what it does; the mode text says why facing matters.
    this.lookButton = button('Turn', 'look', 'Face a direction (free right after a move)', () =>
      actions.toggleLook(),
    );
    this.stanceButton = button('Duck', 'stance', 'Change stance (1 MP)', () =>
      actions.toggleStance(),
    );
    this.bandageButton = button('Bandage', 'bandage', 'Stop bleeding (GDD §5.5)', () =>
      actions.bandage(),
    );
    this.reloadButton = button('Reload', 'reload', 'Reload the crossbow (2 AP)', () =>
      actions.reload(),
    );
    this.endTurnButton = button('End turn', 'end-turn', 'End your turn (Enter)', () =>
      actions.endTurn(),
    );
    this.endTurnButton.classList.add('primary');
    actionsBar.append(
      this.lookButton,
      this.stanceButton,
      this.bandageButton,
      this.reloadButton,
      this.endTurnButton,
    );
    bottom.append(this.unitPanel, actionsBar);

    // ---- end overlay (GDD §4.8) ----
    this.endOverlay = el('div', 'hud-end', { 'data-testid': 'end-overlay', role: 'dialog' });
    this.endTitle = el('div', 'hud-end-title', { 'data-testid': 'end-title' });
    const again = button('New game', 'end-new-game', 'Start a new battle', () => actions.newGame());
    again.classList.add('primary');
    const endBox = el('div', 'hud-end-box');
    endBox.append(this.endTitle, again);
    this.endOverlay.append(endBox);
    this.endOverlay.hidden = true;

    this.helpOverlay = this.buildHelp();

    const middle = el('div', 'hud-middle');
    middle.append(this.preview, this.attackPanel);
    root.append(top, middle, this.toast, this.fx, bottom, this.endOverlay, this.helpOverlay);
  }

  /** GDD §6 (Q32): the "?" legend of tiles, highlights and markers. */
  private buildHelp(): HTMLElement {
    const overlay = el('div', 'hud-help', { 'data-testid': 'help-overlay', role: 'dialog' });
    overlay.setAttribute('aria-label', 'Legend');
    const box = el('div', 'hud-help-box');
    const title = el('div', 'hud-help-title');
    title.textContent = 'What you see';
    const list = el('ul', 'hud-help-list');
    for (const entry of legendEntries()) {
      const item = el('li', 'hud-help-item');
      const swatch = el('span', `hud-help-swatch ${entry.shape}`);
      swatch.style.setProperty('--swatch', entry.color);
      const text = el('span', 'hud-help-text');
      const strong = el('strong', '');
      strong.textContent = entry.title;
      text.append(strong, document.createTextNode(` ${entry.text}`));
      item.append(swatch, text);
      list.append(item);
    }
    const close = button('Close', 'help-close', 'Close the legend', () => this.toggleHelp(false));
    close.classList.add('primary');
    box.append(title, list, close);
    box.addEventListener('click', (e) => e.stopPropagation());
    overlay.append(box);
    overlay.addEventListener('click', () => this.toggleHelp(false));
    overlay.hidden = true;
    return overlay;
  }

  /** GDD §6 (Q37): shows whether the overview is on. */
  setOverview(active: boolean): void {
    this.overviewButton.classList.toggle('active', active);
    this.overviewButton.setAttribute('aria-pressed', String(active));
  }

  toggleHelp(open: boolean): void {
    this.helpOverlay.hidden = !open;
  }

  render(view: HudView): void {
    const { state, selected } = view;
    const sideText = state.turn.side === 'player' ? 'Your turn' : 'Enemy turn';
    this.turnLabel.textContent = `Round ${state.turn.number} · ${sideText}`;
    this.turnLabel.dataset.side = state.turn.side;
    this.turnLabel.dataset.round = String(state.turn.number);

    this.renderSquad(state, selected);
    this.renderEnemies(state, selected, view.attack?.target.id ?? null);

    this.unitPanel.hidden = !selected;
    if (selected) {
      this.unitName.textContent = selected.name;
      this.unitBleeding.textContent = selected.bleeding > 0 ? `🩸×${selected.bleeding}` : '';
      this.unitBleeding.dataset.value = String(selected.bleeding);
      this.unitBleeding.hidden = selected.bleeding === 0;
      const weapon = BALANCE.weapons[selected.weapon];
      this.unitWeapon.textContent =
        weapon.reloadAp > 0 && !selected.loaded ? `${weapon.name} (not loaded)` : weapon.name;
      const pct = Math.round((selected.hp / selected.maxHp) * 100);
      this.hpFill.style.width = `${pct}%`;
      this.hpText.textContent = `${selected.hp}/${selected.maxHp}`;
      this.hpBar.classList.toggle('bleeding', selected.bleeding > 0);
      this.renderPips(this.mpPips, selected.mp, 'mp');
      this.renderPips(this.apPips, selected.ap, 'ap');
      this.stanceButton.textContent =
        selected.stance === 'standing' ? 'Duck' : selected.freeStandUp ? 'Stand (free)' : 'Stand';
      this.lookButton.textContent = selected.freeFacing ? 'Turn (free)' : 'Turn';
      this.reloadButton.hidden = weapon.reloadAp === 0;
    } else {
      this.reloadButton.hidden = true;
    }

    const playerTurn = state.turn.side === 'player' && state.status === 'playing';
    const canAct = playerTurn && !view.busy && !!selected && !selected.downed;
    this.lookButton.disabled = !canAct;
    this.stanceButton.disabled = !canAct;
    this.bandageButton.disabled = !canAct || !view.bandageTarget;
    this.bandageButton.textContent =
      view.bandageTarget && selected && view.bandageTarget.id !== selected.id
        ? `Bandage ${view.bandageTarget.name} · ${view.bandageCost} AP`
        : view.bandageTarget
          ? `Bandage · ${view.bandageCost} AP`
          : 'Bandage';
    this.reloadButton.disabled =
      !canAct ||
      !selected ||
      selected.loaded ||
      selected.ap < BALANCE.weapons[selected.weapon].reloadAp;
    this.endTurnButton.disabled = !playerTurn || view.busy;
    this.lookButton.classList.toggle('active', view.lookMode);

    const previewText = view.lookMode
      ? 'Tap a tile to face it · attacks from the side or behind crit more often'
      : view.previewText;
    this.preview.textContent = previewText ?? '';
    this.preview.hidden = !previewText || !!view.attack;

    this.renderAttack(view.attack, canAct);

    this.endOverlay.hidden = state.status === 'playing';
    this.endOverlay.dataset.status = state.status;
    this.endTitle.textContent =
      state.status === 'won'
        ? 'Victory! The sector is yours.'
        : state.status === 'lost'
          ? 'Defeat. Your squad is down.'
          : '';
  }

  showToast(message: string): void {
    this.toast.textContent = message;
    this.toast.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('visible'), 2200);
  }

  /** Floating combat text at a screen position (damage, "Miss", …). */
  floatText(x: number, y: number, text: string, kind: string): void {
    const node = el('div', `hud-float ${kind}`);
    node.textContent = text;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    this.fx.append(node);
    window.setTimeout(() => node.remove(), 1400);
  }

  private renderAttack(attack: AttackPanelView | null, canAct: boolean): void {
    const opening = !!attack && this.attackPanel.hidden;
    this.attackPanel.hidden = !attack;
    if (!attack) return;
    if (opening) {
      // The tap that opened the panel is followed by a browser "click" at the same spot.
      // If the panel now lies under the finger, that click must not press one of its buttons.
      this.attackPanel.classList.add('arming');
      window.clearTimeout(this.armingTimer);
      this.armingTimer = window.setTimeout(
        () => this.attackPanel.classList.remove('arming'),
        ATTACK_PANEL_ARMING_MS,
      );
    }
    const { preview, target } = attack;
    this.attackTitle.textContent = `Attack ${target.name} · ${target.hp}/${target.maxHp} HP`;
    this.snapButton.classList.toggle('active', !attack.aimed);
    this.aimedButton.classList.toggle('active', attack.aimed);
    for (const part of ['head', 'torso', 'legs'] as const) {
      const b = this.partButtons[part];
      b.disabled = !attack.aimed;
      b.classList.toggle('active', attack.aimed && attack.bodyPart === part);
    }
    const label = hitLabel(preview.hitChance);
    this.hitLabelEl.textContent = `Hit: ${label}`;
    this.hitLabelEl.dataset.label = label;
    this.gaugeFill.style.width = `${preview.hitChance}%`;
    this.gaugeFill.dataset.band = label.replace(/\s/g, '-');
    this.critIcon.hidden = !preview.critRaised;
    const dmg = damageLabel(preview, target.hp);
    this.damageLabelEl.textContent = `Damage: ${dmg}${preview.cover !== 'none' ? ` · target in ${preview.cover} cover` : ''}${preview.targetWillDuck ? ' · will duck' : ''}`;
    const terms = preview.hitTerms
      .map((t) => `${t.label} ${t.value >= 0 ? '+' : ''}${t.value}`)
      .join(', ');
    this.details.textContent = `Hit ${preview.hitChance} % (${terms}). Damage ${preview.damage.min}–${preview.damage.max}, up to ${preview.maxDamage}. Critical ${preview.critChance} %.`;
    this.details.hidden = !this.showNumbers;
    const hint = attack.hint;
    const blocked = hint
      ? hint === 'attackerDowned' || hint === 'targetDowned'
        ? `${target.name} ${BLOCK_TEXT[hint]}`
        : BLOCK_TEXT[hint]
      : '';
    this.blockedText.textContent = blocked;
    this.blockedText.hidden = !blocked;
    this.attackButton.disabled = !canAct || !!preview.blocked;
  }

  /** GDD §6 (Q28): one button per enemy in sight, closest to the selected soldier first. */
  private renderEnemies(state: GameState, selected: Unit | null, targetId: string | null): void {
    const from = selected?.pos;
    const dist = (u: Unit) =>
      from ? Math.max(Math.abs(u.pos.x - from.x), Math.abs(u.pos.y - from.y)) : 0;
    const enemies = state.unitOrder
      .map((id) => state.units[id]!)
      .filter((u) => u.side !== 'player' && !u.downed)
      .sort((a, b) => dist(a) - dist(b));
    const key = enemies.map((u) => `${u.id}:${u.hp}:${targetId === u.id}`).join('|');
    if (key === this.enemiesKey) return;
    this.enemiesKey = key;
    this.enemies.hidden = enemies.length === 0;
    this.enemies.replaceChildren(
      ...enemies.map((u) => {
        const b = button('', `enemy-${u.id}`, `Target ${u.name}`, () =>
          this.actions.targetEnemy(u.id),
        );
        b.classList.add('hud-portrait', 'enemy');
        b.classList.toggle('active', targetId === u.id);
        const name = el('span', 'hud-portrait-name');
        name.textContent = u.name;
        const bar = el('span', 'hud-portrait-hp');
        const fill = el('span', 'hud-portrait-hp-fill');
        fill.style.width = `${Math.round((u.hp / u.maxHp) * 100)}%`;
        bar.append(fill);
        b.append(name, bar);
        return b;
      }),
    );
  }

  private renderSquad(state: GameState, selected: Unit | null): void {
    const soldiers = state.unitOrder
      .map((id) => state.units[id]!)
      .filter((u) => u.side === 'player');
    const key = soldiers
      .map((u) => `${u.id}:${u.hp}:${u.bleeding}:${u.downed}:${selected?.id === u.id}`)
      .join('|');
    if (key === this.squadKey) return;
    this.squadKey = key;
    this.squad.replaceChildren(
      ...soldiers.map((u) => {
        const b = button('', `squad-${u.id}`, `Select ${u.name}`, () =>
          this.actions.selectUnit(u.id),
        );
        b.classList.add('hud-portrait');
        b.classList.toggle('active', selected?.id === u.id);
        b.classList.toggle('downed', u.downed);
        b.dataset.bleeding = String(u.bleeding);
        b.dataset.downed = String(u.downed);
        const name = el('span', 'hud-portrait-name');
        name.textContent = u.downed ? `${u.name} (down)` : u.name;
        const bar = el('span', 'hud-portrait-hp');
        const fill = el('span', 'hud-portrait-hp-fill');
        fill.style.width = `${Math.round((u.hp / u.maxHp) * 100)}%`;
        bar.append(fill);
        b.append(name, bar);
        if (u.bleeding > 0) {
          const drop = el('span', 'hud-portrait-bleed', { title: 'Bleeding' });
          drop.textContent = `🩸${u.bleeding}`;
          b.append(drop);
        }
        return b;
      }),
    );
  }

  private renderPips(container: HTMLElement, value: number, kind: string): void {
    container.dataset.value = String(value);
    container.replaceChildren(...Array.from({ length: value }, () => el('span', `pip ${kind}`)));
    container.setAttribute('aria-label', `${value} ${kind.toUpperCase()}`);
  }
}
