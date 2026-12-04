import { expect, type Page, type TestInfo } from '@playwright/test';
import { coordKey, halfToMp, reachableTiles, type Coord, type GameState } from '../src/core';

/**
 * E2E helpers. Tests drive the game through REAL pointer/touch input on the canvas.
 * window.__rbg (src/app/debugApi.ts) is used read-only: to find tile positions and read state.
 */

export async function startGame(page: Page, seed = 42, scenario = 'skirmish'): Promise<void> {
  const url = `/?scenario=${scenario}&seed=${seed}`;
  await page.goto(url);
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(url);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await waitIdle(page);
}

export async function getState(page: Page): Promise<GameState> {
  return page.evaluate(() => window.__rbg!.getState());
}

export async function waitIdle(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => window.__rbg?.isBusy() ?? true)).toBe(false);
}

export async function tileToScreen(page: Page, c: Coord): Promise<{ x: number; y: number }> {
  return page.evaluate((coord) => window.__rbg!.tileToScreen(coord), c);
}

/** Taps (touch projects) or clicks (desktop) the centre of a tile. */
export async function tapTile(page: Page, testInfo: TestInfo, c: Coord): Promise<void> {
  const p = await tileToScreen(page, c);
  if (testInfo.project.use.hasTouch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

/**
 * Picks a reachable, empty tile for a unit that lies in the middle band of the screen,
 * away from the HUD panels at the top and bottom.
 */
export async function pickVisibleReachableTile(
  page: Page,
  unitId: string,
): Promise<{ tile: Coord; cost: number }> {
  const state = await getState(page);
  const unit = state.units[unitId]!;
  const reach = reachableTiles(state, unit);
  const viewport = page.viewportSize()!;
  const candidates: { tile: Coord; cost: number; score: number }[] = [];
  for (const node of Object.values(reach)) {
    if (coordKey(node.pos) === coordKey(unit.pos)) continue;
    const cost = halfToMp(node.half);
    if (cost < 2) continue;
    const p = await tileToScreen(page, node.pos);
    const inBand =
      p.x > viewport.width * 0.15 &&
      p.x < viewport.width * 0.85 &&
      p.y > viewport.height * 0.25 &&
      p.y < viewport.height * 0.6;
    if (inBand)
      candidates.push({ tile: node.pos, cost, score: cost * 1000 + node.pos.x + node.pos.y });
  }
  candidates.sort((a, b) => a.score - b.score);
  const best = candidates[0];
  if (!best) throw new Error('No visible reachable tile found');
  return { tile: best.tile, cost: best.cost };
}

export function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}
