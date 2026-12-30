import type { Garment } from '../../core/domain/garment.ts';
import type { OutfitLayer } from '../../core/domain/outfit.ts';
import type { BlobStorePort } from '../../core/ports/repositories.ts';
import {
  computeLayerRenderSize,
  VIRTUAL_CANVAS_HEIGHT,
  VIRTUAL_CANVAS_WIDTH,
} from '../../core/services/canvasLayoutEngine.ts';

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Kombin görseli okunamadı.'));
    };
    img.src = url;
  });
}

function drawSilhouetteGuideOnCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(24, 24, 27, 0.045)';
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
  ctx.lineWidth = 3;

  // Minimalist faceless menswear proportion guide (head/neck/torso/legs)
  const cx = w * 0.5;
  ctx.beginPath();
  ctx.arc(cx, h * 0.095, w * 0.046, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  // Shoulders & torso down to waist/hip
  ctx.moveTo(cx - w * 0.03, h * 0.14);
  ctx.lineTo(cx - w * 0.135, h * 0.185);
  ctx.lineTo(cx - w * 0.175, h * 0.45);
  ctx.lineTo(cx - w * 0.125, h * 0.45);
  ctx.lineTo(cx - w * 0.105, h * 0.27);
  ctx.lineTo(cx - w * 0.09, h * 0.52);
  // Left leg
  ctx.lineTo(cx - w * 0.08, h * 0.89);
  ctx.lineTo(cx - w * 0.015, h * 0.89);
  ctx.lineTo(cx - w * 0.005, h * 0.56);
  ctx.lineTo(cx + w * 0.005, h * 0.56);
  // Right leg
  ctx.lineTo(cx + w * 0.015, h * 0.89);
  ctx.lineTo(cx + w * 0.08, h * 0.89);
  ctx.lineTo(cx + w * 0.09, h * 0.52);
  ctx.lineTo(cx + w * 0.105, h * 0.27);
  ctx.lineTo(cx + w * 0.125, h * 0.45);
  ctx.lineTo(cx + w * 0.175, h * 0.45);
  ctx.lineTo(cx + w * 0.135, h * 0.185);
  ctx.lineTo(cx + w * 0.03, h * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle disclaimer text at bottom when silhouette is included
  ctx.fillStyle = 'rgba(82, 82, 91, 0.72)';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Temsili Oran Rehberi — Sanal Giydirme Değildir', cx, h - 34);
  ctx.restore();
}

export interface ExportOutfitCanvasOptions {
  layers: readonly OutfitLayer[];
  garmentMap: ReadonlyMap<string, Garment>;
  blobStore: BlobStorePort;
  includeSilhouette?: boolean;
  width?: number;
  height?: number;
}

/**
 * Tek saf beyaz (#FFFFFF) tuval üzerinde tüm şeffaf katmanları gerçekçi göreli ölçek ve zIndex sırasıyla çizer
 * ve yüksek çözünürlüklü PNG Blob üretir (filigransız).
 */
export async function renderOutfitCanvasToPng(
  options: ExportOutfitCanvasOptions,
): Promise<Blob> {
  const width = options.width ?? VIRTUAL_CANVAS_WIDTH;
  const height = options.height ?? VIRTUAL_CANVAS_HEIGHT;
  const scaleFactorX = width / VIRTUAL_CANVAS_WIDTH;
  const scaleFactorY = height / VIRTUAL_CANVAS_HEIGHT;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Dışa aktarma için Canvas bağlamı oluşturulamadı.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  if (options.includeSilhouette) {
    drawSilhouetteGuideOnCanvas(ctx, width, height);
  }

  const ordered = [...options.layers].sort((a, b) => a.zIndex - b.zIndex);
  for (const layer of ordered) {
    const garment = options.garmentMap.get(layer.garmentId);
    if (!garment) continue;
    const blobRec = await options.blobStore.get(garment.processedImageBlobId);
    if (!blobRec) continue;

    const img = await loadImageFromBlob(blobRec.data);
    const naturalRatio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : garment.aspectRatio;
    const size = computeLayerRenderSize(garment.category, naturalRatio, layer.scale);

    const drawW = size.widthPx * scaleFactorX;
    const drawH = size.heightPx * scaleFactorY;
    const cx = layer.x * width;
    const cy = layer.y * height;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotationDeg * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Kombin PNG dosyası oluşturulamadı.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}
