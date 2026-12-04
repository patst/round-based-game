---
name: verify-in-browser
description: Look at the running game in a real browser (desktop and phone) to check visual or input changes — rendering, camera, HUD layout, touch controls. Use after changing src/render/, src/ui/, src/app/input.ts or styles, and before claiming a visual change works.
---

# Verify in the browser

1. Build and serve the game:
   ```bash
   npm run build
   npx vite preview --port 4173 --strictPort &
   ```
2. Take screenshots on desktop (1280×800) and a phone (Pixel 7):
   ```bash
   npm run screenshot -- "http://localhost:4173/?seed=42" screenshots
   ```
   Use `?seed=…` for a fixed map. If Playwright can't find Chromium, set `PW_CHROMIUM_PATH`.
3. Open `screenshots/desktop.png` and `screenshots/mobile.png` and check:
   - the map and units render (not a blank or black canvas), the HUD doesn't cover important tiles;
   - text is readable and buttons are at least 44 px on the phone;
   - the script reports no page errors.
4. For interaction checks, write a short Playwright script or an e2e test using the helpers in `e2e/helpers.ts` (`tapTile`, `tileToScreen`, `waitIdle`). Drive the game through real input only; `window.__rbg` is read-only.
5. Stop the preview server when done. Screenshots are git-ignored; don't commit them.
