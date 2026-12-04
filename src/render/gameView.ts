import * as THREE from 'three';
import {
  DIRECTIONS,
  coordKey,
  type Coord,
  type GameEvent,
  type GameState,
  type Unit,
} from '../core';
import { IsoCamera } from './isoCamera';
import { PALETTE } from './palette';

/**
 * The three.js view. It READS game state and ANIMATES events; it never changes state (ADR-0003).
 * Renders on demand: frames are drawn only when something changed or an animation runs.
 */

export interface Highlights {
  reachable: Coord[];
  path: Coord[];
  target: Coord | null;
  /** Tiles shown while choosing a look direction. */
  look: Coord[];
}

const EMPTY_HIGHLIGHTS: Highlights = { reachable: [], path: [], target: null, look: [] };
const STEP_SECONDS = 0.12;

interface UnitVisual {
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  facingArc: THREE.Mesh;
  selection: THREE.Mesh;
}

interface MoveAnimation {
  visual: UnitVisual;
  path: Coord[];
  elapsed: number;
  resolve: () => void;
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly iso = new IsoCamera();
  private readonly scene = new THREE.Scene();
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private terrain: THREE.Group | null = null;
  private highlightMesh: THREE.InstancedMesh | null = null;
  private readonly units = new Map<string, UnitVisual>();
  private readonly animations: MoveAnimation[] = [];
  private frameRequested = false;
  private lastTime = 0;
  private mapSize = { width: 0, height: 0 };
  private selectedId: string | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = new THREE.Color(PALETTE.background);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-5, 12, 8);
    this.scene.add(sun);

    const resize = () => this.resize();
    new ResizeObserver(resize).observe(canvas);
    resize();
  }

  /** Rebuilds terrain and units from scratch (new game / load). */
  setState(state: GameState): void {
    this.buildTerrain(state);
    for (const visual of this.units.values()) this.scene.remove(visual.group);
    this.units.clear();
    for (const id of state.unitOrder) {
      const unit = state.units[id];
      if (unit) this.units.set(id, this.createUnitVisual(unit));
    }
    this.syncUnits(state);
    this.requestRender();
  }

  /** Snaps all unit visuals to the state (after animations finished). */
  syncUnits(state: GameState): void {
    for (const [id, visual] of this.units) {
      const unit = state.units[id];
      if (!unit) continue;
      visual.group.position.set(unit.pos.x, 0, unit.pos.y);
      this.applyFacing(visual, unit.facing);
      this.applyStance(visual, unit.stance);
      visual.selection.visible = id === this.selectedId;
    }
    this.requestRender();
  }

  setSelected(unitId: string | null): void {
    this.selectedId = unitId;
    for (const [id, visual] of this.units) visual.selection.visible = id === unitId;
    this.requestRender();
  }

  setHighlights(h: Partial<Highlights>): void {
    const all = { ...EMPTY_HIGHLIGHTS, ...h };
    const mesh = this.highlightMesh;
    if (!mesh) return;
    const pathKeys = new Set(all.path.map(coordKey));
    const entries: { c: Coord; color: number; lift: number }[] = [];
    for (const c of all.reachable) {
      if (!pathKeys.has(coordKey(c))) entries.push({ c, color: PALETTE.reachable, lift: 0.01 });
    }
    for (const c of all.path) entries.push({ c, color: PALETTE.path, lift: 0.015 });
    if (all.target) entries.push({ c: all.target, color: PALETTE.target, lift: 0.02 });
    for (const c of all.look) entries.push({ c, color: PALETTE.look, lift: 0.02 });

    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    const count = Math.min(entries.length, mesh.instanceMatrix.count);
    for (let i = 0; i < count; i++) {
      const e = entries[i]!;
      m.makeTranslation(e.c.x, e.lift, e.c.y);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.setHex(e.color));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.requestRender();
  }

  /** Animates events; resolves when all animations are done. */
  async playEvents(events: GameEvent[], state: GameState): Promise<void> {
    for (const event of events) {
      if (event.type === 'unitMoved') {
        const visual = this.units.get(event.unitId);
        if (visual) await this.animateMove(visual, event.path);
      }
    }
    this.syncUnits(state);
  }

  get isAnimating(): boolean {
    return this.animations.length > 0;
  }

  /** Screen point (client coordinates) → tile, or null outside the map. */
  pickTile(clientX: number, clientY: number): Coord | null {
    const p = this.groundPoint(clientX, clientY);
    if (!p) return null;
    const tile = { x: Math.round(p.x), y: Math.round(p.z) };
    if (tile.x < 0 || tile.y < 0 || tile.x >= this.mapSize.width || tile.y >= this.mapSize.height) {
      return null;
    }
    return tile;
  }

  /** Ground point under a screen point (client coordinates). */
  groundPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.iso.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, hit) ? hit : null;
  }

  /** Tile centre → client coordinates. Used by input tests (e2e). */
  tileToScreen(c: Coord): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3(c.x, 0, c.y).project(this.iso.camera);
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - v.y) / 2) * rect.height,
    };
  }

  centerOn(c: Coord): void {
    this.iso.lookAt(c.x, c.y);
    this.requestRender();
  }

  rotate(delta: 1 | -1): void {
    this.iso.rotate(delta);
    this.requestRender();
  }

  zoomBy(factor: number): void {
    this.iso.setZoom(this.iso.zoom * factor);
    this.requestRender();
  }

  /** Moves the camera so that the ground point `from` ends up under the pointer `to`. */
  panGround(from: THREE.Vector3, to: THREE.Vector3): void {
    const t = this.iso.target;
    const nx = THREE.MathUtils.clamp(t.x + (from.x - to.x), -2, this.mapSize.width + 1);
    const nz = THREE.MathUtils.clamp(t.z + (from.z - to.z), -2, this.mapSize.height + 1);
    this.iso.lookAt(nx, nz);
    this.requestRender();
  }

  requestRender(): void {
    if (this.frameRequested) return;
    this.frameRequested = true;
    requestAnimationFrame((time) => this.frame(time));
  }

  private frame(time: number): void {
    this.frameRequested = false;
    const dt = this.lastTime === 0 ? 0 : Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;
    this.stepAnimations(dt);
    this.renderer.render(this.scene, this.iso.camera);
    if (this.animations.length > 0) this.requestRender();
    else this.lastTime = 0;
  }

  private resize(): void {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.renderer.setSize(width, height, false);
    this.iso.setAspect(width / height);
    this.requestRender();
  }

  private buildTerrain(state: GameState): void {
    if (this.terrain) this.scene.remove(this.terrain);
    if (this.highlightMesh) this.scene.remove(this.highlightMesh);
    const { width, height, tiles } = state.map;
    this.mapSize = { width, height };
    const group = new THREE.Group();

    const floorGeo = new THREE.BoxGeometry(0.96, 0.2, 0.96);
    const floorMat = new THREE.MeshLambertMaterial();
    const floor = new THREE.InstancedMesh(floorGeo, floorMat, tiles.length);
    const wallTiles = tiles.filter((t) => t.kind === 'wall').length;
    const wallGeo = new THREE.BoxGeometry(1, 1.2, 1);
    const wallMat = new THREE.MeshLambertMaterial({ color: PALETTE.wall });
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, Math.max(1, wallTiles));

    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    let wallIndex = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tile = tiles[y * width + x]!;
        const i = y * width + x;
        m.makeTranslation(x, -0.1, y);
        floor.setMatrixAt(i, m);
        const hex =
          tile.kind === 'rough'
            ? PALETTE.rough
            : (x + y) % 2 === 0
              ? PALETTE.grassA
              : PALETTE.grassB;
        floor.setColorAt(i, color.setHex(hex));
        if (tile.kind === 'wall') {
          m.makeTranslation(x, 0.6, y);
          walls.setMatrixAt(wallIndex++, m);
        }
      }
    }
    walls.count = wallIndex;
    group.add(floor, walls);
    this.scene.add(group);
    this.terrain = group;

    const hlGeo = new THREE.PlaneGeometry(0.9, 0.9);
    hlGeo.rotateX(-Math.PI / 2);
    const hlMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.highlightMesh = new THREE.InstancedMesh(hlGeo, hlMat, tiles.length + 2);
    this.highlightMesh.count = 0;
    this.highlightMesh.renderOrder = 1;
    this.scene.add(this.highlightMesh);
  }

  private createUnitVisual(unit: Unit): UnitVisual {
    const group = new THREE.Group();
    const color = unit.side === 'player' ? PALETTE.player : PALETTE.enemy;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.8, 8),
      new THREE.MeshLambertMaterial({ color }),
    );
    body.position.y = 0.4;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 10, 8),
      new THREE.MeshLambertMaterial({ color: PALETTE.head }),
    );
    head.position.y = 0.95;

    // Facing arc on the ground: a quarter ring pointing to local +z (GDD §6: "arc at the unit's feet").
    const arcGeo = new THREE.RingGeometry(0.32, 0.44, 12, 1, Math.PI / 4, Math.PI / 2);
    arcGeo.rotateX(-Math.PI / 2);
    // RingGeometry's theta starts at +x; after rotateX the arc points to −z. Turn it to +z.
    arcGeo.rotateY(Math.PI);
    const facingArc = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE.facing, side: THREE.DoubleSide }),
    );
    facingArc.position.y = 0.02;

    const selGeo = new THREE.RingGeometry(0.46, 0.52, 24);
    selGeo.rotateX(-Math.PI / 2);
    const selection = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({ color: PALETTE.selection, side: THREE.DoubleSide }),
    );
    selection.position.y = 0.025;
    selection.visible = false;

    group.add(body, head, facingArc, selection);
    group.name = `unit:${unit.id}`;
    this.scene.add(group);
    return { group, body, head, facingArc, selection };
  }

  private applyFacing(visual: UnitVisual, facing: number): void {
    const d = DIRECTIONS[facing]!;
    // Local +z of the arc should point to world (d.x, 0, d.y).
    visual.facingArc.rotation.y = Math.atan2(d.x, d.y);
  }

  private applyStance(visual: UnitVisual, stance: Unit['stance']): void {
    const ducked = stance === 'ducked';
    visual.body.scale.y = ducked ? 0.6 : 1;
    visual.body.position.y = ducked ? 0.24 : 0.4;
    visual.head.position.y = ducked ? 0.63 : 0.95;
  }

  private animateMove(visual: UnitVisual, path: Coord[]): Promise<void> {
    return new Promise((resolve) => {
      this.animations.push({ visual, path, elapsed: 0, resolve });
      this.requestRender();
    });
  }

  private stepAnimations(dt: number): void {
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const a = this.animations[i]!;
      a.elapsed += dt;
      const progress = a.elapsed / STEP_SECONDS;
      const segment = Math.min(Math.floor(progress), a.path.length - 1);
      const from = a.path[segment]!;
      const to = a.path[Math.min(segment + 1, a.path.length - 1)]!;
      const t = Math.min(progress - segment, 1);
      a.visual.group.position.set(from.x + (to.x - from.x) * t, 0, from.y + (to.y - from.y) * t);
      if (to !== from) {
        a.visual.facingArc.rotation.y = Math.atan2(to.x - from.x, to.y - from.y);
      }
      if (progress >= a.path.length - 1) {
        this.animations.splice(i, 1);
        a.resolve();
      }
    }
  }
}
