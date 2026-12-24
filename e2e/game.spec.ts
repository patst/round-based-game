import { expect, test, type Page } from '@playwright/test';
import { planMove, reachableTiles, tileAt, viewFor, type Coord } from '../src/core';
import {
  collectPageErrors,
  getState,
  pickVisibleReachableTile,
  startGame,
  tapTile,
  tileToScreen,
  waitIdle,
} from './helpers';

test.describe('M0/M1: isometric map with tap-to-move', () => {
  test('loads the game without errors and shows the HUD', async ({ page }) => {
    const errors = collectPageErrors(page);
    await startGame(page);

    await expect(page.getByTestId('game-canvas')).toBeVisible();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 1 · Your turn');
    await expect(page.getByTestId('unit-name')).toHaveText('Mira');
    await expect(page.getByTestId('mp-pips')).toHaveAttribute('data-value', '6');
    await expect(page.getByTestId('ap-pips')).toHaveAttribute('data-value', '4');
    expect(errors).toEqual([]);
  });

  test('touch targets are at least 44 px', async ({ page }) => {
    await startGame(page);
    for (const id of [
      'end-turn',
      'look',
      'help',
      'stance',
      'bandage',
      'rotate-left',
      'rotate-right',
      'overview',
      'new-game',
      'squad-p1',
      'squad-p2',
    ]) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.width, id).toBeGreaterThanOrEqual(44);
      expect(box!.height, id).toBeGreaterThanOrEqual(44);
    }
  });

  test('first tap previews the path, second tap moves (GDD §6)', async ({ page }, testInfo) => {
    await startGame(page);
    const before = await getState(page);
    const { tile, cost } = await pickVisibleReachableTile(page, 'p1');

    await tapTile(page, testInfo, tile);
    await expect(page.getByTestId('preview')).toHaveText(
      new RegExp(`^${cost} MP · tap again to move`),
    );
    expect((await getState(page)).units.p1!.pos).toEqual(before.units.p1!.pos);

    await tapTile(page, testInfo, tile);
    await waitIdle(page);
    const after = await getState(page);
    expect(after.units.p1!.pos).toEqual(tile);
    expect(after.units.p1!.mp).toBe(before.units.p1!.mp - cost);
    await expect(page.getByTestId('mp-pips')).toHaveAttribute(
      'data-value',
      String(after.units.p1!.mp),
    );
    await expect(page.getByTestId('preview')).toBeHidden();
  });

  test('tapping another soldier selects it', async ({ page }, testInfo) => {
    await startGame(page);
    const state = await getState(page);
    await tapTile(page, testInfo, state.units.p2!.pos);
    await expect(page.getByTestId('unit-name')).toHaveText('Bren');
    expect(await page.evaluate(() => window.__rbg!.selectedUnitId())).toBe('p2');
  });

  test('the squad bar selects soldiers (portraits, GDD §6)', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('squad-p2').click();
    await expect(page.getByTestId('unit-name')).toHaveText('Bren');
    await expect(page.getByTestId('unit-weapon')).toHaveText('Crossbow');
    await page.getByTestId('squad-p1').click();
    await expect(page.getByTestId('unit-name')).toHaveText('Mira');
  });

  test('ending the turn runs the enemy turn and starts round 2', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('end-turn').click();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 2 · Your turn', {
      timeout: 15_000,
    });
    await waitIdle(page);
    const after = await getState(page);
    // GDD §4.3.2: up to 2 unused MP carry over (Mira had 6 and did not move).
    expect(after.units.p1!.mp).toBe(8);
    // GDD §4.7: the enemies haven't spotted the squad yet, so they hold their positions.
    const start = await page.evaluate(() => window.__rbg!.getState());
    expect(start.units.e1!.pos).toEqual(after.units.e1!.pos);
  });

  test('rotating the camera keeps tile picking correct', async ({ page }, testInfo) => {
    await startGame(page);
    const p1 = (await getState(page)).units.p1!.pos;
    const before = await tileToScreen(page, { x: p1.x + 1, y: p1.y - 1 });
    await page.getByTestId('rotate-right').click();
    // GDD §6 (Q37): the turn is animated; the debug API reports busy until it settled.
    await waitIdle(page);
    const after = await tileToScreen(page, { x: p1.x + 1, y: p1.y - 1 });
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(5);

    const { tile } = await pickVisibleReachableTile(page, 'p1');
    await tapTile(page, testInfo, tile);
    await tapTile(page, testInfo, tile);
    await waitIdle(page);
    expect((await getState(page)).units.p1!.pos).toEqual(tile);
  });

  test('turning is free right after a move (GDD §6, Q21, Q33)', async ({ page }, testInfo) => {
    await startGame(page);
    const { tile } = await pickVisibleReachableTile(page, 'p1');
    await tapTile(page, testInfo, tile);
    await tapTile(page, testInfo, tile);
    await waitIdle(page);
    const moved = await getState(page);
    await expect(page.getByTestId('look')).toHaveText('Turn (free)');

    await page.getByTestId('look').click();
    await expect(page.getByTestId('preview')).toContainText('Tap a tile to face it');
    await expect(page.getByTestId('preview')).toContainText('side or behind');
    // Look at the tile the soldier came from direction-wise: pick the opposite neighbour.
    const facing = moved.units.p1!.facing;
    const opposite = { x: tile.x, y: tile.y + (facing === 4 ? -1 : 1) };
    await tapTile(page, testInfo, opposite);
    await waitIdle(page);
    const after = await getState(page);
    expect(after.units.p1!.facing).not.toBe(facing);
    expect(after.units.p1!.mp).toBe(moved.units.p1!.mp);
  });

  test('ducking costs 1 MP and toggles the stance button', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('stance').click();
    await waitIdle(page);
    await expect(page.getByTestId('stance')).toHaveText('Stand');
    await expect(page.getByTestId('mp-pips')).toHaveAttribute('data-value', '5');
    expect((await getState(page)).units.p1!.stance).toBe('ducked');
  });

  test('autosave restores the game at the start of the player turn (GDD §6, Q12)', async ({
    page,
  }) => {
    await startGame(page);
    await page.getByTestId('end-turn').click();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 2 · Your turn', {
      timeout: 15_000,
    });
    await waitIdle(page);
    const saved = await getState(page);

    await page.goto('/');
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByTestId('turn-label')).toHaveText('Round 2 · Your turn');
    expect((await getState(page)).units).toEqual(saved.units);
  });

  test('new game button starts round 1 again', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('end-turn').click();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 2 · Your turn', {
      timeout: 15_000,
    });
    await page.getByTestId('new-game').click();
    await expect(page.getByTestId('turn-label')).toHaveText('Round 1 · Your turn');
  });

  test('the "?" legend explains tiles and markers (GDD §6, Q32)', async ({ page }) => {
    const errors = collectPageErrors(page);
    await startGame(page);
    const overlay = page.getByTestId('help-overlay');
    await expect(overlay).toBeHidden();
    await page.getByTestId('help').click();
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText('Rough ground');
    await expect(overlay).toContainText('2 MP per step');
    await expect(overlay).toContainText('Turn');
    const close = page.getByTestId('help-close');
    expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await close.click();
    await expect(overlay).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('rough ground and crates explain themselves (GDD §6, Q32)', async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    await startGame(page, 3);
    const state = await getState(page);
    const view = viewFor(state, 'player');
    const mira = state.units.p1!;

    // A move whose path crosses rough ground names it in the preview.
    let roughTarget: Coord | null = null;
    for (const node of Object.values(reachableTiles(view, mira))) {
      const plan = planMove(view, mira, node.pos);
      if (!plan || !plan.path.slice(1).some((c) => tileAt(view.map, c)?.kind === 'rough')) continue;
      if (await inMapBand(page, node.pos)) {
        roughTarget = node.pos;
        break;
      }
    }
    expect(roughTarget, 'a reachable tile behind rough ground').not.toBeNull();
    await tapTile(page, testInfo, roughTarget!);
    await expect(page.getByTestId('preview')).toContainText('Rough ground: 2 MP per step');

    // A tap on a crate says what it is.
    let crate: Coord | null = null;
    for (let i = 0; i < view.map.tiles.length && !crate; i++) {
      const c = { x: i % view.map.width, y: Math.floor(i / view.map.width) };
      if (view.map.tiles[i]!.kind === 'cover' && (await inMapBand(page, c))) crate = c;
    }
    expect(crate, 'a crate on screen').not.toBeNull();
    await tapTile(page, testInfo, crate!);
    await expect(page.getByTestId('toast')).toContainText('Crate: half cover');
    expect(errors).toEqual([]);
  });
});

/** True if a tile is drawn in the middle of the screen, away from the HUD panels. */
async function inMapBand(page: Page, c: Coord): Promise<boolean> {
  const p = await tileToScreen(page, c);
  const viewport = page.viewportSize()!;
  return (
    p.x > viewport.width * 0.15 &&
    p.x < viewport.width * 0.85 &&
    p.y > viewport.height * 0.25 &&
    p.y < viewport.height * 0.6
  );
}
