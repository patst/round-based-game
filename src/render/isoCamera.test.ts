import { describe, expect, it } from 'vitest';
import { IsoCamera } from './isoCamera';

describe('IsoCamera turning (GDD §6, Q37)', () => {
  it('a 90° turn starts where the view was and settles on the new step', () => {
    const cam = new IsoCamera();
    const before = cam.azimuth;
    cam.rotate(1);
    expect(cam.rotationStep).toBe(1);
    expect(cam.azimuth).toBeCloseTo(before);
    while (!cam.settle(0.5));
    expect(cam.azimuth).toBeCloseTo(before + Math.PI / 2);
  });

  it('a twist snaps to the nearest step', () => {
    const cam = new IsoCamera();
    cam.twist(-1); // past −45°
    cam.snapToNearestStep();
    expect(cam.rotationStep).toBe(3);
    expect(Math.abs(cam.azimuthOffset)).toBeLessThan(Math.PI / 4);
    const small = new IsoCamera();
    small.twist(0.5);
    small.snapToNearestStep();
    expect(small.rotationStep).toBe(0);
  });

  it('the overview zoom fits a bigger map with a smaller zoom', () => {
    const cam = new IsoCamera();
    cam.setAspect(16 / 9);
    const z22 = cam.fitZoom(11, 11);
    expect(cam.fitZoom(20, 20)).toBeLessThan(z22);
    cam.setAspect(0.45); // portrait phone: the map width limits the zoom
    expect(cam.fitZoom(11, 11)).toBeLessThan(z22);
  });
});
