import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import {
  applyLayoutTemplate,
  computeLayerRenderSize,
  createLayerForGarment,
  moveLayerZOrder,
  VIRTUAL_CANVAS_HEIGHT,
  wrapRotationDeg,
} from '../../src/core/services/canvasLayoutEngine.ts';

function makeGarment(id: string, category: Parameters<typeof createGarment>[0]['category'], aspectRatio = 0.75) {
  return createGarment({
    id,
    name: `Parça ${id}`,
    category,
    primaryColor: 'navy',
    aspectRatio,
    originalImageBlobId: `o_${id}`,
    processedImageBlobId: `p_${id}`,
  });
}

describe('canvasLayoutEngine', () => {
  it('enforces realistic relative vertical scale (coat > jacket > top > footwear > accessory)', () => {
    const coat = computeLayerRenderSize('outerwear_coat', 0.6, 1);
    const jacket = computeLayerRenderSize('outerwear_jacket', 0.78, 1);
    const tshirt = computeLayerRenderSize('top_tshirt', 0.85, 1);
    const trousers = computeLayerRenderSize('bottom_trousers', 0.45, 1);
    const shoes = computeLayerRenderSize('footwear', 1.7, 1);
    const belt = computeLayerRenderSize('accessory', 1.15, 1);

    expect(coat.heightPx).toBeGreaterThan(jacket.heightPx);
    expect(jacket.heightPx).toBeGreaterThan(tshirt.heightPx);
    expect(trousers.heightPx).toBeGreaterThan(tshirt.heightPx);
    expect(tshirt.heightPx).toBeGreaterThan(shoes.heightPx);
    expect(shoes.heightPx).toBeGreaterThan(belt.heightPx);
    expect(coat.heightPx).toBeCloseTo(VIRTUAL_CANVAS_HEIGHT * 0.54, 1);
  });

  it('positions 5+ layers within normalized canvas bounds across all 3 templates', () => {
    const items = [
      makeGarment('coat', 'outerwear_coat', 0.6),
      makeGarment('jacket', 'outerwear_jacket', 0.78),
      makeGarment('tee', 'top_tshirt', 1.1),
      makeGarment('knit', 'top_knit', 1.0),
      makeGarment('chino', 'bottom_trousers', 0.45),
      makeGarment('shoes', 'footwear', 1.8),
      makeGarment('belt', 'accessory', 1.1),
    ];
    const map = new Map(items.map((g) => [g.id, g]));
    const baseLayers = items.map((g, idx) => createLayerForGarment(g, items.slice(0, idx).map((x) => createLayerForGarment(x))));

    for (const tpl of ['vertical_editorial', 'magazine_flatlay', 'winter_layered'] as const) {
      const laid = applyLayoutTemplate(baseLayers, map, tpl);
      expect(laid).toHaveLength(7);
      for (const l of laid) {
        expect(l.x).toBeGreaterThanOrEqual(0.06);
        expect(l.x).toBeLessThanOrEqual(0.94);
        expect(l.y).toBeGreaterThanOrEqual(0.06);
        expect(l.y).toBeLessThanOrEqual(0.94);
      }
      // Coat and jacket should not occupy the exact same center point in layered view
      const coatL = laid.find((l) => l.garmentId === 'coat')!;
      const jacketL = laid.find((l) => l.garmentId === 'jacket')!;
      expect(Math.abs(coatL.x - jacketL.x)).toBeGreaterThan(0.2);
    }
  });

  it('reorders layer zIndex cleanly and wraps negative rotation angles', () => {
    const layers = [
      { layerId: 'a', garmentId: '1', x: 0.5, y: 0.5, scale: 1, rotationDeg: 0, zIndex: 10 },
      { layerId: 'b', garmentId: '2', x: 0.5, y: 0.5, scale: 1, rotationDeg: 0, zIndex: 20 },
      { layerId: 'c', garmentId: '3', x: 0.5, y: 0.5, scale: 1, rotationDeg: 0, zIndex: 30 },
    ];
    const movedFront = moveLayerZOrder(layers, 'a', 'front');
    expect(movedFront.map((l) => l.layerId)).toEqual(['b', 'c', 'a']);

    const movedBack = moveLayerZOrder(movedFront, 'a', 'back');
    expect(movedBack.map((l) => l.layerId)).toEqual(['a', 'b', 'c']);

    expect(wrapRotationDeg(-270)).toBe(90);
    expect(wrapRotationDeg(270)).toBe(-90);
  });
});
