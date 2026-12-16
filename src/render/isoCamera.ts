import * as THREE from 'three';

/**
 * Isometric camera rig: an orthographic camera looking down at a target point on the ground.
 * - elevation: classic isometric angle (atan(1/√2) ≈ 35.26°)
 * - rotation: 90° steps (GDD §6), so walls can't hide units forever. `azimuthOffset` is a free
 *   twist on top of the step; it is non-zero only while turning (animation or twist gesture, Q37).
 * - zoom: orthographic zoom factor
 *
 * World axes: tile (x, y) → world (x, 0, y). Ground is y = 0.
 */
export class IsoCamera {
  readonly camera: THREE.OrthographicCamera;
  readonly target = new THREE.Vector3();
  /** 0..3, each step is 90°. */
  rotationStep = 0;
  /** Extra turn in radians on top of the step; settles back to 0 (GDD §6, Q37). */
  azimuthOffset = 0;
  zoom = 1;
  /** World units visible vertically at zoom 1. */
  private readonly viewHeight = 14;
  private readonly elevation = Math.atan(1 / Math.SQRT2);
  private readonly distance = 40;
  private aspect = 1;

  static readonly MIN_ZOOM = 0.5;
  static readonly MAX_ZOOM = 3;
  /** The overview may zoom out further than the player can (GDD §6, Q37). */
  static readonly MIN_OVERVIEW_ZOOM = 0.2;

  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.update();
  }

  setAspect(aspect: number): void {
    this.aspect = aspect;
    this.update();
  }

  /**
   * Turns by 90° steps. The view does not jump: the offset takes up the difference, so the
   * camera stays where it was and settles towards the new step as the offset shrinks.
   */
  rotate(delta: number): void {
    this.rotationStep = (((this.rotationStep + delta) % 4) + 4) % 4;
    this.azimuthOffset -= (delta * Math.PI) / 2;
    this.update();
  }

  /** Free twist (gesture), radians. */
  twist(radians: number): void {
    this.azimuthOffset += radians;
    this.update();
  }

  /** Moves the nearest 90° step into `rotationStep`, so the offset is at most ±45°. */
  snapToNearestStep(): void {
    const steps = Math.round(this.azimuthOffset / (Math.PI / 2));
    if (steps !== 0) this.rotate(steps);
  }

  /** Shrinks the offset towards 0; returns true once it reached 0. */
  settle(factor: number): boolean {
    this.azimuthOffset *= factor;
    if (Math.abs(this.azimuthOffset) < 0.002) this.azimuthOffset = 0;
    this.update();
    return this.azimuthOffset === 0;
  }

  setZoom(zoom: number, min = IsoCamera.MIN_ZOOM): void {
    this.zoom = THREE.MathUtils.clamp(zoom, min, IsoCamera.MAX_ZOOM);
    this.update();
  }

  /**
   * The zoom at which a ground rectangle of ±halfX × ±halfZ around the target fits on screen
   * (at the current 90° step), with `margin` to spare (GDD §6, Q37 overview).
   */
  fitZoom(halfX: number, halfZ: number, margin = 1.15): number {
    const az = Math.PI / 4 + (this.rotationStep * Math.PI) / 2;
    const [sa, ca] = [Math.sin(az), Math.cos(az)];
    const [se, ce] = [Math.sin(this.elevation), Math.cos(this.elevation)];
    let maxX = 0;
    let maxY = 0;
    for (const [px, pz] of [
      [halfX, halfZ],
      [halfX, -halfZ],
    ] as const) {
      // Camera right = (cos az, 0, −sin az); camera up · ground point = −sin e (sin az x + cos az z).
      maxX = Math.max(maxX, Math.abs(ca * px - sa * pz));
      maxY = Math.max(maxY, Math.abs(se * (sa * px + ca * pz)));
    }
    maxY += ce * 1.2; // walls and figures stick up
    const { halfW, halfH } = this.baseHalfSize();
    return Math.min(halfW / maxX, halfH / maxY) / margin;
  }

  lookAt(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.update();
  }

  /** Azimuth around the Y axis, radians. */
  get azimuth(): number {
    return Math.PI / 4 + (this.rotationStep * Math.PI) / 2 + this.azimuthOffset;
  }

  /** Half the visible world size at zoom 1. */
  private baseHalfSize(): { halfW: number; halfH: number } {
    // On narrow (portrait) screens keep the map width readable.
    const halfW = Math.max((this.viewHeight / 2) * this.aspect, 5);
    return { halfW, halfH: halfW / this.aspect };
  }

  update(): void {
    const { halfW } = this.baseHalfSize();
    const scaledH = halfW / this.aspect / this.zoom;
    const scaledW = halfW / this.zoom;
    this.camera.left = -scaledW;
    this.camera.right = scaledW;
    this.camera.top = scaledH;
    this.camera.bottom = -scaledH;

    const az = this.azimuth;
    const horizontal = Math.cos(this.elevation) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(az) * horizontal,
      this.target.y + Math.sin(this.elevation) * this.distance,
      this.target.z + Math.cos(az) * horizontal,
    );
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
}
