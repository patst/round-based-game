# ADR-0002: Rendering engine / framework

- **Status:** Proposed — waits for the product owner's input (art style, GDD Q10)
- **Date:** 2026-12-03

## Context
Requirements that affect this decision:
- Runs in mobile and desktop browsers. Loads fast on mobile networks and stays smooth on mid-range phones.
- Isometric tactical view: tile picking, path previews, cutting away walls that hide units, and ideally rotating the camera (GDD §6, issue I-5).
- Turn-based, so raw rendering performance matters little. Input, UI and art pipeline matter more.
- The rules core is engine-agnostic TypeScript (ADR-0003). The engine is "only" the view and input layer, so it can be replaced.
- AI agents do much of the work, so text-based, typed and well-documented APIs are a big advantage. Visual editors and binary scene files are a disadvantage.
- The product owner has used three.js before.

## Options considered

| | **three.js** | **Babylon.js** | **Phaser 4** | **PlayCanvas** | **Godot 4 (web export)** |
|---|---|---|---|---|---|
| Type | 3D render library | Full 3D engine | 2D game framework | 3D engine + cloud editor | Full engine, editor |
| Isometric approach | Orthographic camera on a 3D scene | Orthographic camera on a 3D scene | 2D sprites; you write depth sorting yourself | Ortho camera | 2D TileMap (iso) or 3D ortho |
| Camera rotation / wall cutaways | Easy (true 3D) | Easy | Hard: needs 4× sprite sets and re-sorting | Easy | Easy |
| Picking tiles | Raycaster, or project the grid in math | Built-in picking | Built-in input, iso math by hand | Built-in | Built-in |
| UI | Bring your own (HTML overlay) | Babylon GUI or HTML | Built-in text/UI + HTML | HTML | Built-in (Control nodes) |
| Bundle size (approx., gzip) | small (~150 KB+) | large (~1 MB+, tree-shakeable) | medium (~300 KB) | medium | large (WASM, 10–40 MB): slow first load on mobile |
| Agent-friendliness (TS, text, docs) | Very high: huge training corpus | High | High | Medium: editor-centric | Medium: GDScript and scene files OK, but web export and debugging are harder |
| Art pipeline | glTF models (many CC0 low-poly packs, e.g. Kenney) | glTF | Sprite sheets in 4–8 directions per animation | glTF | Both |
| Your experience | ✔ | – | – | – | – |

**Not considered further:** Unity/Unreal WebGL (heavy on mobile web), Excalibur/PixiJS (fine for 2D, but less complete than Phaser for this kind of game).

## Analysis
- The key design question is **3D models with an orthographic camera** versus **2D isometric sprites**.
  - 3D/ortho gives camera rotation, correct depth sorting, see-through walls and smooth animation without much effort. All of these help with issue I-5. One animated model replaces dozens of sprite sheets.
  - 2D sprites give a classic hand-drawn look, but every direction and animation must be drawn, and depth sorting with objects that span several tiles is fiddly.
- Since the rules core is separate, the engine is a thin layer. Because three.js is a library and not a framework, it does not take over the architecture. That suits ADR-0003.
- Babylon.js has more features (GUI, inspector, picking), but its bundle is larger. Its main gain is the GUI, and an HTML overlay works better on touch screens anyway.

## Recommendation (proposed decision)
**three.js** with an orthographic camera, **TypeScript**, **Vite**, and **Vitest** for tests. Game UI as an **HTML/CSS overlay** (optionally a small framework such as Preact or Solid, to be decided in a later ADR).
- Use **Phaser 4** instead if the product owner chooses 2D pixel art in Q10.
- Use **Babylon.js** instead if the team later needs more engine features (physics, an editor or inspector) than three.js plus small libraries provide.

## Consequences
- The project writes its own thin systems for scenes, input and picking (around three.js). This is a known, limited amount of work.
- Art comes from glTF low-poly assets. Prototyping can start with CC0 packs.
- Milestone 0 (tech spike) checks the choice: an iso grid, picking and 60 fps on a mid-range phone.
