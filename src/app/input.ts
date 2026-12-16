/**
 * Pointer input for mouse and touch (GDD §6): everything works with touch alone.
 * - tap / click → onTap
 * - one-finger drag / mouse drag → onPan
 * - pinch / mouse wheel → onZoom
 * - two-finger twist / right-button drag → onTwist, then onTwistEnd (GDD §6, Q37)
 * - mouse hover → onHover (desktop extra only; never required)
 */

export interface InputHandlers {
  onTap(x: number, y: number): void;
  onHover(x: number, y: number): void;
  onPanStart(x: number, y: number): void;
  onPan(x: number, y: number): void;
  onZoom(factor: number): void;
  /** Turn the view by this many radians (positive = the map turns clockwise on screen). */
  onTwist(radians: number): void;
  onTwistEnd(): void;
}

const DRAG_THRESHOLD_PX = 8;
/** A pinch turns the view only once the fingers twisted this far, so zooming doesn't wobble. */
const TWIST_DEAD_ZONE_RAD = 0.2;
/** Right-button drag: radians per pixel. */
const MOUSE_TWIST_RAD_PER_PX = 0.008;

export function attachInput(target: HTMLElement, handlers: InputHandlers): () => void {
  const pointers = new Map<number, { x: number; y: number; startX: number; startY: number }>();
  let dragging = false;
  let pinchDistance: number | null = null;
  let pinchAngle: number | null = null;
  /** Twist collected before it passed the dead zone. */
  let pendingTwist = 0;
  let twisting = false;
  /** Pointer id of a right-button mouse drag (turns the view). */
  let mouseTwist: { id: number; x: number } | null = null;

  const pinchPair = () => {
    const [a, b] = [...pointers.values()];
    return a && b
      ? { span: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
      : null;
  };

  const twist = (radians: number) => {
    if (!twisting) {
      pendingTwist += radians;
      if (Math.abs(pendingTwist) < TWIST_DEAD_ZONE_RAD) return;
      twisting = true;
      radians = pendingTwist;
    }
    handlers.onTwist(radians);
  };

  const endTwist = () => {
    pinchAngle = null;
    pendingTwist = 0;
    if (!twisting) return;
    twisting = false;
    handlers.onTwistEnd();
  };

  const onDown = (e: PointerEvent) => {
    target.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse' && e.button === 2) {
      mouseTwist = { id: e.pointerId, x: e.clientX };
      dragging = true;
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    if (pointers.size === 2) {
      const pair = pinchPair();
      pinchDistance = pair?.span ?? null;
      pinchAngle = pair?.angle ?? null;
      dragging = true; // a pinch is never a tap
    }
  };

  const onMove = (e: PointerEvent) => {
    if (mouseTwist && e.pointerId === mouseTwist.id) {
      const dx = e.clientX - mouseTwist.x;
      mouseTwist.x = e.clientX;
      twist(dx * MOUSE_TWIST_RAD_PER_PX);
      return;
    }
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') handlers.onHover(e.clientX, e.clientY);
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size >= 2) {
      const pair = pinchPair();
      if (pair && pinchDistance) {
        handlers.onZoom(pair.span / pinchDistance);
        pinchDistance = pair.span;
      }
      if (pair && pinchAngle !== null) {
        // Shortest signed difference, so crossing ±180° doesn't jump.
        const d = Math.atan2(Math.sin(pair.angle - pinchAngle), Math.cos(pair.angle - pinchAngle));
        pinchAngle = pair.angle;
        twist(d);
      }
      return;
    }
    if (!dragging && Math.hypot(p.x - p.startX, p.y - p.startY) > DRAG_THRESHOLD_PX) {
      dragging = true;
      handlers.onPanStart(p.startX, p.startY);
    }
    if (dragging) handlers.onPan(p.x, p.y);
  };

  const onUp = (e: PointerEvent) => {
    if (mouseTwist && e.pointerId === mouseTwist.id) {
      mouseTwist = null;
      dragging = false;
      endTwist();
      return;
    }
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) {
      pinchDistance = null;
      endTwist();
    }
    if (!p) return;
    if (!dragging && pointers.size === 0) handlers.onTap(e.clientX, e.clientY);
    if (pointers.size === 0) dragging = false;
  };

  const onCancel = (e: PointerEvent) => {
    if (mouseTwist?.id === e.pointerId) mouseTwist = null;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) dragging = false;
    pinchDistance = null;
    endTwist();
  };

  // The right button turns the view, so it must not open the browser menu.
  const onContextMenu = (e: Event) => e.preventDefault();

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    handlers.onZoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
  };

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onCancel);
  target.addEventListener('wheel', onWheel, { passive: false });
  target.addEventListener('contextmenu', onContextMenu);
  return () => {
    target.removeEventListener('pointerdown', onDown);
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerup', onUp);
    target.removeEventListener('pointercancel', onCancel);
    target.removeEventListener('wheel', onWheel);
    target.removeEventListener('contextmenu', onContextMenu);
  };
}
