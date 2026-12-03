import * as THREE from 'three';

/**
 * Isometric camera rig: an orthographic camera looking down at a target point on the ground.
 * - elevation: classic isometric angle (atan(1/√2) ≈ 35.26°)
 * - rotation: 90° steps (GDD §6), so walls can't hide units forever
 * - zoom: orthographic zoom factor
 *
 * World axes: tile (x, y) → world (x, 0, y). Ground is y = 0.
 */
export class IsoCamera {
  readonly camera: THREE.OrthographicCamera;
  readonly target = new THREE.Vector3();
  /** 0..3, each step is 90°. */
  rotationStep = 0;
  zoom = 1;
  /** World units visible vertically at zoom 1. */
  private readonly viewHeight = 14;
  private readonly elevation = Math.atan(1 / Math.SQRT2);
  private readonly distance = 40;
  private aspect = 1;

  static readonly MIN_ZOOM = 0.5;
  static readonly MAX_ZOOM = 3;

  constructor() {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.update();
  }

  setAspect(aspect: number): void {
    this.aspect = aspect;
    this.update();
  }

  rotate(delta: 1 | -1): void {
    this.rotationStep = (((this.rotationStep + delta) % 4) + 4) % 4;
    this.update();
  }

  setZoom(zoom: number): void {
    this.zoom = THREE.MathUtils.clamp(zoom, IsoCamera.MIN_ZOOM, IsoCamera.MAX_ZOOM);
    this.update();
  }

  lookAt(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.update();
  }

  /** Azimuth around the Y axis, radians. */
  get azimuth(): number {
    return Math.PI / 4 + (this.rotationStep * Math.PI) / 2;
  }

  update(): void {
    const halfH = this.viewHeight / 2;
    // On narrow (portrait) screens keep the map width readable.
    const halfW = Math.max(halfH * this.aspect, 5);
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
