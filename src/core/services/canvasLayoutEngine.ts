import type { Garment, GarmentCategory } from '../domain/garment.ts';
import type { OutfitLayer } from '../domain/outfit.ts';

export const VIRTUAL_CANVAS_WIDTH = 1200;
export const VIRTUAL_CANVAS_HEIGHT = 1600;
export const MIN_LAYER_SCALE = 0.4;
export const MAX_LAYER_SCALE = 2.2;

export type LayoutTemplateId = 'vertical_editorial' | 'magazine_flatlay' | 'winter_layered';

export interface LayoutTemplateSpec {
  id: LayoutTemplateId;
  label: string;
  description: string;
}

export const LAYOUT_TEMPLATES: readonly LayoutTemplateSpec[] = [
  {
    id: 'vertical_editorial',
    label: 'Editoryal Dikey',
    description: 'Silüet ekseninde doğal boy oranlarıyla dikey dizilim.',
  },
  {
    id: 'magazine_flatlay',
    label: 'Flat-Lay Dergi',
    description: 'Üst ve alt merkezde, dış giyim ve aksesuar dengeli yanlarda.',
  },
  {
    id: 'winter_layered',
    label: '5+ Katman Kış',
    description: 'Tüm iç ve dış katmanların birbirini örtmeden göründüğü kademeli yerleşim.',
  },
];

export interface CategoryLayoutSpec {
  /** Parça yüksekliğinin tuval yüksekliğine baz oranı (scale = 1.0 iken) */
  baseHeightRatio: number;
  /** Yatay geniş görsellerin (ör. yan duruş ayakkabı/kemer) tuvalden taşmaması için azami genişlik oranı */
  maxWidthRatio: number;
  defaultZIndex: number;
  /** Çizim grubu */
  group: 'coat' | 'jacket' | 'top' | 'bottom' | 'footwear' | 'accessory';
}

export const CATEGORY_LAYOUT_SPECS: Record<GarmentCategory, CategoryLayoutSpec> = {
  outerwear_coat: {
    baseHeightRatio: 0.54,
    maxWidthRatio: 0.48,
    defaultZIndex: 50,
    group: 'coat',
  },
  outerwear_jacket: {
    baseHeightRatio: 0.42,
    maxWidthRatio: 0.44,
    defaultZIndex: 40,
    group: 'jacket',
  },
  top_shirt: {
    baseHeightRatio: 0.36,
    maxWidthRatio: 0.42,
    defaultZIndex: 30,
    group: 'top',
  },
  top_knit: {
    baseHeightRatio: 0.36,
    maxWidthRatio: 0.42,
    defaultZIndex: 32,
    group: 'top',
  },
  top_tshirt: {
    baseHeightRatio: 0.34,
    maxWidthRatio: 0.40,
    defaultZIndex: 28,
    group: 'top',
  },
  bottom_trousers: {
    baseHeightRatio: 0.48,
    maxWidthRatio: 0.34,
    defaultZIndex: 20,
    group: 'bottom',
  },
  bottom_denim: {
    baseHeightRatio: 0.48,
    maxWidthRatio: 0.34,
    defaultZIndex: 20,
    group: 'bottom',
  },
  footwear: {
    baseHeightRatio: 0.17,
    maxWidthRatio: 0.34,
    defaultZIndex: 25,
    group: 'footwear',
  },
  accessory: {
    baseHeightRatio: 0.14,
    maxWidthRatio: 0.24,
    defaultZIndex: 60,
    group: 'accessory',
  },
};

export interface LayerRenderSize {
  widthPx: number;
  heightPx: number;
  widthRatio: number;
  heightRatio: number;
}

export function clampScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(MIN_LAYER_SCALE, Math.min(MAX_LAYER_SCALE, scale));
}

export function wrapRotationDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

export function computeLayerRenderSize(
  category: GarmentCategory,
  aspectRatio: number,
  scale = 1,
): LayerRenderSize {
  const spec = CATEGORY_LAYOUT_SPECS[category];
  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0.1 ? aspectRatio : 0.8;
  const safeScale = clampScale(scale);

  let heightPx = VIRTUAL_CANVAS_HEIGHT * spec.baseHeightRatio;
  let widthPx = heightPx * safeAspect;

  const maxWidthPx = VIRTUAL_CANVAS_WIDTH * spec.maxWidthRatio;
  if (widthPx > maxWidthPx) {
    widthPx = maxWidthPx;
    heightPx = widthPx / safeAspect;
  }

  widthPx *= safeScale;
  heightPx *= safeScale;

  return {
    widthPx,
    heightPx,
    widthRatio: widthPx / VIRTUAL_CANVAS_WIDTH,
    heightRatio: heightPx / VIRTUAL_CANVAS_HEIGHT,
  };
}

export function clampLayerCenter(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(0.06, Math.min(0.94, Number.isFinite(x) ? x : 0.5)),
    y: Math.max(0.06, Math.min(0.94, Number.isFinite(y) ? y : 0.5)),
  };
}

export function normalizeZIndices(layers: readonly OutfitLayer[]): OutfitLayer[] {
  const sorted = [...layers].sort((a, b) => a.zIndex - b.zIndex);
  return sorted.map((layer, idx) => ({ ...layer, zIndex: (idx + 1) * 10 }));
}

export function moveLayerZOrder(
  layers: readonly OutfitLayer[],
  layerId: string,
  action: 'forward' | 'backward' | 'front' | 'back',
): OutfitLayer[] {
  const ordered = [...layers].sort((a, b) => a.zIndex - b.zIndex);
  const idx = ordered.findIndex((l) => l.layerId === layerId);
  if (idx === -1) return [...layers];

  const [item] = ordered.splice(idx, 1);
  if (action === 'front') {
    ordered.push(item);
  } else if (action === 'back') {
    ordered.unshift(item);
  } else if (action === 'forward') {
    ordered.splice(Math.min(ordered.length, idx + 1), 0, item);
  } else {
    ordered.splice(Math.max(0, idx - 1), 0, item);
  }

  return ordered.map((layer, i) => ({ ...layer, zIndex: (i + 1) * 10 }));
}

function makeLayerId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `lyr_${globalThis.crypto.randomUUID()}`;
  }
  return `lyr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createLayerForGarment(
  garment: Garment,
  existingLayers: readonly OutfitLayer[] = [],
): OutfitLayer {
  const spec = CATEGORY_LAYOUT_SPECS[garment.category];
  const sameGroupCount = existingLayers.length;
  const jitterX = (sameGroupCount % 3 - 1) * 0.04;

  const anchorY: Record<CategoryLayoutSpec['group'], number> = {
    coat: 0.36,
    jacket: 0.32,
    top: 0.29,
    bottom: 0.62,
    footwear: 0.87,
    accessory: 0.50,
  };

  const anchorX: Record<CategoryLayoutSpec['group'], number> = {
    coat: 0.72,
    jacket: 0.68,
    top: 0.42,
    bottom: 0.46,
    footwear: 0.52,
    accessory: 0.76,
  };

  return {
    layerId: makeLayerId(),
    garmentId: garment.id,
    x: clampLayerCenter(anchorX[spec.group] + jitterX, anchorY[spec.group]).x,
    y: anchorY[spec.group],
    scale: 1,
    rotationDeg: 0,
    zIndex: spec.defaultZIndex + existingLayers.length,
  };
}

/**
 * Verilen katmanları seçili şablona göre tek beyaz tuvalde gerçekçi oranlarla yerleştirir.
 * Parçalar hiçbir katman birbirini tamamen kapatmayacak şekilde dengeli dağıtılır.
 */
export function applyLayoutTemplate(
  layers: readonly OutfitLayer[],
  garmentMap: ReadonlyMap<string, Garment>,
  template: LayoutTemplateId,
): OutfitLayer[] {
  const coats: OutfitLayer[] = [];
  const jackets: OutfitLayer[] = [];
  const tops: OutfitLayer[] = [];
  const bottoms: OutfitLayer[] = [];
  const shoes: OutfitLayer[] = [];
  const accessories: OutfitLayer[] = [];
  const unmatched: OutfitLayer[] = [];

  for (const layer of layers) {
    const garment = garmentMap.get(layer.garmentId);
    if (!garment) {
      unmatched.push(layer);
      continue;
    }
    const group = CATEGORY_LAYOUT_SPECS[garment.category].group;
    if (group === 'coat') coats.push(layer);
    else if (group === 'jacket') jackets.push(layer);
    else if (group === 'top') tops.push(layer);
    else if (group === 'bottom') bottoms.push(layer);
    else if (group === 'footwear') shoes.push(layer);
    else accessories.push(layer);
  }

  const out: OutfitLayer[] = [];

  if (template === 'vertical_editorial') {
    bottoms.forEach((l, i) =>
      out.push({ ...l, x: 0.5 + i * 0.08, y: 0.62, scale: 0.94, rotationDeg: 0, zIndex: 20 + i }),
    );
    shoes.forEach((l, i) =>
      out.push({ ...l, x: 0.5 + i * 0.14, y: 0.87, scale: 0.92, rotationDeg: 0, zIndex: 25 + i }),
    );
    tops.forEach((l, i) => {
      const offset = tops.length === 1 ? 0 : (i - (tops.length - 1) / 2) * 0.16;
      out.push({ ...l, x: 0.5 + offset, y: 0.27 + i * 0.03, scale: 0.94, rotationDeg: 0, zIndex: 30 + i });
    });
    jackets.forEach((l, i) =>
      out.push({ ...l, x: 0.72 - i * 0.08, y: 0.31, scale: 0.88, rotationDeg: 0, zIndex: 40 + i }),
    );
    coats.forEach((l, i) =>
      out.push({ ...l, x: 0.26 + i * 0.08, y: 0.36, scale: 0.86, rotationDeg: 0, zIndex: 50 + i }),
    );
    accessories.forEach((l, i) =>
      out.push({ ...l, x: 0.78 - i * 0.12, y: 0.68 + i * 0.06, scale: 0.9, rotationDeg: 0, zIndex: 60 + i }),
    );
  } else if (template === 'magazine_flatlay') {
    bottoms.forEach((l, i) =>
      out.push({ ...l, x: 0.46 + i * 0.08, y: 0.65, scale: 0.9, rotationDeg: i === 0 ? -1 : 2, zIndex: 20 + i }),
    );
    tops.forEach((l, i) => {
      const offsetX = tops.length === 1 ? 0.46 : 0.38 + i * 0.16;
      out.push({ ...l, x: offsetX, y: 0.26 + i * 0.02, scale: 0.86, rotationDeg: i % 2 === 0 ? -2 : 2, zIndex: 30 + i });
    });
    coats.forEach((l, i) =>
      out.push({ ...l, x: 0.21 + i * 0.07, y: 0.42, scale: 0.82, rotationDeg: -2, zIndex: 38 + i }),
    );
    jackets.forEach((l, i) =>
      out.push({ ...l, x: 0.76 - i * 0.06, y: 0.30, scale: 0.84, rotationDeg: 2, zIndex: 42 + i }),
    );
    shoes.forEach((l, i) =>
      out.push({ ...l, x: 0.74 - i * 0.12, y: 0.84, scale: 0.92, rotationDeg: -3, zIndex: 50 + i }),
    );
    accessories.forEach((l, i) =>
      out.push({ ...l, x: 0.77 - i * 0.12, y: 0.60 + i * 0.06, scale: 0.88, rotationDeg: 3, zIndex: 60 + i }),
    );
  } else {
    // winter_layered: staggered showcase so 5+ layers (base top, mid knit/shirt, blazer, coat, trousers, shoes, belt) all stay legible
    coats.forEach((l, i) =>
      out.push({ ...l, x: 0.24 + i * 0.08, y: 0.39, scale: 0.92, rotationDeg: 0, zIndex: 15 + i }),
    );
    jackets.forEach((l, i) =>
      out.push({ ...l, x: 0.75 - i * 0.08, y: 0.34, scale: 0.88, rotationDeg: 0, zIndex: 22 + i }),
    );
    bottoms.forEach((l, i) =>
      out.push({ ...l, x: 0.5 + i * 0.08, y: 0.63, scale: 0.9, rotationDeg: 0, zIndex: 25 + i }),
    );
    tops.forEach((l, i) => {
      // Spread inner layers neatly across upper-center without hiding each other
      const count = tops.length;
      const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.18;
      out.push({ ...l, x: 0.5 + spread, y: 0.23 + (i % 2) * 0.06, scale: 0.82, rotationDeg: 0, zIndex: 35 + i });
    });
    shoes.forEach((l, i) =>
      out.push({ ...l, x: 0.52 + i * 0.14, y: 0.88, scale: 0.9, rotationDeg: 0, zIndex: 45 + i }),
    );
    accessories.forEach((l, i) =>
      out.push({ ...l, x: 0.78 - i * 0.12, y: 0.70 + i * 0.06, scale: 0.88, rotationDeg: 0, zIndex: 55 + i }),
    );
  }

  for (const l of unmatched) {
    out.push(l);
  }

  return out.map((layer) => {
    const pos = clampLayerCenter(layer.x, layer.y);
    return {
      ...layer,
      x: pos.x,
      y: pos.y,
      scale: clampScale(layer.scale),
    };
  });
}
