import { expect, test, type Page } from '@playwright/test';
import { planTurn } from '../src/ai/simpleAi';
import {
  applyCommand,
  applyCommands,
  createDuel,
  reachableTiles,
  viewFor,
  type Coord,
} from '../src/core';
import { collectPageErrors, getState, startGame, tapTile, waitIdle } from './helpers';

/**
 * M1 combat flows on the `duel` scenario (Mira vs a wounded deserter, visible from the start).
 * Rule details are unit-tested in src/core; these tests check the UI flow.
 */

async function openAttackPanel(page: Page, testInfo: Parameters<typeof tapTile>[1]) {
  const state = await getState(page);
  await tapTile(page, testInfo, state.units.e1!.pos);
  await expect(page.getByTestId('attack-panel')).toBeVisible();
}

/** First seed where the deserter's first turn makes Mira bleed (computed with the real rules). */
function seedWhereMiraBleeds(): number {
  for (let seed = 1; seed < 200; seed++) {
    const start = applyCommands(createDuel(seed), [{ type: 'endTurn', side: 'player' }]);
    if (!start.ok) continue;
    const after = applyCommands(start.state, planTurn(start.state, 'enemy'));
    if (after.ok && after.state.units.p1!.bleeding > 0 && after.state.status === 'playing')
      return seed;
  }
  throw new Error('no seed found');
}

test.describe('M1: combat', () => {
  test('tapping an enemy opens the attack preview with labels and a gauge (C9)', async ({
    page,
  }, testInfo) => {
    const errors = collectPageErrors(page);
    await startGame(page, 1, 'duel');
    await openAttackPanel(page, testInfo);

    await expect(page.getByTestId('attack-title')).toContainText('Deserter');
    await expect(page.getByTestId('hit-label')).toHaveText(
      /^Hit: (almost certain|likely|uncertain|unlikely|very unlikely)$/,
    );
    await expect(page.getByTestId('damage-label')).toContainText('may down the target');
    await expect(page.getByTestId('attack-details')).toBeHidden();

    // Snap attacks hit a random body part; aiming enables the body-part buttons.
    await expect(page.getByTestId('part-head')).toBeDisabled();
    await page.getByTestId('attack-aimed').click();
    await expect(page.getByTestId('part-head')).toBeEnabled();
    await page.getByTestId('part-head').click();
    await expect(page.getByTestId('crit-icon')).toBeVisible();

    // Exact numbers only on request.
    await expect(page.getByTestId('attack-numbers')).toHaveText('Details');
    await page.getByTestId('attack-numbers').click();
    await expect(page.getByTestId('attack-details')).toContainText('Hit ');

    await page.getByTestId('attack-cancel').click();
    await expect(page.getByTestId('attack-panel')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('attacking spends AP; tapping the enemy again also attacks', async ({ page }, testInfo) => {
    await startGame(page, 1, 'duel');
    await openAttackPanel(page, testInfo);
    await page.getByTestId('attack-confirm').click();
    await waitIdle(page);
    const after = await getState(page);
    expect(after.units.p1!.ap).toBe(2);
    if (after.status === 'playing') {
      await expect(page.getByTestId('ap-pips')).toHaveAttribute('data-value', '2');
      // The panel stays open for a second shot; tapping the enemy again confirms it.
      await expect(page.getByTestId('attack-panel')).toBeVisible();
      await tapTile(page, testInfo, after.units.e1!.pos);
      await waitIdle(page);
      expect((await getState(page)).units.p1!.ap).toBe(0);
    }
  });

  test('the duel can be won and shows the victory overlay (GDD §4.8)', async ({
    page,
  }, testInfo) => {
    await startGame(page, 1, 'duel');
    for (let round = 0; round < 15; round++) {
      const state = await getState(page);
      if (state.status !== 'playing') break;
      if (state.units.p1!.ap >= 2) {
        // The panel stays open after an attack while another shot is possible.
        if (!(await page.getByTestId('attack-panel').isVisible())) {
          await openAttackPanel(page, testInfo);
        }
        await page.getByTestId('attack-confirm').click();
      } else {
        await page.getByTestId('end-turn').click();
      }
      await waitIdle(page);
    }
    await expect(page.getByTestId('end-overlay')).toBeVisible();
    await expect(page.getByTestId('end-overlay')).toHaveAttribute('data-status', 'won');
    await expect(page.getByTestId('end-title')).toContainText('Victory');
    expect((await getState(page)).units.e1!.downed).toBe(true);

    await page.getByTestId('end-new-game').click();
    await expect(page.getByTestId('end-overlay')).toBeHidden();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 1 · Your turn');
  });

  test('a bleeding soldier can bandage herself (GDD §5.5)', async ({ page }) => {
    await startGame(page, seedWhereMiraBleeds(), 'duel');
    await expect(page.getByTestId('bandage')).toBeDisabled();
    await page.getByTestId('end-turn').click();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 2 · Your turn', {
      timeout: 15_000,
    });
    await waitIdle(page);
    const hurt = await getState(page);
    expect(hurt.units.p1!.bleeding).toBeGreaterThan(0);
    await expect(page.getByTestId('squad-p1')).toHaveAttribute(
      'data-bleeding',
      String(hurt.units.p1!.bleeding),
    );
    await expect(page.getByTestId('unit-bleeding')).toBeVisible();

    await page.getByTestId('bandage').click();
    await waitIdle(page);
    const treated = await getState(page);
    expect(treated.units.p1!.bleeding).toBe(0);
    expect(treated.units.p1!.bandages).toBe(hurt.units.p1!.bandages - 1);
    expect(treated.units.p1!.ap).toBe(hurt.units.p1!.ap - 3); // 2 AP + 1 for herself
    await expect(page.getByTestId('unit-bleeding')).toBeHidden();

    // She auto-ducked when she was shot, so standing up is free this turn (combat.md C8, Q23).
    expect(treated.units.p1!.stance).toBe('ducked');
    await expect(page.getByTestId('stance')).toHaveText('Stand (free)');
    await page.getByTestId('stance').click();
    await waitIdle(page);
    const standing = await getState(page);
    expect(standing.units.p1!.stance).toBe('standing');
    expect(standing.units.p1!.mp).toBe(treated.units.p1!.mp);
    await expect(page.getByTestId('stance')).toHaveText('Duck');
  });
  test('selecting a soldier shows who can hit her; the move preview adds own targets (GDD §6)', async ({
    page,
  }, testInfo) => {
    const errors = collectPageErrors(page);
    await startGame(page, 1, 'duel');
    const preview = () => page.evaluate(() => window.__rbg!.threatPreview());

    // Mira is selected at the start: the deserter (visible, in range) threatens her tile.
    const atStart = await preview();
    expect(atStart?.to).toEqual({ x: 2, y: 4 });
    expect(atStart?.threats.map((t) => [t.enemyId, t.seen])).toEqual([['e1', true]]);
    expect(atStart?.targets).toEqual([]);

    // First tap on a tile previews the move: threat at the destination plus Mira's own target.
    await tapTile(page, testInfo, { x: 3, y: 2 });
    const atDestination = await preview();
    expect(atDestination?.to).toEqual({ x: 3, y: 2 });
    expect(atDestination?.threats.map((t) => t.enemyId)).toEqual(['e1']);
    expect(atDestination?.targets.map((t) => t.enemyId)).toEqual(['e1']);

    // Confirming the move shows the threat where she now stands.
    await tapTile(page, testInfo, { x: 3, y: 2 });
    await waitIdle(page);
    expect((await preview())?.to).toEqual({ x: 3, y: 2 });
    expect(errors).toEqual([]);
  });
  test('a move stops when an enemy comes into view (GDD §4.7, Q27)', async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    await startGame(page, 2);
    const viewport = page.viewportSize()!;
    // The final move must be well inside the map area; approach moves may go closer to the HUD.
    const onScreen = async (c: Coord, margin: number) => {
      const p = await page.evaluate((t) => window.__rbg!.tileToScreen(t), c);
      return (
        p.x >= viewport.width * 0.1 &&
        p.x <= viewport.width * 0.9 &&
        p.y >= viewport.height * (0.25 - margin) &&
        p.y <= viewport.height * (0.6 + margin)
      );
    };
    // On the 22×22 map (Q30) the enemies are too far for the first move, so Mira walks towards
    // them turn by turn until a move the rules core interrupts is on screen.
    let pick: { to: Coord; stop: Coord } | null = null;
    for (let turn = 0; turn < 4 && !pick; turn++) {
      // Selecting Mira from the squad bar centers the camera on her (narrow phone screens).
      await page.getByTestId('squad-p1').click();
      await waitIdle(page);
      const state = await getState(page);
      const mira = state.units.p1!;
      const enemy = state.units.e1!.pos;
      let approach: { to: Coord; dist: number } | null = null;
      for (const node of Object.values(reachableTiles(viewFor(state, 'player'), mira))) {
        const result = applyCommand(state, {
          type: 'move',
          side: 'player',
          unitId: 'p1',
          to: node.pos,
        });
        if (!result.ok || (node.pos.x === mira.pos.x && node.pos.y === mira.pos.y)) continue;
        const interrupted = result.events.some((e) => e.type === 'moveInterrupted');
        if (!(await onScreen(node.pos, interrupted ? 0 : 0.12))) continue;
        if (interrupted) {
          pick = { to: node.pos, stop: result.state.units.p1!.pos };
          break;
        }
        const dist = Math.max(Math.abs(node.pos.x - enemy.x), Math.abs(node.pos.y - enemy.y));
        if (!approach || dist < approach.dist) approach = { to: node.pos, dist };
      }
      if (pick || !approach) break;
      await tapTile(page, testInfo, approach.to);
      await tapTile(page, testInfo, approach.to);
      await waitIdle(page);
      await page.getByTestId('end-turn').click();
      await waitIdle(page);
    }
    expect(pick, 'a tile whose move is interrupted').not.toBeNull();

    await tapTile(page, testInfo, pick!.to);
    await tapTile(page, testInfo, pick!.to);
    await expect(page.getByText('Spotted!')).toBeVisible();
    await waitIdle(page);
    const after = await getState(page);
    expect(after.units.p1!.pos).toEqual(pick!.stop);
    expect(after.units.p1!.pos).not.toEqual(pick!.to);
    expect(after.units.p1!.mp).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
  test('tapping an enemy figure, not only its tile, opens the attack panel (GDD §6, Q28)', async ({
    page,
  }, testInfo) => {
    const errors = collectPageErrors(page);
    await startGame(page, 1, 'duel');
    const state = await getState(page);
    // The deserter's head is drawn over a different floor tile than the one it stands on.
    const head = await page.evaluate(
      (c) => window.__rbg!.pointToScreen(c, 1.0),
      state.units.e1!.pos,
    );
    if (testInfo.project.use.hasTouch) await page.touchscreen.tap(head.x, head.y);
    else await page.mouse.click(head.x, head.y);
    await expect(page.getByTestId('attack-panel')).toBeVisible();
    await expect(page.getByTestId('attack-title')).toContainText('Deserter');
    expect(errors).toEqual([]);
  });

  test('the enemy bar opens the attack panel and never attacks by itself (GDD §6, Q28)', async ({
    page,
  }) => {
    const errors = collectPageErrors(page);
    await startGame(page, 1, 'duel');
    const chip = page.getByTestId('enemy-e1');
    await expect(chip).toContainText('Deserter');
    const box = await chip.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await chip.click();
    await expect(page.getByTestId('attack-panel')).toBeVisible();
    await chip.click(); // a second press keeps the panel open, no attack
    await waitIdle(page);
    expect((await getState(page)).units.p1!.ap).toBe(4);
    await expect(page.getByTestId('attack-panel')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('a wall in front of a soldier becomes see-through (GDD §6, Q28)', async ({
    page,
  }, testInfo) => {
    await startGame(page, 1, 'duel');
    expect(await page.evaluate(() => window.__rbg!.seeThroughCount())).toBe(0);
    // (5,5) is right behind the wall at (5,6) as seen from the default camera.
    await tapTile(page, testInfo, { x: 5, y: 5 });
    await tapTile(page, testInfo, { x: 5, y: 5 });
    await waitIdle(page);
    expect((await getState(page)).units.p1!.pos).toEqual({ x: 5, y: 5 });
    await expect
      .poll(() => page.evaluate(() => window.__rbg!.seeThroughCount()))
      .toBeGreaterThan(0);
  });
});
