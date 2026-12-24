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
import { ThreatLayer, type ThreatOverlay } from './threatLayer';

/**
 * The three.js view. It READS game state and ANIMATES events; it never changes state (ADR-0003).
 * It is given the player's view of the game (`viewFor`, GDD §4.7): enemies the player can't see
 * are not in that state, so they are not drawn.
 * Renders on demand: frames are drawn only when something changed or an animation runs.
 */

export interface Highlights {
  reachable: Coord[];
  path: Coord[];
  target: Coord | null;
  /** Tiles shown while choosing a look direction. */
  look: Coord[];
  /** Enemies that the selected soldier can attack. */
  attackable: Coord[];
}

/** A short text that floats up over a unit (damage, "Miss", …). Shown by the HUD. */
export interface FloatText {
  x: number;
  y: number;
  text: string;
  kind: 'damage' | 'crit' | 'miss' | 'info';
}

const EMPTY_HIGHLIGHTS: Highlights = {
  reachable: [],
  path: [],
  target: null,
  look: [],
  attackable: [],
};
const STEP_SECONDS = 0.12;
const PROJECTILE_SECONDS_PER_TILE = 0.05;
const PAUSE_AFTER_ATTACK = 0.35;
const HP_CANVAS = { width: 96, height: 16 };
/** GDD §6 [Proposed]: tap area of a unit, from the ground up to its health bar. */
const HIT_AREA = { radius: 0.45, height: 1.6 };
/** GDD §6 (Q28): opacity of walls and crates that stand in front of a unit. */
const SEE_THROUGH_OPACITY = 0.28;
/** GDD §6 (Q32): bushes drawn on each rough tile. */
const BUSHES_PER_TILE = 3;
/** GDD §6 (Q37): a camera turn settles in about 0.3 s (time constant of the decay). */
const CAMERA_SETTLE_TAU = 0.07;
/** GDD §6 (Q37): zooming into and out of the overview. */
const CAMERA_TWEEN_SECONDS = 0.4;

interface CameraTween {
  from: { x: number; z: number; zoom: number };
  to: { x: number; z: number; zoom: number };
  /** Progress 0..1. */
  t: number;
}

interface Obstacle {
  mesh: 'walls' | 'crates';
  index: number;
  matrix: THREE.Matrix4;
  box: THREE.Box3;
}

interface UnitVisual {
  group: THREE.Group;
  figure: THREE.Group;
  body: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshLambertMaterial>;
  head: THREE.Mesh;
  facingArc: THREE.Mesh;
  selection: THREE.Mesh;
  hpSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  hpTexture: THREE.CanvasTexture;
  hpKey: string;
  baseColor: number;
  /** Invisible, a bit larger than the figure: tapping it selects the unit (GDD §6, Q28). */
  hitArea: THREE.Mesh;
}

/** One running animation: `update` returns true when it is finished. */
interface Animation {
  update(dt: number): boolean;
  resolve(): void;
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly iso = new IsoCamera();
  private readonly scene = new THREE.Scene();
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private terrain: THREE.Group | null = null;
  private floor: THREE.InstancedMesh | null = null;
  private floorColors: number[] = [];
  private highlightMesh: THREE.InstancedMesh | null = null;
  private readonly threats = new ThreatLayer();
  private walls: THREE.InstancedMesh | null = null;
  private crates: THREE.InstancedMesh | null = null;
  private ghostWalls: THREE.InstancedMesh | null = null;
  private ghostCrates: THREE.InstancedMesh | null = null;
  private obstacles: Obstacle[] = [];
  private occludedKey = '';
  private readonly hitGeometry = new THREE.CylinderGeometry(
    HIT_AREA.radius,
    HIT_AREA.radius,
    HIT_AREA.height,
    10,
  );
  private readonly hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  private readonly projectile: THREE.Mesh;
  private readonly units = new Map<string, UnitVisual>();
  private readonly animations: Animation[] = [];
  private frameRequested = false;
  /** GDD §6 (Q37): a twist gesture is going on; the turn settles once it ends. */
  private twisting = false;
  /** Running camera move (overview in and out). */
  private cameraTween: CameraTween | null = null;
  /** Where the overview returns to, while the overview is on (GDD §6, Q37). */
  private overviewReturn: { x: number; z: number; zoom: number } | null = null;
  /** Called when the overview turns on or off. */
  onOverviewChange: (active: boolean) => void = () => {};
  private lastTime = 0;
  private mapSize = { width: 0, height: 0 };
  private selectedId: string | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onFloat: (f: FloatText) => void = () => {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = new THREE.Color(PALETTE.background);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-5, 12, 8);
    this.scene.add(sun);

    this.projectile = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshBasicMaterial({ color: PALETTE.projectile }),
    );
    this.projectile.visible = false;
    this.scene.add(this.projectile);
    this.scene.add(this.threats.group);

    const resize = () => this.resize();
    new ResizeObserver(resize).observe(canvas);
    resize();
  }

  /** Rebuilds terrain and units from scratch (new game / load). */
  setState(view: GameState): void {
    this.buildTerrain(view);
    for (const visual of this.units.values()) this.disposeVisual(visual);
    this.units.clear();
    this.syncUnits(view);
  }

  /**
   * Snaps all unit visuals to the state (after animations finished).
   * Units missing from the (fogged) view state are hidden.
   */
  syncUnits(view: GameState): void {
    for (const id of view.unitOrder) {
      const unit = view.units[id];
      if (unit && !this.units.has(id)) this.units.set(id, this.createUnitVisual(unit));
    }
    for (const [id, visual] of this.units) {
      const unit = view.units[id];
      visual.group.visible = !!unit;
      if (!unit) continue;
      visual.group.position.set(unit.pos.x, 0, unit.pos.y);
      this.applyUnit(visual, unit);
      visual.selection.visible = id === this.selectedId && !unit.downed;
    }
    this.requestRender();
  }

  setSelected(unitId: string | null): void {
    this.selectedId = unitId;
    for (const [id, visual] of this.units) visual.selection.visible = id === unitId;
    this.requestRender();
  }

  /** Darkens tiles that no soldier sees (GDD §4.7). `null` shows everything. */
  setFog(visible: boolean[] | null): void {
    const floor = this.floor;
    if (!floor) return;
    const color = new THREE.Color();
    for (let i = 0; i < this.floorColors.length; i++) {
      color.setHex(this.floorColors[i]!);
      if (visible && !visible[i]) color.multiplyScalar(PALETTE.fogFactor);
      floor.setColorAt(i, color);
    }
    if (floor.instanceColor) floor.instanceColor.needsUpdate = true;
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
    for (const c of all.attackable) entries.push({ c, color: PALETTE.attackable, lift: 0.018 });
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

  /** Threat preview (GDD §6, Q24–Q26); `null` hides it. */
  setThreats(overlay: ThreatOverlay | null): void {
    this.threats.set(overlay);
    this.requestRender();
  }

  /**
   * Animates events; resolves when all animations are done.
   * `view` is the player's view AFTER the events: units that are hidden in it are not shown.
   */
  async playEvents(events: GameEvent[], view: GameState): Promise<void> {
    for (const event of events) {
      switch (event.type) {
        case 'unitMoved': {
          const unit = view.units[event.unitId];
          if (unit && !this.units.has(event.unitId)) {
            this.units.set(event.unitId, this.createUnitVisual(unit));
          }
          const visual = this.units.get(event.unitId);
          if (visual && (visual.group.visible || unit)) {
            visual.group.visible = true;
            await this.animateMove(visual, event.path);
          }
          break;
        }
        case 'moveInterrupted': {
          // GDD §4.7 (Q27): the move stopped because opponents came into view.
          const visual = this.visible(event.unitId);
          if (visual) {
            this.float(visual, 'Spotted!', 'info');
            await this.wait(PAUSE_AFTER_ATTACK);
          }
          break;
        }
        case 'autoDucked': {
          const visual = this.visible(event.unitId);
          if (visual) {
            this.applyStance(visual, 'ducked');
            this.float(visual, 'Duck!', 'info');
          }
          break;
        }
        case 'attacked':
          await this.animateAttack(event);
          break;
        case 'bled': {
          const visual = this.visible(event.unitId);
          if (visual) {
            this.float(visual, `−${event.damage} bleeding`, 'damage');
            await this.wait(PAUSE_AFTER_ATTACK);
          }
          break;
        }
        case 'unitDowned': {
          const visual = this.visible(event.unitId);
          if (visual) {
            this.applyDowned(visual, true);
            this.float(visual, 'Down!', 'crit');
            await this.wait(PAUSE_AFTER_ATTACK);
          }
          break;
        }
        case 'unitFled': {
          // GDD §4.8 (Q36): the unit left the battle at the map edge.
          const visual = this.visible(event.unitId);
          if (visual) {
            this.float(visual, 'Fled!', 'info');
            await this.wait(PAUSE_AFTER_ATTACK);
            visual.group.visible = false;
          }
          break;
        }
        case 'bandaged': {
          const visual = this.visible(event.targetId);
          if (visual) this.float(visual, 'Bandaged', 'info');
          break;
        }
        case 'reloaded': {
          const visual = this.visible(event.unitId);
          if (visual) this.float(visual, 'Reloaded', 'info');
          break;
        }
        default:
          break;
      }
    }
    this.syncUnits(view);
  }

  get isAnimating(): boolean {
    return (
      this.animations.length > 0 ||
      this.cameraTween !== null ||
      (!this.twisting && this.iso.azimuthOffset !== 0)
    );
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

  /**
   * GDD §6 (Q28): the unit whose figure (hit area) is under a screen point, closest to the
   * camera first. Only units that are drawn (in the player's view) can be picked.
   */
  pickUnit(clientX: number, clientY: number): string | null {
    this.setRay(clientX, clientY);
    const areas = [...this.units.values()].filter((v) => v.group.visible).map((v) => v.hitArea);
    const hit = this.raycaster.intersectObjects(areas, false)[0];
    return hit ? (hit.object.userData.unitId as string) : null;
  }

  private setRay(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.iso.camera);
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
  /** Screen point (client pixels) of a point `height` world units above a tile centre. */
  pointToScreen(c: Coord, height: number): { x: number; y: number } {
    return this.worldToScreen(new THREE.Vector3(c.x, height, c.y));
  }

  tileToScreen(c: Coord): { x: number; y: number } {
    return this.worldToScreen(new THREE.Vector3(c.x, 0, c.y));
  }

  centerOn(c: Coord): void {
    this.leaveOverview();
    this.iso.lookAt(c.x, c.y);
    this.requestRender();
  }

  /**
   * Centres the camera so that the tile appears at `fraction` of the screen height
   * (e.g. 0.3 = upper third), so the attack panel doesn't cover it.
   */
  focusUpper(c: Coord, fraction = 0.3): void {
    this.leaveOverview();
    this.iso.lookAt(c.x, c.y);
    const rect = this.canvas.getBoundingClientRect();
    const to = this.groundPoint(rect.left + rect.width / 2, rect.top + rect.height * fraction);
    if (to) this.panGround(new THREE.Vector3(c.x, 0, c.y), to);
    this.requestRender();
  }

  /** GDD §6 (Q37): an animated 90° turn. */
  rotate(delta: 1 | -1): void {
    this.leaveOverview();
    this.iso.rotate(delta);
    this.requestRender();
  }

  /** GDD §6 (Q37): free turn while a twist gesture goes on. */
  twist(radians: number): void {
    if (!this.twisting) this.leaveOverview();
    this.twisting = true;
    this.iso.twist(radians);
    this.requestRender();
  }

  /** The twist gesture ended: settle on the nearest 90° step. */
  endTwist(): void {
    if (!this.twisting) return;
    this.twisting = false;
    this.iso.snapToNearestStep();
    this.requestRender();
  }

  zoomBy(factor: number): void {
    this.leaveOverview();
    this.iso.setZoom(this.iso.zoom * factor);
    this.requestRender();
  }

  get overviewActive(): boolean {
    return this.overviewReturn !== null;
  }

  /**
   * GDD §6 (Q37): zoom out until the whole map fits; called again, go back to where the
   * camera was before.
   */
  toggleOverview(): void {
    const back = this.overviewReturn;
    if (back) {
      this.overviewReturn = null;
      this.tweenCamera(back.x, back.z, back.zoom);
      this.onOverviewChange(false);
      return;
    }
    const t = this.cameraTween?.to ?? {
      x: this.iso.target.x,
      z: this.iso.target.z,
      zoom: this.iso.zoom,
    };
    this.overviewReturn = { ...t };
    const { width, height } = this.mapSize;
    const zoom = THREE.MathUtils.clamp(
      this.iso.fitZoom(width / 2, height / 2),
      IsoCamera.MIN_OVERVIEW_ZOOM,
      IsoCamera.MAX_ZOOM,
    );
    this.tweenCamera((width - 1) / 2, (height - 1) / 2, zoom);
    this.onOverviewChange(true);
  }

  /** Moves the camera so that the ground point `from` ends up under the pointer `to`. */
  panGround(from: THREE.Vector3, to: THREE.Vector3): void {
    this.leaveOverview();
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

  // ---- internals ---------------------------------------------------------

  /** The player moved the camera: the overview is over, and stays where it is. */
  private leaveOverview(): void {
    this.cameraTween = null;
    if (!this.overviewReturn) return;
    this.overviewReturn = null;
    this.onOverviewChange(false);
  }

  private tweenCamera(x: number, z: number, zoom: number): void {
    const from = { x: this.iso.target.x, z: this.iso.target.z, zoom: this.iso.zoom };
    this.cameraTween = { from, to: { x, z, zoom }, t: 0 };
    this.requestRender();
  }

  /** Advances camera turn and camera moves; returns true while something still moves. */
  private updateCamera(dt: number): boolean {
    let moving = false;
    if (!this.twisting && this.iso.azimuthOffset !== 0) {
      // Exponential settle: about 0.3 s to look settled (GDD §6, Q37).
      moving = !this.iso.settle(Math.exp(-dt / CAMERA_SETTLE_TAU));
    }
    const tween = this.cameraTween;
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / CAMERA_TWEEN_SECONDS);
      const k = 1 - (1 - tween.t) ** 3; // ease out
      const lerp = (a: number, b: number) => a + (b - a) * k;
      this.iso.lookAt(lerp(tween.from.x, tween.to.x), lerp(tween.from.z, tween.to.z));
      // Zoom is a scale: interpolate it in log space so in and out feel the same.
      this.iso.setZoom(
        Math.exp(lerp(Math.log(tween.from.zoom), Math.log(tween.to.zoom))),
        IsoCamera.MIN_OVERVIEW_ZOOM,
      );
      if (tween.t >= 1) this.cameraTween = null;
      else moving = true;
    }
    return moving;
  }

  private worldToScreen(v: THREE.Vector3): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const p = v.clone().project(this.iso.camera);
    return {
      x: rect.left + ((p.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - p.y) / 2) * rect.height,
    };
  }

  private visible(unitId: string): UnitVisual | null {
    const visual = this.units.get(unitId);
    return visual && visual.group.visible ? visual : null;
  }

  private float(visual: UnitVisual, text: string, kind: FloatText['kind']): void {
    const p = visual.group.position.clone();
    p.y = 1.5;
    this.onFloat({ ...this.worldToScreen(p), text, kind });
  }

  private frame(time: number): void {
    this.frameRequested = false;
    const dt = this.lastTime === 0 ? 0 : Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const a = this.animations[i]!;
      if (a.update(dt)) {
        this.animations.splice(i, 1);
        a.resolve();
      }
    }
    const cameraMoving = this.updateCamera(dt);
    this.updateSeeThrough();
    this.renderer.render(this.scene, this.iso.camera);
    if (this.animations.length > 0 || cameraMoving) this.requestRender();
    else this.lastTime = 0;
  }

  private animate(update: (dt: number) => boolean): Promise<void> {
    return new Promise((resolve) => {
      this.animations.push({ update, resolve });
      this.requestRender();
    });
  }

  private wait(seconds: number): Promise<void> {
    let elapsed = 0;
    return this.animate((dt) => (elapsed += dt) >= seconds);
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
    const floor = new THREE.InstancedMesh(floorGeo, new THREE.MeshLambertMaterial(), tiles.length);
    const count = (kind: string) => Math.max(1, tiles.filter((t) => t.kind === kind).length);
    const walls = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1.2, 1),
      new THREE.MeshLambertMaterial({ color: PALETTE.wall }),
      count('wall'),
    );
    const crates = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.78, 0.55, 0.78),
      new THREE.MeshLambertMaterial({ color: PALETTE.crate }),
      count('cover'),
    );

    // GDD §6 (Q32): low bushes on rough ground, so it reads as hard going at a glance.
    const bushes = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.15, 0),
      new THREE.MeshLambertMaterial({ color: PALETTE.bush, flatShading: true }),
      Math.max(1, count('rough') * BUSHES_PER_TILE),
    );

    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    let bushIndex = 0;
    let wallIndex = 0;
    let crateIndex = 0;
    this.floorColors = [];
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
        this.floorColors.push(hex);
        floor.setColorAt(i, color.setHex(hex));
        if (tile.kind === 'wall') {
          m.makeTranslation(x, 0.6, y);
          walls.setMatrixAt(wallIndex++, m);
        } else if (tile.kind === 'cover') {
          m.makeTranslation(x, 0.275, y);
          crates.setMatrixAt(crateIndex++, m);
        } else if (tile.kind === 'rough') {
          for (let k = 0; k < BUSHES_PER_TILE; k++) {
            bushes.setMatrixAt(bushIndex++, bushMatrix(x, y, k, m));
          }
        }
      }
    }
    bushes.count = bushIndex;
    walls.count = wallIndex;
    crates.count = crateIndex;
    const ghost = (mesh: THREE.InstancedMesh, color: number) => {
      const g = new THREE.InstancedMesh(
        mesh.geometry,
        new THREE.MeshLambertMaterial({
          color,
          transparent: true,
          opacity: SEE_THROUGH_OPACITY,
          depthWrite: false,
        }),
        Math.max(1, mesh.count),
      );
      g.count = 0;
      g.frustumCulled = false;
      g.renderOrder = 2;
      return g;
    };
    this.walls = walls;
    this.crates = crates;
    this.ghostWalls = ghost(walls, PALETTE.wall);
    this.ghostCrates = ghost(crates, PALETTE.crate);
    this.obstacles = [];
    for (const [name, mesh] of [
      ['walls', walls],
      ['crates', crates],
    ] as const) {
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(i, matrix);
        const box = mesh.geometry.boundingBox!.clone().applyMatrix4(matrix);
        this.obstacles.push({ mesh: name, index: i, matrix, box });
      }
    }
    this.occludedKey = '';
    group.add(floor, bushes, walls, crates, this.ghostWalls, this.ghostCrates);
    this.scene.add(group);
    this.terrain = group;
    this.floor = floor;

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

  /**
   * GDD §6 (Q28): walls and crates between the camera and a drawn unit become see-through.
   * Rays go from the unit's body and head toward the camera; the obstacles they hit are
   * moved from the solid meshes to transparent "ghost" meshes.
   */
  private updateSeeThrough(): void {
    if (!this.walls || !this.crates || !this.ghostWalls || !this.ghostCrates) return;
    const toCamera = new THREE.Vector3();
    this.iso.camera.getWorldDirection(toCamera).negate();
    const ray = new THREE.Ray();
    const occluded = new Set<Obstacle>();
    const p = new THREE.Vector3();
    for (const visual of this.units.values()) {
      if (!visual.group.visible) continue;
      for (const h of [0.5, 0.95]) {
        p.copy(visual.group.position).setY(h);
        ray.set(p, toCamera);
        for (const o of this.obstacles) if (ray.intersectsBox(o.box)) occluded.add(o);
      }
    }
    const key = [...occluded].map((o) => `${o.mesh}${o.index}`).join(',');
    if (key === this.occludedKey) return;
    this.occludedKey = key;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const counts = { walls: 0, crates: 0 };
    for (const o of this.obstacles) {
      const solid = o.mesh === 'walls' ? this.walls : this.crates;
      const ghost = o.mesh === 'walls' ? this.ghostWalls : this.ghostCrates;
      if (occluded.has(o)) {
        solid.setMatrixAt(o.index, zero);
        ghost.setMatrixAt(counts[o.mesh]++, o.matrix);
      } else {
        solid.setMatrixAt(o.index, o.matrix);
      }
    }
    for (const mesh of [this.walls, this.crates]) mesh.instanceMatrix.needsUpdate = true;
    this.ghostWalls.count = counts.walls;
    this.ghostCrates.count = counts.crates;
    this.ghostWalls.instanceMatrix.needsUpdate = true;
    this.ghostCrates.instanceMatrix.needsUpdate = true;
  }

  /** How many walls and crates are see-through now (read-only, for tests). */
  get seeThroughCount(): number {
    return this.occludedKey === '' ? 0 : this.occludedKey.split(',').length;
  }

  private createUnitVisual(unit: Unit): UnitVisual {
    const group = new THREE.Group();
    const figure = new THREE.Group();
    const baseColor = unit.side === 'player' ? PALETTE.player : PALETTE.enemy;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.8, 8),
      new THREE.MeshLambertMaterial({ color: baseColor }),
    );
    body.position.y = 0.4;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 10, 8),
      new THREE.MeshLambertMaterial({ color: PALETTE.head }),
    );
    head.position.y = 0.95;
    figure.add(body, head);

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

    // Health bar with bleeding marks (GDD §4.6, §6): a camera-facing sprite drawn on a canvas.
    const hpCanvas = document.createElement('canvas');
    hpCanvas.width = HP_CANVAS.width;
    hpCanvas.height = HP_CANVAS.height;
    const hpTexture = new THREE.CanvasTexture(hpCanvas);
    hpTexture.colorSpace = THREE.SRGBColorSpace;
    const hpSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: hpTexture, depthTest: false, transparent: true }),
    );
    hpSprite.scale.set(0.9, 0.15, 1);
    hpSprite.position.y = 1.35;
    hpSprite.renderOrder = 10;

    const hitArea = new THREE.Mesh(this.hitGeometry, this.hitMaterial);
    hitArea.position.y = HIT_AREA.height / 2;
    hitArea.userData.unitId = unit.id;

    group.add(figure, facingArc, selection, hpSprite, hitArea);
    group.name = `unit:${unit.id}`;
    this.scene.add(group);
    return {
      group,
      figure,
      body,
      head,
      facingArc,
      selection,
      hpSprite,
      hpCanvas,
      hpTexture,
      hpKey: '',
      baseColor,
      hitArea,
    };
  }

  private disposeVisual(visual: UnitVisual): void {
    this.scene.remove(visual.group);
    visual.hpTexture.dispose();
  }

  private applyUnit(visual: UnitVisual, unit: Unit): void {
    this.applyFacing(visual, unit.facing);
    this.applyStance(visual, unit.stance);
    this.applyDowned(visual, unit.downed);
    this.drawHealthBar(visual, unit);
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
    this.requestRender();
  }

  /** GDD §5.3: downed units lie on their tile, greyed out. */
  private applyDowned(visual: UnitVisual, downed: boolean): void {
    visual.figure.rotation.x = downed ? Math.PI / 2 : 0;
    visual.figure.position.y = downed ? 0.22 : 0;
    visual.body.material.color.setHex(downed ? PALETTE.downed : visual.baseColor);
    visual.facingArc.visible = !downed;
    visual.hpSprite.visible = !downed;
    if (downed) visual.selection.visible = false;
    this.requestRender();
  }

  private drawHealthBar(visual: UnitVisual, unit: Unit): void {
    const key = `${unit.hp}/${unit.maxHp}/${unit.bleeding}`;
    if (visual.hpKey === key) return;
    visual.hpKey = key;
    const ctx = visual.hpCanvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = HP_CANVAS;
    const barWidth = width - 26;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = hex(PALETTE.hpBack);
    ctx.fillRect(0, 2, barWidth, height - 4);
    const frac = unit.maxHp > 0 ? unit.hp / unit.maxHp : 0;
    ctx.fillStyle = hex(frac > 0.6 ? PALETTE.hpGood : frac > 0.3 ? PALETTE.hpMid : PALETTE.hpLow);
    ctx.fillRect(2, 4, Math.round((barWidth - 4) * frac), height - 8);
    // One red drop per bleeding wound (GDD §4.6).
    for (let i = 0; i < unit.bleeding; i++) {
      ctx.fillStyle = hex(PALETTE.bleeding);
      ctx.beginPath();
      ctx.arc(barWidth + 5 + i * 8, height / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    visual.hpTexture.needsUpdate = true;
    this.requestRender();
  }

  private animateMove(visual: UnitVisual, path: Coord[]): Promise<void> {
    let elapsed = 0;
    return this.animate((dt) => {
      elapsed += dt;
      const progress = elapsed / STEP_SECONDS;
      const segment = Math.min(Math.floor(progress), path.length - 1);
      const from = path[segment]!;
      const to = path[Math.min(segment + 1, path.length - 1)]!;
      const t = Math.min(progress - segment, 1);
      visual.group.position.set(from.x + (to.x - from.x) * t, 0, from.y + (to.y - from.y) * t);
      if (to !== from) visual.facingArc.rotation.y = Math.atan2(to.x - from.x, to.y - from.y);
      return progress >= path.length - 1;
    });
  }

  private async animateAttack(event: Extract<GameEvent, { type: 'attacked' }>): Promise<void> {
    const attacker = this.visible(event.unitId);
    const target = this.visible(event.targetId);
    if (attacker && target) {
      const from = attacker.group.position.clone();
      const to = target.group.position.clone();
      attacker.facingArc.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
      if (event.weapon === 'sword' || event.weapon === 'mace') {
        await this.animateLunge(attacker, from, to);
      } else {
        await this.animateProjectile(from, to);
      }
    }
    if (target) {
      if (!event.hit) this.float(target, 'Miss', 'miss');
      else if (event.critical) this.float(target, `−${event.damage} critical!`, 'crit');
      else this.float(target, `−${event.damage}`, 'damage');
      await this.wait(PAUSE_AFTER_ATTACK);
    }
  }

  private animateProjectile(from: THREE.Vector3, to: THREE.Vector3): Promise<void> {
    const start = from.clone().setY(0.8);
    const end = to.clone().setY(0.7);
    const duration = Math.max(0.15, start.distanceTo(end) * PROJECTILE_SECONDS_PER_TILE);
    let elapsed = 0;
    this.projectile.visible = true;
    return this.animate((dt) => {
      elapsed += dt;
      const t = Math.min(elapsed / duration, 1);
      this.projectile.position.lerpVectors(start, end, t);
      this.projectile.position.y += Math.sin(t * Math.PI) * 0.4;
      if (t >= 1) this.projectile.visible = false;
      return t >= 1;
    });
  }

  private animateLunge(visual: UnitVisual, from: THREE.Vector3, to: THREE.Vector3): Promise<void> {
    const dir = to.clone().sub(from).setY(0).normalize().multiplyScalar(0.35);
    let elapsed = 0;
    const duration = 0.25;
    return this.animate((dt) => {
      elapsed += dt;
      const t = Math.min(elapsed / duration, 1);
      const k = Math.sin(t * Math.PI);
      visual.group.position.set(from.x + dir.x * k, 0, from.z + dir.z * k);
      return t >= 1;
    });
  }
}

function hex(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/**
 * Placement of bush `k` on tile (x, y): fixed per tile (a small hash, no randomness),
 * spread around the tile edge so a unit in the middle stays visible.
 */
function bushMatrix(x: number, y: number, k: number, out: THREE.Matrix4): THREE.Matrix4 {
  const h = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  const r = h - Math.floor(h);
  const angle = (k / BUSHES_PER_TILE) * Math.PI * 2 + r * 1.5;
  const dist = 0.28 + r * 0.1;
  const size = 0.8 + r * 0.5;
  out.compose(
    new THREE.Vector3(x + Math.cos(angle) * dist, 0.05 * size, y + Math.sin(angle) * dist),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r * Math.PI),
    new THREE.Vector3(size, size * 0.7, size),
  );
  return out;
}
