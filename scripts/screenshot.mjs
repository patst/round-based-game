#!/usr/bin/env node
/**
 * Takes desktop and phone screenshots of a running game, for checking visual changes.
 *
 *   npm run preview &                     # or: npm run dev
 *   node scripts/screenshot.mjs [url] [outDir]
 *
 * Defaults: url http://localhost:4173/?seed=42, outDir ./screenshots
 * Set PW_CHROMIUM_PATH to use a preinstalled Chromium.
 */
import { mkdir } from 'node:fs/promises';
import { chromium, devices } from '@playwright/test';

const url = process.argv[2] ?? 'http://localhost:4173/?seed=42';
const outDir = process.argv[3] ?? 'screenshots';
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
const profiles = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  mobile: { ...devices['Pixel 7'], deviceScaleFactor: 1 },
};
for (const [name, options] of Object.entries(profiles)) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector('body[data-ready=true]', { timeout: 15000 });
  await page.waitForTimeout(300);
  const file = `${outDir}/${name}.png`;
  await page.screenshot({ path: file });
  console.log(`${file}${errors.length ? `  (page errors: ${errors.join(' | ')})` : ''}`);
  await context.close();
}
await browser.close();
