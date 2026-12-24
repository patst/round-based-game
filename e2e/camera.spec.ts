import { expect, test, type Page } from '@playwright/test';
import type { Coord } from '../src/core';
import { startGame, tileToScreen, waitIdle } from './helpers';

/** GDD §6 (Q37): camera turning and the overview. */

async function corners(page: Page): Promise<{ x: number; y: number }[]> {
  const { width, height } = await page.evaluate(() => window.__rbg!.getState().map);
  const tiles: Coord[] = [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: 0, y: height - 1 },
    { x: width - 1, y: height - 1 },
  ];
  return Promise.all(tiles.map((c) => tileToScreen(page, c)));
}

function near(a: { x: number; y: number }[], b: { x: number; y: number }[]): boolean {
  return a.every((p, i) => Math.hypot(p.x - b[i]!.x, p.y - b[i]!.y) < 1);
}

/** Two fingers circle around the screen centre by `radians` (touch), or a right-drag (mouse). */
async function twist(page: Page, isMobile: boolean, radians: number): Promise<void> {
  const vp = page.viewportSize()!;
  const c = { x: vp.width / 2, y: vp.height / 2 };
  if (!isMobile) {
    await page.mouse.move(c.x, c.y);
    await page.mouse.down({ button: 'right' });
    const px = radians / 0.008;
    for (let i = 1; i <= 10; i++) await page.mouse.move(c.x + (px * i) / 10, c.y);
    await page.mouse.up({ button: 'right' });
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const r = 80;
  const points = (a: number) => [
    { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, id: 1 },
    { x: c.x - Math.cos(a) * r, y: c.y - Math.sin(a) * r, id: 2 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points((radians * i) / 12),
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('camera (GDD §6, Q37)', () => {
  test('the overview shows the whole map and goes back', async ({ page }) => {
    await startGame(page);
    const before = await corners(page);
    await page.getByTestId('overview').click();
    await waitIdle(page);
    await expect(page.getByTestId('overview')).toHaveAttribute('aria-pressed', 'true');
    const vp = page.viewportSize()!;
    for (const p of await corners(page)) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(vp.width);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(vp.height);
    }

    await page.getByTestId('overview').click();
    await waitIdle(page);
    await expect(page.getByTestId('overview')).toHaveAttribute('aria-pressed', 'false');
    expect(near(await corners(page), before)).toBe(true);
  });

  test('turning ends the overview where it is', async ({ page }) => {
    await startGame(page);
    await page.getByTestId('overview').click();
    await waitIdle(page);
    await page.getByTestId('rotate-left').click();
    await waitIdle(page);
    await expect(page.getByTestId('overview')).toHaveAttribute('aria-pressed', 'false');
  });

  test('a twist settles on the next 90° step', async ({ page, isMobile }) => {
    await startGame(page);
    const start = await corners(page);
    // 60°: past the half-way mark, so it settles one step further.
    await twist(page, isMobile, Math.PI / 3);
    await waitIdle(page);
    const turned = await corners(page);
    expect(near(turned, start)).toBe(false);
    // Turning back by one button step lands exactly on the start view again.
    for (const dir of ['rotate-left', 'rotate-right'] as const) {
      await page.getByTestId(dir).click();
      await waitIdle(page);
      if (near(await corners(page), start)) return;
      await page.getByTestId(dir === 'rotate-left' ? 'rotate-right' : 'rotate-left').click();
      await waitIdle(page);
    }
    throw new Error('the twist did not settle on a 90° step next to the start');
  });

  test('a small twist springs back', async ({ page, isMobile }) => {
    await startGame(page);
    const start = await corners(page);
    await twist(page, isMobile, 0.5);
    await waitIdle(page);
    expect(near(await corners(page), start)).toBe(true);
  });
});
