import { describe, expect, it } from 'vitest';
import {
  classifyColorLab,
  extractDominantColorFromRgba,
} from '../../src/core/services/colorClassifier.ts';

function buildSolidRgba(
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): Uint8ClampedArray {
  const arr = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    arr[i * 4] = r;
    arr[i * 4 + 1] = g;
    arr[i * 4 + 2] = b;
    arr[i * 4 + 3] = a;
  }
  return arr;
}

describe('CIE LAB color classifier', () => {
  it('classifies core menswear colors accurately', () => {
    expect(classifyColorLab(248, 248, 246)).toBe('white');
    expect(classifyColorLab(28, 39, 66)).toBe('navy');
    expect(classifyColorLab(182, 136, 86)).toBe('camel');
    expect(classifyColorLab(90, 98, 66)).toBe('olive');
    expect(classifyColorLab(58, 61, 66)).toBe('charcoal');
  });

  it('ignores transparent outer border pixels and detects center garment color', () => {
    const w = 40;
    const h = 40;
    const pixels = buildSolidRgba(w, h, 255, 0, 0, 0); // transparent background
    for (let y = 10; y < 30; y += 1) {
      for (let x = 10; x < 30; x += 1) {
        const idx = (y * w + x) * 4;
        pixels[idx] = 31;
        pixels[idx + 1] = 42;
        pixels[idx + 2] = 68;
        pixels[idx + 3] = 255;
      }
    }

    const result = extractDominantColorFromRgba(pixels, w, h);
    expect(result.colorKey).toBe('navy');
    expect(result.hex).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('falls back safely when image is fully transparent', () => {
    const pixels = buildSolidRgba(20, 20, 0, 0, 0, 0);
    const result = extractDominantColorFromRgba(pixels, 20, 20);
    expect(result.colorKey).toBe('grey');
  });
});
