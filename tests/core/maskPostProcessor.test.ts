import { describe, expect, it } from 'vitest';
import {
  applyMaskToRgba,
  computeAlphaBoundingBox,
  computeRotatedDimensions,
  estimateMaskAlignmentAngle,
  normalizeCropBox,
  paintBrushStrokeOnMask,
  preserveInteriorDetailsWithStats,
} from '../../src/core/services/maskPostProcessor.ts';

describe('maskPostProcessor', () => {
  it('recovers enclosed interior holes (white fabric / buttons) while keeping outer bg transparent', () => {
    const w = 20;
    const h = 20;
    const mask = new Uint8ClampedArray(w * h); // all 0 (bg)

    // Draw opaque shirt frame from (4..15, 4..15)
    for (let y = 4; y <= 15; y += 1) {
      for (let x = 4; x <= 15; x += 1) {
        mask[y * w + x] = 255;
      }
    }
    // Punch an enclosed interior hole (simulating bright white cotton chest patch misclassified as bg)
    for (let y = 8; y <= 11; y += 1) {
      for (let x = 8; x <= 11; x += 1) {
        mask[y * w + x] = 0;
      }
    }
    // Add tiny disconnected noise speck in corner (2 pixels)
    mask[1 * w + 1] = 255;
    mask[1 * w + 2] = 255;

    const { mask: result, interiorRecoveredPixels, removedSpeckPixels } =
      preserveInteriorDetailsWithStats(mask, w, h, { bgThreshold: 96, minSpeckRatio: 0.02 });

    expect(result[0]).toBe(0); // outer bg remains transparent
    expect(result[9 * w + 9]).toBe(255); // enclosed interior hole recovered!
    expect(interiorRecoveredPixels).toBe(16);
    expect(result[1 * w + 1]).toBe(0); // noise speck cleaned
    expect(removedSpeckPixels).toBe(2);
  });

  it('preserves two separate large garment parts (e.g. pair of shoes)', () => {
    const w = 30;
    const h = 20;
    const mask = new Uint8ClampedArray(w * h);

    // Shoe 1 (8x8 = 64 px, > 10% of 600)
    for (let y = 6; y < 14; y += 1) {
      for (let x = 2; x < 10; x += 1) mask[y * w + x] = 255;
    }
    // Shoe 2 (8x8 = 64 px)
    for (let y = 6; y < 14; y += 1) {
      for (let x = 18; x < 26; x += 1) mask[y * w + x] = 255;
    }

    const { mask: result } = preserveInteriorDetailsWithStats(mask, w, h, { minSpeckRatio: 0.01 });
    expect(result[10 * w + 5]).toBe(255);
    expect(result[10 * w + 22]).toBe(255);
  });

  it('computes alpha bounding box with 4% safety padding clamped inside image bounds', () => {
    const w = 100;
    const h = 100;
    const mask = new Uint8ClampedArray(w * h);
    for (let y = 20; y < 70; y += 1) {
      for (let x = 25; x < 75; x += 1) {
        mask[y * w + x] = 255;
      }
    }
    const crop = computeAlphaBoundingBox(mask, w, h, { alphaThreshold: 20, padRatio: 0.04 });
    // box is 50x50 -> 4% pad = 2px
    expect(crop).toEqual({ x: 23, y: 18, width: 54, height: 54 });
  });

  it('applies non-destructive erase and restore brush strokes cleanly', () => {
    const w = 40;
    const h = 40;
    const mask = new Uint8ClampedArray(w * h).fill(255);

    paintBrushStrokeOnMask(mask, w, h, {
      x0: 10,
      y0: 20,
      x1: 30,
      y1: 20,
      radius: 4,
      softness: 0,
      mode: 'erase',
    });
    expect(mask[20 * w + 20]).toBe(0);
    expect(mask[5 * w + 5]).toBe(255);

    paintBrushStrokeOnMask(mask, w, h, {
      x0: 18,
      y0: 20,
      x1: 22,
      y1: 20,
      radius: 3,
      softness: 0,
      mode: 'restore',
    });
    expect(mask[20 * w + 20]).toBe(255);
  });

  it('keeps RGB channels untouched when applying alpha mask and computes rotation dims', () => {
    const rgba = new Uint8ClampedArray([250, 249, 245, 255, 10, 20, 30, 255]);
    const mask = new Uint8ClampedArray([255, 0]);
    const out = applyMaskToRgba(rgba, mask);
    expect(Array.from(out)).toEqual([250, 249, 245, 255, 10, 20, 30, 0]);

    expect(computeRotatedDimensions(100, 200, 90)).toEqual({ width: 200, height: 100 });
    expect(normalizeCropBox({ x: -10, y: 5, width: 500, height: 50 }, 100, 80)).toEqual({
      x: 0,
      y: 5,
      width: 100,
      height: 50,
    });
  });

  it('estimates tilt correction angle for a tilted garment mask and rejects unsegmented or symmetric masks', () => {
    const w = 120;
    const h = 120;
    const tiltedMask = new Uint8ClampedArray(w * h);
    const tiltRad = (12 * Math.PI) / 180; // tilted +12 deg clockwise
    const cos = Math.cos(tiltRad);
    const sin = Math.sin(tiltRad);
    const cx = w / 2;
    const cy = h / 2;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const dx = x - cx;
        const dy = y - cy;
        // Inverse-rotate into garment local frame
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        if (Math.abs(lx) <= 12 && Math.abs(ly) <= 42) {
          tiltedMask[y * w + x] = 255;
        }
      }
    }

    const aligned = estimateMaskAlignmentAngle(tiltedMask, w, h);
    expect(aligned.reliable).toBe(true);
    expect(aligned.correctionDeg).toBeLessThanOrEqual(-10);
    expect(aligned.correctionDeg).toBeGreaterThanOrEqual(-14);

    // Unsegmented fully opaque image must not report a tilt
    const fullOpaque = new Uint8ClampedArray(w * h).fill(255);
    expect(estimateMaskAlignmentAngle(fullOpaque, w, h)).toMatchObject({
      reliable: false,
      correctionDeg: 0,
    });

    // Centered symmetric square has no reliable principal axis
    const squareMask = new Uint8ClampedArray(w * h);
    for (let y = 40; y < 80; y += 1) {
      for (let x = 40; x < 80; x += 1) {
        squareMask[y * w + x] = 255;
      }
    }
    expect(estimateMaskAlignmentAngle(squareMask, w, h)).toMatchObject({
      reliable: false,
      correctionDeg: 0,
    });
  });
});
