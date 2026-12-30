import type { CropBox } from '../domain/garment.ts';

export interface InteriorPreserveOptions {
  /** Dış arka plan flood-fill eşiği (alpha < bgThreshold olan kenar pikselleri arka plan sayılır) */
  bgThreshold?: number;
  /** Ana parçadan kopuk olup temizlenecek çok küçük gürültü adalarının maksimum alan oranı */
  minSpeckRatio?: number;
}

export interface AutoCropOptions {
  alphaThreshold?: number;
  padRatio?: number;
}

export interface MaskBrushStroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  radius: number;
  /** 0: sert keskin fırça, 1: yumuşak geçişli fırça */
  softness: number;
  mode: 'erase' | 'restore';
}

export interface InteriorPreserveResult {
  mask: Uint8ClampedArray;
  interiorRecoveredPixels: number;
  removedSpeckPixels: number;
}

/**
 * Beyaz kıyafet, parlak kumaş, düğme ve iç desen koruma son işlemesi.
 * 4 kenardan başlayan dış 4-bağlı BFS ile yalnızca gerçekten dış arka plana ulaşan
 * şeffaf bölgeleri siler; kıyafet konturu içinde kalan kapalı boşlukları opak tutar.
 * Ayrıca dışarıdaki çok küçük kopuk gürültü adalarını temizler (çift ayakkabı gibi
 * anlamlı büyüklükteki ayrı parçaları korur).
 */
export function preserveInteriorDetailsWithStats(
  alphaMask: Uint8ClampedArray,
  width: number,
  height: number,
  options: InteriorPreserveOptions = {},
): InteriorPreserveResult {
  const total = width * height;
  if (width <= 0 || height <= 0 || alphaMask.length !== total) {
    return {
      mask: new Uint8ClampedArray(alphaMask),
      interiorRecoveredPixels: 0,
      removedSpeckPixels: 0,
    };
  }

  const bgThreshold = options.bgThreshold ?? 96;
  const minSpeckRatio = options.minSpeckRatio ?? 0.003;
  const minSpeckPixels = Math.max(8, Math.floor(total * minSpeckRatio));

  const out = new Uint8ClampedArray(alphaMask);
  // 1) Mark exterior background pixels via 4-connected BFS from all 4 image edges
  const exteriorBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const idx = y * width + x;
    if (exteriorBg[idx] === 1) return;
    if (out[idx] < bgThreshold) {
      exteriorBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x += 1) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) {
      const ni = idx - 1;
      if (exteriorBg[ni] === 0 && out[ni] < bgThreshold) {
        exteriorBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (x + 1 < width) {
      const ni = idx + 1;
      if (exteriorBg[ni] === 0 && out[ni] < bgThreshold) {
        exteriorBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (y > 0) {
      const ni = idx - width;
      if (exteriorBg[ni] === 0 && out[ni] < bgThreshold) {
        exteriorBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (y + 1 < height) {
      const ni = idx + width;
      if (exteriorBg[ni] === 0 && out[ni] < bgThreshold) {
        exteriorBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
  }

  // 2) Clear exterior bg strictly to 0; recover enclosed interior holes (white fabric/buttons) to 255
  let interiorRecoveredPixels = 0;
  for (let i = 0; i < total; i += 1) {
    if (exteriorBg[i] === 1) {
      out[i] = 0;
    } else if (out[i] < bgThreshold) {
      out[i] = 255;
      interiorRecoveredPixels += 1;
    }
  }

  // 3) Remove tiny disconnected floating noise islands outside the main garment
  //    while preserving multi-piece garments (e.g. pair of shoes > minSpeckPixels)
  const visitedFg = new Uint8Array(total);
  const compQueue = new Int32Array(total);
  let removedSpeckPixels = 0;

  for (let start = 0; start < total; start += 1) {
    if (visitedFg[start] === 1 || out[start] === 0) continue;
    let cHead = 0;
    let cTail = 0;
    visitedFg[start] = 1;
    compQueue[cTail++] = start;

    while (cHead < cTail) {
      const idx = compQueue[cHead++];
      const x = idx % width;
      const y = (idx - x) / width;

      if (x > 0) {
        const ni = idx - 1;
        if (visitedFg[ni] === 0 && out[ni] > 0) {
          visitedFg[ni] = 1;
          compQueue[cTail++] = ni;
        }
      }
      if (x + 1 < width) {
        const ni = idx + 1;
        if (visitedFg[ni] === 0 && out[ni] > 0) {
          visitedFg[ni] = 1;
          compQueue[cTail++] = ni;
        }
      }
      if (y > 0) {
        const ni = idx - width;
        if (visitedFg[ni] === 0 && out[ni] > 0) {
          visitedFg[ni] = 1;
          compQueue[cTail++] = ni;
        }
      }
      if (y + 1 < height) {
        const ni = idx + width;
        if (visitedFg[ni] === 0 && out[ni] > 0) {
          visitedFg[ni] = 1;
          compQueue[cTail++] = ni;
        }
      }
    }

    if (cTail < minSpeckPixels) {
      for (let k = 0; k < cTail; k += 1) {
        out[compQueue[k]] = 0;
      }
      removedSpeckPixels += cTail;
    }
  }

  // 4) Gentle 1px edge smoothing along exterior boundary transitions (preserves sharp crispness)
  const smoothed = new Uint8ClampedArray(out);
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const i = row + x;
      const a = out[i];
      if (a > 0 && a < 255) {
        const avg =
          (a * 4 + out[i - 1] + out[i + 1] + out[i - width] + out[i + width]) / 8;
        smoothed[i] = Math.round(avg);
      }
    }
  }

  return { mask: smoothed, interiorRecoveredPixels, removedSpeckPixels };
}

export function preserveInteriorDetails(
  alphaMask: Uint8ClampedArray,
  width: number,
  height: number,
  options: InteriorPreserveOptions = {},
): Uint8ClampedArray {
  return preserveInteriorDetailsWithStats(alphaMask, width, height, options).mask;
}

/**
 * Şeffaf olmayan piksellerin en dar sınır kutusunu hesaplar ve %4 (varsayılan) güvenli kenar payı ekler.
 */
export function computeAlphaBoundingBox(
  alphaMask: Uint8ClampedArray,
  width: number,
  height: number,
  options: AutoCropOptions = {},
): CropBox {
  if (width <= 0 || height <= 0 || alphaMask.length !== width * height) {
    return { x: 0, y: 0, width: Math.max(0, width), height: Math.max(0, height) };
  }

  const threshold = options.alphaThreshold ?? 20;
  const padRatio = options.padRatio ?? 0.04;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (alphaMask[row + x] >= threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height };
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const padX = Math.round(boxW * padRatio);
  const padY = Math.round(boxH * padRatio);

  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - padY);
  const right = Math.min(width, maxX + 1 + padX);
  const bottom = Math.min(height, maxY + 1 + padY);

  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}

/**
 * Orijinal RGB piksellerine dokunmadan yalnızca alfa maskesini uygular.
 * Katlanmış veya görünmeyen kısımlar uydurulmaz.
 */
export function applyMaskToRgba(
  sourceRgba: Uint8ClampedArray,
  alphaMask: Uint8ClampedArray,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(sourceRgba.length);
  const pixelCount = Math.min(alphaMask.length, Math.floor(sourceRgba.length / 4));
  for (let i = 0; i < pixelCount; i += 1) {
    const o = i * 4;
    out[o] = sourceRgba[o];
    out[o + 1] = sourceRgba[o + 1];
    out[o + 2] = sourceRgba[o + 2];
    const srcAlpha = sourceRgba[o + 3] / 255;
    out[o + 3] = Math.round(alphaMask[i] * srcAlpha);
  }
  return out;
}

/**
 * Tahribatsız Sil (erase) / Geri Getir (restore) fırça darbesini doğrudan alfa maskesi üzerinde işler.
 */
export function paintBrushStrokeOnMask(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
  stroke: MaskBrushStroke,
): void {
  const radius = Math.max(1, stroke.radius);
  const softness = Math.max(0, Math.min(1, stroke.softness));
  const innerRadius = radius * (1 - softness * 0.85);
  const targetAlpha = stroke.mode === 'restore' ? 255 : 0;

  const dx = stroke.x1 - stroke.x0;
  const dy = stroke.y1 - stroke.y0;
  const dist = Math.hypot(dx, dy);
  const stepSize = Math.max(1, radius * 0.25);
  const steps = Math.max(1, Math.ceil(dist / stepSize));

  const rCeil = Math.ceil(radius);
  for (let s = 0; s <= steps; s += 1) {
    const t = s / steps;
    const cx = stroke.x0 + dx * t;
    const cy = stroke.y0 + dy * t;

    const minX = Math.max(0, Math.floor(cx - rCeil));
    const maxX = Math.min(width - 1, Math.ceil(cx + rCeil));
    const minY = Math.max(0, Math.floor(cy - rCeil));
    const maxY = Math.min(height - 1, Math.ceil(cy + rCeil));

    for (let y = minY; y <= maxY; y += 1) {
      const py = y - cy;
      const row = y * width;
      for (let x = minX; x <= maxX; x += 1) {
        const px = x - cx;
        const d = Math.hypot(px, py);
        if (d > radius) continue;

        let strength = 1;
        if (d > innerRadius) {
          strength = 1 - (d - innerRadius) / Math.max(0.001, radius - innerRadius);
          strength = strength * strength; // smooth quadratic falloff
        }

        const idx = row + x;
        const current = mask[idx];
        if (stroke.mode === 'erase') {
          const next = Math.round(current * (1 - strength) + targetAlpha * strength);
          if (next < current) mask[idx] = next;
        } else {
          const next = Math.round(current * (1 - strength) + targetAlpha * strength);
          if (next > current) mask[idx] = next;
        }
      }
    }
  }
}

export function computeRotatedDimensions(
  width: number,
  height: number,
  rotationDeg: number,
): { width: number; height: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: Math.max(1, Math.round(width * cos + height * sin)),
    height: Math.max(1, Math.round(width * sin + height * cos)),
  };
}

export function normalizeCropBox(crop: CropBox, width: number, height: number): CropBox {
  const x = Math.max(0, Math.min(width - 1, Math.round(crop.x)));
  const y = Math.max(0, Math.min(height - 1, Math.round(crop.y)));
  const maxW = Math.max(1, width - x);
  const maxH = Math.max(1, height - y);
  return {
    x,
    y,
    width: Math.max(1, Math.min(maxW, Math.round(crop.width))),
    height: Math.max(1, Math.min(maxH, Math.round(crop.height))),
  };
}

export interface MaskAlignmentEstimate {
  /** En yakın dikey/yatay eksene hizalamak için önerilen saat yönü döndürme açısı (-45..45°) */
  correctionDeg: number;
  /** Hesaplamada kullanılan opak piksel oranı (0..1) */
  foregroundRatio: number;
  /** Yeterli yönelim (anizotropi) bulunup bulunmadığı */
  reliable: boolean;
}

/**
 * Alfa maskesindeki kıyafetin 2. merkezi momentlerini (PCA ana eksenini) kullanarak
 * fotoğraf eğimini tahmin eder ve en yakın dikey/yatay eksene hizalama açısını döndürür.
 * Tamamen opak (arka planı silinmemiş) veya dairesel/simetrik şekillerde 0° döner.
 */
export function estimateMaskAlignmentAngle(
  alphaMask: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 40,
): MaskAlignmentEstimate {
  const total = width * height;
  if (width <= 2 || height <= 2 || alphaMask.length !== total) {
    return { correctionDeg: 0, foregroundRatio: 0, reliable: false };
  }

  let count = 0;
  let sumX = 0;
  let sumY = 0;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (alphaMask[row + x] >= alphaThreshold) {
        count += 1;
        sumX += x;
        sumY += y;
      }
    }
  }

  const foregroundRatio = count / total;
  // Require meaningful cutout (not empty and not an unsegmented full-frame opaque rectangle)
  if (count < 24 || foregroundRatio > 0.96) {
    return { correctionDeg: 0, foregroundRatio, reliable: false };
  }

  const cx = sumX / count;
  const cy = sumY / count;

  let mu20 = 0;
  let mu02 = 0;
  let mu11 = 0;

  for (let y = 0; y < height; y += 1) {
    const dy = y - cy;
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (alphaMask[row + x] >= alphaThreshold) {
        const dx = x - cx;
        mu20 += dx * dx;
        mu02 += dy * dy;
        mu11 += dx * dy;
      }
    }
  }

  const trace = mu20 + mu02;
  if (trace <= 0) {
    return { correctionDeg: 0, foregroundRatio, reliable: false };
  }

  const diff = mu20 - mu02;
  const spread = Math.hypot(diff, 2 * mu11);
  const anisotropy = spread / trace;
  if (anisotropy < 0.08) {
    // Near-circular or square silhouette has no reliable principal tilt axis
    return { correctionDeg: 0, foregroundRatio, reliable: false };
  }

  const thetaDeg = (0.5 * Math.atan2(2 * mu11, diff) * 180) / Math.PI;
  const nearestAxis = Math.round(thetaDeg / 90) * 90;
  const rawCorrection = nearestAxis - thetaDeg;
  const clamped = Math.max(-45, Math.min(45, Math.round(rawCorrection)));

  return {
    correctionDeg: clamped,
    foregroundRatio,
    reliable: true,
  };
}
