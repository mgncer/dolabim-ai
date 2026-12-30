import { COLOR_PALETTE, type GarmentColorKey } from '../domain/garment.ts';

export type LabColor = readonly [number, number, number];

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function labPivot(t: number): number {
  const delta = 6 / 29;
  return t > delta * delta * delta ? Math.cbrt(t) : t / (3 * delta * delta) + 4 / 29;
}

/** sRGB (0..255) -> CIE L*a*b* (D65 reference white) */
export function rgbToLab(r: number, g: number, b: number): LabColor {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  // sRGB -> XYZ D65
  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;

  const fx = labPivot(x);
  const fy = labPivot(y);
  const fz = labPivot(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaE76(a: LabColor, b: LabColor): number {
  const dL = a[0] - b[0];
  const dA = a[1] - b[1];
  const dB = a[2] - b[2];
  return Math.sqrt(dL * dL + dA * dA + dB * dB);
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

const REFERENCE_KEYS: readonly GarmentColorKey[] = [
  'white',
  'cream',
  'beige',
  'camel',
  'brown',
  'navy',
  'light_blue',
  'indigo',
  'charcoal',
  'grey',
  'black',
  'olive',
  'burgundy',
  'terracotta',
];

const REFERENCE_LABS: ReadonlyArray<{ key: GarmentColorKey; lab: LabColor }> =
  REFERENCE_KEYS.map((key) => {
    const [r, g, b] = COLOR_PALETTE[key].rgb;
    return { key, lab: rgbToLab(r, g, b) };
  });

export function classifyColorLab(r: number, g: number, b: number): GarmentColorKey {
  const lab = rgbToLab(r, g, b);
  let bestKey: GarmentColorKey = 'grey';
  let bestDist = Infinity;

  for (const ref of REFERENCE_LABS) {
    const dist = deltaE76(lab, ref.lab);
    if (dist < bestDist) {
      bestDist = dist;
      bestKey = ref.key;
    }
  }
  return bestKey;
}

export interface DominantColorResult {
  colorKey: GarmentColorKey;
  hex: string;
}

interface ColorBucket {
  count: number;
  sumR: number;
  sumG: number;
  sumB: number;
  key: GarmentColorKey;
}

/**
 * RGBA piksel dizisinden CIE LAB uzayında baskın kıyafet rengini çıkarır.
 * Şeffaf pikselleri (alpha < 180) yoksayar ve yeterli piksel varsa dış %10 kenar payını atlar.
 */
export function extractDominantColorFromRgba(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): DominantColorResult {
  if (width <= 0 || height <= 0 || pixels.length < width * height * 4) {
    return { colorKey: 'grey', hex: COLOR_PALETTE.grey.hex };
  }

  const totalPixels = width * height;
  const stride = Math.max(1, Math.floor(Math.sqrt(totalPixels / 4096)));

  const sampleRegion = (marginRatio: number): Map<GarmentColorKey, ColorBucket> => {
    const buckets = new Map<GarmentColorKey, ColorBucket>();
    const minX = Math.floor(width * marginRatio);
    const maxX = Math.ceil(width * (1 - marginRatio));
    const minY = Math.floor(height * marginRatio);
    const maxY = Math.ceil(height * (1 - marginRatio));

    for (let y = minY; y < maxY; y += stride) {
      for (let x = minX; x < maxX; x += stride) {
        const idx = (y * width + x) * 4;
        const a = pixels[idx + 3];
        if (a < 180) continue;

        const r = pixels[idx];
        const g = pixels[idx + 1];
        const b = pixels[idx + 2];
        const key = classifyColorLab(r, g, b);

        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { count: 0, sumR: 0, sumG: 0, sumB: 0, key };
          buckets.set(key, bucket);
        }
        bucket.count += 1;
        bucket.sumR += r;
        bucket.sumG += g;
        bucket.sumB += b;
      }
    }
    return buckets;
  };

  let buckets = sampleRegion(0.1);
  let totalSampled = 0;
  for (const b of buckets.values()) totalSampled += b.count;

  if (totalSampled < 24) {
    buckets = sampleRegion(0);
    totalSampled = 0;
    for (const b of buckets.values()) totalSampled += b.count;
  }

  if (totalSampled === 0) {
    return { colorKey: 'grey', hex: COLOR_PALETTE.grey.hex };
  }

  const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const top = sorted[0];

  const avgR = top.sumR / top.count;
  const avgG = top.sumG / top.count;
  const avgB = top.sumB / top.count;
  return {
    colorKey: top.key,
    hex: rgbToHex(avgR, avgG, avgB),
  };
}
