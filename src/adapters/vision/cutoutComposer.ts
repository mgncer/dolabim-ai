import type { CropBox, GarmentColorKey } from '../../core/domain/garment.ts';
import { extractDominantColorFromRgba } from '../../core/services/colorClassifier.ts';
import {
  applyMaskToRgba,
  computeRotatedDimensions,
  normalizeCropBox,
} from '../../core/services/maskPostProcessor.ts';

export interface RotatedSourceFrame {
  canvas: HTMLCanvasElement;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface ComposedCutoutResult {
  processedBlob: Blob;
  alphaMaskBlob: Blob;
  aspectRatio: number;
  dominantColor: { colorKey: GarmentColorKey; hex: string };
}

const DEFAULT_MAX_WORK_EDGE = 1280;

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Görsel dosyası yüklenemedi.'));
    };
    img.src = url;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('PNG çıktısı üretilemedi.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function renderRotatedImage(
  blob: Blob,
  rotationDeg = 0,
  maxEdge = DEFAULT_MAX_WORK_EDGE,
): Promise<RotatedSourceFrame> {
  const img = await loadImage(blob);
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;

  const baseScale = Math.min(1, maxEdge / Math.max(natW, natH));
  const scaledW = Math.max(1, Math.round(natW * baseScale));
  const scaledH = Math.max(1, Math.round(natH * baseScale));

  const rotatedDims = computeRotatedDimensions(scaledW, scaledH, rotationDeg);
  const outScale = Math.min(1, maxEdge / Math.max(rotatedDims.width, rotatedDims.height));
  const width = Math.max(1, Math.round(rotatedDims.width * outScale));
  const height = Math.max(1, Math.round(rotatedDims.height * outScale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas bağlamı oluşturulamadı.');

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.drawImage(img, (-scaledW * outScale) / 2, (-scaledH * outScale) / 2, scaledW * outScale, scaledH * outScale);
  ctx.restore();

  const rgba = ctx.getImageData(0, 0, width, height).data;
  return { canvas, rgba: new Uint8ClampedArray(rgba), width, height };
}

export async function encodeGrayscaleMaskPng(
  mask: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Maske PNG Canvas bağlamı oluşturulamadı.');

  const imageData = ctx.createImageData(width, height);
  const dst = imageData.data;
  const total = width * height;
  for (let i = 0; i < total; i += 1) {
    const v = mask[i];
    const o = i * 4;
    dst[o] = v;
    dst[o + 1] = v;
    dst[o + 2] = v;
    dst[o + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvasToPngBlob(canvas);
}

export async function decodeGrayscaleMaskPng(
  blob: Blob,
  expectedWidth: number,
  expectedHeight: number,
): Promise<Uint8ClampedArray | null> {
  try {
    const img = await loadImage(blob);
    if (img.naturalWidth !== expectedWidth || img.naturalHeight !== expectedHeight) {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = expectedWidth;
    canvas.height = expectedHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, expectedWidth, expectedHeight).data;
    const mask = new Uint8ClampedArray(expectedWidth * expectedHeight);
    for (let i = 0; i < mask.length; i += 1) {
      mask[i] = data[i * 4];
    }
    return mask;
  } catch {
    return null;
  }
}

export async function composeFinalCutout(
  sourceFrame: RotatedSourceFrame,
  alphaMask: Uint8ClampedArray,
  cropBox: CropBox,
): Promise<ComposedCutoutResult> {
  const safeCrop = normalizeCropBox(cropBox, sourceFrame.width, sourceFrame.height);
  const maskedRgba = applyMaskToRgba(sourceFrame.rgba, alphaMask);

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = sourceFrame.width;
  fullCanvas.height = sourceFrame.height;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) throw new Error('Çıktı Canvas bağlamı oluşturulamadı.');
  const safeBuffer = new Uint8ClampedArray(maskedRgba.buffer.slice(0) as ArrayBuffer);
  fullCtx.putImageData(
    new ImageData(safeBuffer, sourceFrame.width, sourceFrame.height),
    0,
    0,
  );

  const outCanvas = document.createElement('canvas');
  outCanvas.width = safeCrop.width;
  outCanvas.height = safeCrop.height;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) throw new Error('Kırpılmış Canvas bağlamı oluşturulamadı.');
  outCtx.drawImage(
    fullCanvas,
    safeCrop.x,
    safeCrop.y,
    safeCrop.width,
    safeCrop.height,
    0,
    0,
    safeCrop.width,
    safeCrop.height,
  );

  const outRgba = outCtx.getImageData(0, 0, safeCrop.width, safeCrop.height).data;
  const dominantColor = extractDominantColorFromRgba(outRgba, safeCrop.width, safeCrop.height);

  const [processedBlob, alphaMaskBlob] = await Promise.all([
    canvasToPngBlob(outCanvas),
    encodeGrayscaleMaskPng(alphaMask, sourceFrame.width, sourceFrame.height),
  ]);

  return {
    processedBlob,
    alphaMaskBlob,
    aspectRatio: safeCrop.width / safeCrop.height,
    dominantColor,
  };
}
