/**
 * Pointer input for mouse and touch (GDD §6): everything works with touch alone.
 * - tap / click → onTap
 * - one-finger drag / mouse drag → onPan
 * - pinch / mouse wheel → onZoom
 * - mouse hover → onHover (desktop extra only; never required)
 */

export interface InputHandlers {
  onTap(x: number, y: number): void;
  onHover(x: number, y: number): void;
  onPanStart(x: number, y: number): void;
  onPan(x: number, y: number): void;
  onZoom(factor: number): void;
}

const DRAG_THRESHOLD_PX = 8;

export function attachInput(target: HTMLElement, handlers: InputHandlers): () => void {
  const pointers = new Map<number, { x: number; y: number; startX: number; startY: number }>();
  let dragging = false;
  let pinchDistance: number | null = null;

  const pinchSpan = () => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
  };

  const onDown = (e: PointerEvent) => {
    target.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    if (pointers.size === 2) {
      pinchDistance = pinchSpan();
      dragging = true; // a pinch is never a tap
    }
  };

  const onMove = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') handlers.onHover(e.clientX, e.clientY);
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size >= 2) {
      const span = pinchSpan();
      if (span && pinchDistance) {
        handlers.onZoom(span / pinchDistance);
        pinchDistance = span;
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
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDistance = null;
    if (!p) return;
    if (!dragging && pointers.size === 0) handlers.onTap(e.clientX, e.clientY);
    if (pointers.size === 0) dragging = false;
  };

  const onCancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) dragging = false;
    pinchDistance = null;
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    handlers.onZoom(e.deltaY < 0 ? 1.1 : 1 / 1.1);
  };

  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', onCancel);
  target.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    target.removeEventListener('pointerdown', onDown);
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerup', onUp);
    target.removeEventListener('pointercancel', onCancel);
    target.removeEventListener('wheel', onWheel);
  };
}
