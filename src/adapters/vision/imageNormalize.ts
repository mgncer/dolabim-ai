import type { GarmentColorKey } from '../../core/domain/garment.ts';
import { extractDominantColorFromRgba } from '../../core/services/colorClassifier.ts';

export interface NormalizedUploadImage {
  originalBlob: Blob;
  processedBlob: Blob;
  previewUrl: string;
  aspectRatio: number;
  suggestedColor: GarmentColorKey;
  suggestedColorHex: string;
  suggestedName: string;
}

const MAX_LONG_EDGE = 1600;

function prettifyFilename(filename: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '');
  const cleaned = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Yeni Kıyafet';
  return cleaned.charAt(0).toLocaleUpperCase('tr-TR') + cleaned.slice(1);
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Görsel okunamadı.'));
    };
    img.src = url;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('PNG çıktısı oluşturulamadı.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
    );
  });
}

/**
 * Yüklenen fotoğrafı orijinalini bozmadan çalışma PNG kopyasına (max 1600px) dönüştürür,
 * en/boy oranını hesaplar ve CIE LAB uzayında baskın renk önerisi çıkarır.
 * (Arka plan silme Faz 2'de yerel ONNX/WASM segmentasyon ile eklenecektir.)
 */
export async function normalizeUploadFile(file: File): Promise<NormalizedUploadImage> {
  const img = await loadImage(file);
  const srcWidth = img.naturalWidth || img.width || 1;
  const srcHeight = img.naturalHeight || img.height || 1;

  const scale = Math.min(1, MAX_LONG_EDGE / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Tarayıcı Canvas bağlamı oluşturulamadı.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Sample color on a smaller canvas for speed
  const sampleScale = Math.min(1, 200 / Math.max(targetWidth, targetHeight));
  const sampleW = Math.max(1, Math.round(targetWidth * sampleScale));
  const sampleH = Math.max(1, Math.round(targetHeight * sampleScale));
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleW;
  sampleCanvas.height = sampleH;
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  let suggestedColor: GarmentColorKey = 'grey';
  let suggestedColorHex = '#8A8D93';
  if (sampleCtx) {
    sampleCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
    const data = sampleCtx.getImageData(0, 0, sampleW, sampleH).data;
    const dominant = extractDominantColorFromRgba(data, sampleW, sampleH);
    suggestedColor = dominant.colorKey;
    suggestedColorHex = dominant.hex;
  }

  const processedBlob = await canvasToPngBlob(canvas);
  const previewUrl = URL.createObjectURL(processedBlob);

  return {
    originalBlob: file,
    processedBlob,
    previewUrl,
    aspectRatio: targetWidth / targetHeight,
    suggestedColor,
    suggestedColorHex,
    suggestedName: prettifyFilename(file.name),
  };
}
