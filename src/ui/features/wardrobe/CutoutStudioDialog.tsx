import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenterVertical,
  Crop,
  Eraser,
  Paintbrush,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  Undo2,
} from 'lucide-react';
import type { CropBox, GarmentCategory, GarmentColorKey } from '../../../core/domain/garment.ts';
import {
  SEGMENTATION_MODEL_ORDER,
  SEGMENTATION_MODELS,
  type SegmentationModelId,
  type SegmentationProgress,
} from '../../../core/ports/segmentationPort.ts';
import {
  applyMaskToRgba,
  computeAlphaBoundingBox,
  estimateMaskAlignmentAngle,
  normalizeCropBox,
  paintBrushStrokeOnMask,
  preserveInteriorDetails,
} from '../../../core/services/maskPostProcessor.ts';
import {
  composeFinalCutout,
  decodeGrayscaleMaskPng,
  renderRotatedImage,
  type RotatedSourceFrame,
} from '../../../adapters/vision/cutoutComposer.ts';
import { getRecommendedModelId, sharedSegmenter } from '../../../adapters/vision/onnxSegmenterAdapter.ts';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';

type StudioMode = 'edit' | 'slider' | 'side_by_side';
type PreviewBg = 'white' | 'dark' | 'checker';
type BrushTool = 'erase' | 'restore';

export interface CutoutSavePayload {
  processedBlob: Blob;
  alphaMaskBlob: Blob;
  rotationDeg: number;
  cropBox: CropBox;
  aspectRatio: number;
  dominantColor: { colorKey: GarmentColorKey; hex: string };
}

interface CutoutStudioDialogProps {
  open: boolean;
  title: string;
  garmentCategory?: GarmentCategory;
  originalBlob: Blob | null;
  initialMaskBlob?: Blob | null;
  initialRotationDeg?: number;
  initialCropBox?: CropBox;
  onClose: () => void;
  onSave: (payload: CutoutSavePayload) => Promise<void>;
}

const MAX_UNDO_STEPS = 20;

interface CropMarginsPct {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

function marginsFromCropBox(crop: CropBox, w: number, h: number): CropMarginsPct {
  if (w <= 0 || h <= 0) return { top: 0, bottom: 0, left: 0, right: 0 };
  return {
    left: Math.max(0, Math.min(45, Math.round((crop.x / w) * 100))),
    top: Math.max(0, Math.min(45, Math.round((crop.y / h) * 100))),
    right: Math.max(0, Math.min(45, Math.round(((w - (crop.x + crop.width)) / w) * 100))),
    bottom: Math.max(0, Math.min(45, Math.round(((h - (crop.y + crop.height)) / h) * 100))),
  };
}

function cropBoxFromMargins(m: CropMarginsPct, w: number, h: number): CropBox {
  const x = Math.round((m.left / 100) * w);
  const y = Math.round((m.top / 100) * h);
  const right = Math.round(((100 - m.right) / 100) * w);
  const bottom = Math.round(((100 - m.bottom) / 100) * h);
  return normalizeCropBox({ x, y, width: right - x, height: bottom - y }, w, h);
}

export const CutoutStudioDialog: React.FC<CutoutStudioDialogProps> = ({
  open,
  title,
  garmentCategory,
  originalBlob,
  initialMaskBlob = null,
  initialRotationDeg = 0,
  initialCropBox,
  onClose,
  onSave,
}) => {
  const editCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeActiveRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const sourceFrameRef = useRef<RotatedSourceFrame | null>(null);
  const rawModelMaskRef = useRef<Uint8ClampedArray | null>(null);
  const activeMaskRef = useRef<Uint8ClampedArray | null>(null);
  const undoStackRef = useRef<Array<{ mask: Uint8ClampedArray; margins: CropMarginsPct }>>([]);
  const redoStackRef = useRef<Array<{ mask: Uint8ClampedArray; margins: CropMarginsPct }>>([]);
  const loadSeqRef = useRef(0);
  const compSeqRef = useRef(0);
  const isOpenRef = useRef(open);
  const modeRef = useRef<StudioMode>('edit');
  const marginsRef = useRef<CropMarginsPct>({ top: 0, bottom: 0, left: 0, right: 0 });

  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<string | null>(null);
  const [processedPreviewUrl, setProcessedPreviewUrl] = useState<string | null>(null);

  const [modelId, setModelId] = useState<SegmentationModelId>(() => getRecommendedModelId());
  const [preserveInterior, setPreserveInterior] = useState(() => garmentCategory !== 'accessory');
  const [mode, setMode] = useState<StudioMode>('edit');
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker');
  const [sliderPos, setSliderPos] = useState(50);

  const [brushTool, setBrushTool] = useState<BrushTool>('erase');
  const [brushRadius, setBrushRadius] = useState(24);
  const [brushSoftness, setBrushSoftness] = useState(0.35);

  const [rotationDeg, setRotationDeg] = useState(initialRotationDeg);
  const [margins, setMargins] = useState<CropMarginsPct>({ top: 0, bottom: 0, left: 0, right: 0 });

  const [progress, setProgress] = useState<SegmentationProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alignNotice, setAlignNotice] = useState<string | null>(null);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);

  isOpenRef.current = open;
  modeRef.current = mode;
  marginsRef.current = margins;

  const safeClose = useCallback(() => {
    if (running || saving) return;
    onClose();
  }, [onClose, running, saving]);

  const revokePreviewUrls = useCallback(() => {
    compSeqRef.current += 1;
    setOriginalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setProcessedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const syncUndoCounts = useCallback(() => {
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    if (!activeMaskRef.current) return;
    undoStackRef.current.push({
      mask: new Uint8ClampedArray(activeMaskRef.current),
      margins: { ...marginsRef.current },
    });
    if (undoStackRef.current.length > MAX_UNDO_STEPS) undoStackRef.current.shift();
    redoStackRef.current = [];
    syncUndoCounts();
  }, [syncUndoCounts]);

  const drawEditCanvas = useCallback(() => {
    const canvas = editCanvasRef.current;
    const frame = sourceFrameRef.current;
    const mask = activeMaskRef.current;
    if (!canvas || !frame || !mask) return;

    if (canvas.width !== frame.width || canvas.height !== frame.height) {
      canvas.width = frame.width;
      canvas.height = frame.height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rgba = applyMaskToRgba(frame.rgba, mask);
    const buffer = rgba.buffer.slice(0) as ArrayBuffer;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buffer), frame.width, frame.height), 0, 0);
  }, []);

  const refreshComparisonUrls = useCallback(async () => {
    const frame = sourceFrameRef.current;
    const mask = activeMaskRef.current;
    if (!frame || !mask) return;
    const seq = ++compSeqRef.current;

    const origBlob = await new Promise<Blob | null>((resolve) =>
      frame.canvas.toBlob((b) => resolve(b), 'image/png'),
    );
    const procCanvas = document.createElement('canvas');
    procCanvas.width = frame.width;
    procCanvas.height = frame.height;
    const pCtx = procCanvas.getContext('2d');
    if (pCtx) {
      const rgba = applyMaskToRgba(frame.rgba, mask);
      const buffer = rgba.buffer.slice(0) as ArrayBuffer;
      pCtx.putImageData(new ImageData(new Uint8ClampedArray(buffer), frame.width, frame.height), 0, 0);
    }
    const procBlob = await new Promise<Blob | null>((resolve) =>
      procCanvas.toBlob((b) => resolve(b), 'image/png'),
    );

    if (!isOpenRef.current || seq !== compSeqRef.current) {
      return;
    }

    if (origBlob) {
      const nextOrig = URL.createObjectURL(origBlob);
      setOriginalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextOrig;
      });
    }
    if (procBlob) {
      const nextProc = URL.createObjectURL(procBlob);
      setProcessedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextProc;
      });
    }
  }, []);

  const loadSourceFrame = useCallback(
    async (rotDeg: number, maskBlobToTry: Blob | null, cropToTry?: CropBox) => {
      if (!originalBlob) return;
      const seq = ++loadSeqRef.current;
      setError(null);
      try {
        const frame = await renderRotatedImage(originalBlob, rotDeg);
        if (!isOpenRef.current || seq !== loadSeqRef.current) return;

        let initialMask: Uint8ClampedArray | null = null;
        if (maskBlobToTry) {
          initialMask = await decodeGrayscaleMaskPng(maskBlobToTry, frame.width, frame.height);
          if (!isOpenRef.current || seq !== loadSeqRef.current) return;
        }
        if (!initialMask) {
          // Initialize from existing alpha channel so pre-cutout transparent PNGs keep their alpha
          initialMask = new Uint8ClampedArray(frame.width * frame.height);
          let hasTransparency = false;
          for (let i = 0; i < initialMask.length; i += 1) {
            const a = frame.rgba[i * 4 + 3];
            initialMask[i] = a;
            if (a < 250) hasTransparency = true;
          }
          if (!hasTransparency) {
            initialMask.fill(255);
          }
        }

        sourceFrameRef.current = frame;
        rawModelMaskRef.current = null;
        activeMaskRef.current = initialMask;
        undoStackRef.current = [];
        redoStackRef.current = [];
        syncUndoCounts();

        setFrameSize({ w: frame.width, h: frame.height });
        if (cropToTry) {
          setMargins(marginsFromCropBox(cropToTry, frame.width, frame.height));
        } else {
          setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
        }

        requestAnimationFrame(() => {
          drawEditCanvas();
        });
        if (modeRef.current !== 'edit') {
          void refreshComparisonUrls();
        }
      } catch (err) {
        if (isOpenRef.current && seq === loadSeqRef.current) {
          setError(err instanceof Error ? err.message : 'Görsel yüklenemedi.');
        }
      }
    },
    [drawEditCanvas, originalBlob, refreshComparisonUrls, syncUndoCounts],
  );

  // Initialize when dialog opens
  useEffect(() => {
    if (!open || !originalBlob) {
      loadSeqRef.current += 1;
      revokePreviewUrls();
      return;
    }
    setRotationDeg(initialRotationDeg);
    setPreserveInterior(garmentCategory !== 'accessory');
    setAlignNotice(null);
    setMode('edit');
    setProgress(null);
    void loadSourceFrame(initialRotationDeg, initialMaskBlob ?? null, initialCropBox);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, originalBlob]);

  // Re-draw canvas whenever switching back to edit mode
  useEffect(() => {
    if (mode === 'edit') {
      requestAnimationFrame(() => drawEditCanvas());
    } else if (open) {
      void refreshComparisonUrls();
    }
  }, [drawEditCanvas, mode, open, refreshComparisonUrls]);

  // Cleanup URLs on unmount
  useEffect(() => {
    return () => {
      loadSeqRef.current += 1;
      revokePreviewUrls();
    };
  }, [revokePreviewUrls]);

  const applyPostProcessAndSync = (rawMask: Uint8ClampedArray, useInteriorProtect: boolean) => {
    const frame = sourceFrameRef.current;
    if (!frame) return;
    const processed = useInteriorProtect
      ? preserveInteriorDetails(rawMask, frame.width, frame.height)
      : new Uint8ClampedArray(rawMask);

    pushUndoSnapshot();
    activeMaskRef.current = processed;
    drawEditCanvas();
    if (modeRef.current !== 'edit') {
      void refreshComparisonUrls();
    }
    const autoCrop = computeAlphaBoundingBox(processed, frame.width, frame.height, {
      padRatio: 0.04,
    });
    setMargins(marginsFromCropBox(autoCrop, frame.width, frame.height));
  };

  const handleRunAutoSegmentation = async () => {
    const frame = sourceFrameRef.current;
    if (!frame || running) return;
    setRunning(true);
    setError(null);
    setAlignNotice(null);
    try {
      const result = await sharedSegmenter.segment(
        {
          rgba: frame.rgba,
          width: frame.width,
          height: frame.height,
          modelId,
        },
        (p) => {
          if (isOpenRef.current) setProgress(p);
        },
      );
      if (!isOpenRef.current || sourceFrameRef.current !== frame) return;
      rawModelMaskRef.current = new Uint8ClampedArray(result.rawMask);
      applyPostProcessAndSync(result.rawMask, preserveInterior);
    } catch (err) {
      if (isOpenRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Arka plan silme işlemi tamamlanamadı. Manuel fırçayla devam edebilirsiniz.',
        );
      }
    } finally {
      if (isOpenRef.current) setRunning(false);
    }
  };

  const handleToggleInterior = (nextValue: boolean) => {
    setPreserveInterior(nextValue);
    if (rawModelMaskRef.current) {
      applyPostProcessAndSync(rawModelMaskRef.current, nextValue);
    }
  };

  const handleRotate = async (nextDeg: number) => {
    if (running || saving) return;
    const wrapped = ((((nextDeg + 180) % 360) + 360) % 360) - 180;
    setRotationDeg(wrapped);
    setAlignNotice(null);
    await loadSourceFrame(wrapped, null);
  };

  const handleAutoAlign = async () => {
    const frame = sourceFrameRef.current;
    const mask = activeMaskRef.current;
    if (!frame || !mask || running || saving) return;

    const estimate = estimateMaskAlignmentAngle(mask, frame.width, frame.height);
    if (!estimate.reliable) {
      setAlignNotice(
        estimate.foregroundRatio > 0.96
          ? 'Eğim tahmini için önce "Arka Planı Otomatik Sil" çalıştırın.'
          : 'Parça simetrik veya zaten dengeli; manuel açı sürgüsüyle ince ayar yapabilirsiniz.',
      );
      return;
    }

    if (Math.abs(estimate.correctionDeg) < 1) {
      setAlignNotice('Parça zaten dikey/yatay eksende hizalı (0° sapma).');
      return;
    }

    const hadSegmentation = rawModelMaskRef.current !== null;
    const nextDeg = ((((rotationDeg + estimate.correctionDeg + 180) % 360) + 360) % 360) - 180;
    setRotationDeg(nextDeg);
    await loadSourceFrame(nextDeg, null);

    if (hadSegmentation) {
      const rotatedFrame = sourceFrameRef.current;
      if (rotatedFrame) {
        setRunning(true);
        setError(null);
        try {
          const result = await sharedSegmenter.segment(
            {
              rgba: rotatedFrame.rgba,
              width: rotatedFrame.width,
              height: rotatedFrame.height,
              modelId,
            },
            (p) => {
              if (isOpenRef.current) setProgress(p);
            },
          );
          if (isOpenRef.current && sourceFrameRef.current === rotatedFrame) {
            rawModelMaskRef.current = new Uint8ClampedArray(result.rawMask);
            applyPostProcessAndSync(result.rawMask, preserveInterior);
          }
        } catch {
          // Keep rotated frame even if re-segmentation fails
        } finally {
          if (isOpenRef.current) setRunning(false);
        }
      }
    } else if (sourceFrameRef.current && activeMaskRef.current) {
      const autoCrop = computeAlphaBoundingBox(
        activeMaskRef.current,
        sourceFrameRef.current.width,
        sourceFrameRef.current.height,
        { padRatio: 0.04 },
      );
      setMargins(
        marginsFromCropBox(
          autoCrop,
          sourceFrameRef.current.width,
          sourceFrameRef.current.height,
        ),
      );
    }

    const sign = estimate.correctionDeg > 0 ? '+' : '';
    setAlignNotice(`Eğim otomatik düzeltildi (${sign}${estimate.correctionDeg}° → toplam ${nextDeg}°).`);
  };

  const handleAutoCrop = () => {
    const frame = sourceFrameRef.current;
    const mask = activeMaskRef.current;
    if (!frame || !mask || running) return;
    pushUndoSnapshot();
    const autoCrop = computeAlphaBoundingBox(mask, frame.width, frame.height, { padRatio: 0.04 });
    setMargins(marginsFromCropBox(autoCrop, frame.width, frame.height));
  };

  const handleResetMask = () => {
    const frame = sourceFrameRef.current;
    const current = activeMaskRef.current;
    if (!frame || !current || running) return;
    pushUndoSnapshot();
    const restored = new Uint8ClampedArray(frame.width * frame.height).fill(255);
    activeMaskRef.current = restored;
    drawEditCanvas();
    if (modeRef.current !== 'edit') void refreshComparisonUrls();
    setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
  };

  const handleUndo = () => {
    if (running) return;
    const prev = undoStackRef.current.pop();
    if (!prev || !activeMaskRef.current) return;
    redoStackRef.current.push({
      mask: new Uint8ClampedArray(activeMaskRef.current),
      margins: { ...marginsRef.current },
    });
    activeMaskRef.current = prev.mask;
    setMargins(prev.margins);
    syncUndoCounts();
    drawEditCanvas();
    if (modeRef.current !== 'edit') void refreshComparisonUrls();
  };

  const handleRedo = () => {
    if (running) return;
    const next = redoStackRef.current.pop();
    if (!next || !activeMaskRef.current) return;
    undoStackRef.current.push({
      mask: new Uint8ClampedArray(activeMaskRef.current),
      margins: { ...marginsRef.current },
    });
    activeMaskRef.current = next.mask;
    setMargins(next.margins);
    syncUndoCounts();
    drawEditCanvas();
    if (modeRef.current !== 'edit') void refreshComparisonUrls();
  };

  const canvasPointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = editCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (running || saving || !activeMaskRef.current || !sourceFrameRef.current) return;
    const pt = canvasPointFromEvent(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pushUndoSnapshot();

    strokeActiveRef.current = true;
    lastPtRef.current = pt;

    const frame = sourceFrameRef.current;
    paintBrushStrokeOnMask(activeMaskRef.current, frame.width, frame.height, {
      x0: pt.x,
      y0: pt.y,
      x1: pt.x,
      y1: pt.y,
      radius: brushRadius,
      softness: brushSoftness,
      mode: brushTool,
    });
    drawEditCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!strokeActiveRef.current || !activeMaskRef.current || !sourceFrameRef.current) return;
    const pt = canvasPointFromEvent(e);
    const prev = lastPtRef.current;
    if (!pt || !prev) return;
    const frame = sourceFrameRef.current;
    paintBrushStrokeOnMask(activeMaskRef.current, frame.width, frame.height, {
      x0: prev.x,
      y0: prev.y,
      x1: pt.x,
      y1: pt.y,
      radius: brushRadius,
      softness: brushSoftness,
      mode: brushTool,
    });
    lastPtRef.current = pt;
    drawEditCanvas();
  };

  const handlePointerUp = () => {
    strokeActiveRef.current = false;
    lastPtRef.current = null;
  };

  const handleSave = async () => {
    const frame = sourceFrameRef.current;
    const mask = activeMaskRef.current;
    if (!frame || !mask) return;

    setSaving(true);
    setError(null);
    try {
      const cropBox = cropBoxFromMargins(margins, frame.width, frame.height);
      const composed = await composeFinalCutout(frame, mask, cropBox);
      await onSave({
        processedBlob: composed.processedBlob,
        alphaMaskBlob: composed.alphaMaskBlob,
        rotationDeg,
        cropBox,
        aspectRatio: composed.aspectRatio,
        dominantColor: composed.dominantColor,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Görsel kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const bgClass =
    previewBg === 'dark'
      ? 'bg-[var(--bg-contrast-check)]'
      : previewBg === 'checker'
        ? 'checkerboard-bg'
        : 'bg-white border border-[var(--border-hairline)]';

  return (
    <EditorialDialog
      open={open}
      title="Kesim Stüdyosu"
      subtitle={`${title} · Cihaz içi arka plan silme ve Sil/Geri Getir maske fırçası`}
      onClose={safeClose}
      maxWidthClass="max-w-5xl"
      lightDismiss={false}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-[var(--ink-muted)]">
            {frameSize.w > 0 ? `${frameSize.w}×${frameSize.h} px · ${rotationDeg}° döndürme` : 'Görsel hazırlanıyor...'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={safeClose}
              disabled={running || saving}
              className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-50"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={running || saving || !frameSize.w}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Kaydediliyor...' : 'Kesimi Kaydet'}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {error && (
          <div role="alert" className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-3.5 py-2.5 text-sm text-[#8B2626]">
            {error}
          </div>
        )}

        {/* Üst Model & Otomatik Silme Çubuğu */}
        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3.5 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="seg-model-select">
                Arka plan silme kalitesi
              </label>
              <select
                id="seg-model-select"
                value={modelId}
                disabled={running}
                onChange={(e) => setModelId(e.target.value as SegmentationModelId)}
                className="min-h-11 flex-1 sm:flex-none rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs sm:text-sm text-[var(--ink-primary)]"
              >
                {SEGMENTATION_MODEL_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {SEGMENTATION_MODELS[id].label} ({SEGMENTATION_MODELS[id].shortLabel})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={running || !frameSize.w}
              onClick={() => void handleRunAutoSegmentation()}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs sm:text-sm font-medium text-white hover:opacity-92 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {running ? 'İşleniyor...' : 'Arka Planı Otomatik Sil'}
            </button>
          </div>

          {/* İç Detay Koruma Anahtarı ve Kemer/Çanta İpucu */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-white px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--ink-primary)]">
                İç Detay Koruma{' '}
                <span className="font-normal text-[var(--ink-muted)]">
                  ({preserveInterior ? 'Açık' : 'Kapalı'})
                </span>
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                Beyaz tişört, düğme ve açık desenler için <strong>açık</strong>; kemer, çanta sapı veya kol altı gibi kasıtlı iç boşluklar için <strong>kapalı</strong> tutun.
              </p>
            </div>
            <div className="flex items-center min-h-11">
              <button
                type="button"
                role="switch"
                aria-checked={preserveInterior}
                aria-label="İç detay koruma"
                disabled={running}
                onClick={() => handleToggleInterior(!preserveInterior)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                  preserveInterior ? 'bg-[var(--accent-primary)]' : 'bg-[#D6D3CB]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    preserveInterior ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          {progress && (
            <div className="flex flex-col gap-1.5" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)] tabular-nums">
                <span>{progress.message}</span>
                <span>{progress.percent}%</span>
              </div>
              <progress
                value={progress.percent}
                max={100}
                className="w-full h-1.5 rounded-full overflow-hidden accent-[var(--accent-primary)]"
              />
            </div>
          )}
        </section>

        {/* Görünüm & Zemin Seçici */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] p-0.5 bg-[var(--bg-canvas-editorial)]" role="tablist" aria-label="Çalışma modu">
            {(
              [
                ['edit', 'Fırça & Düzenle'],
                ['slider', 'Perde Karşılaştır'],
                ['side_by_side', 'Yan Yana'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={mode === k}
                onClick={() => setMode(k)}
                className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                  mode === k
                    ? 'bg-white text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] p-0.5 bg-[var(--bg-canvas-editorial)]" role="group" aria-label="Kontrol zemini">
            {(
              [
                ['white', 'Beyaz'],
                ['dark', 'Koyu'],
                ['checker', 'Dama'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={previewBg === k}
                onClick={() => setPreviewBg(k)}
                className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                  previewBg === k
                    ? 'bg-white text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Ana Çalışma Alanı */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8">
            {mode === 'edit' && (
              <div className={`relative w-full min-h-[300px] sm:min-h-[380px] max-h-[54dvh] rounded-xl overflow-hidden flex items-center justify-center p-2 ${bgClass}`}>
                <div
                  className="relative inline-flex max-w-full max-h-[50dvh]"
                  style={
                    frameSize.w > 0 && frameSize.h > 0
                      ? { aspectRatio: `${frameSize.w} / ${frameSize.h}` }
                      : undefined
                  }
                >
                  <canvas
                    ref={editCanvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={{ touchAction: 'none' }}
                    aria-label="Maske düzenleme tuvali"
                    className="w-full h-full max-w-full max-h-[50dvh] cursor-crosshair block"
                  />
                  {/* Kırpma çerçevesi önizlemesi — doğrudan canvas sınırına hizalı */}
                  {(margins.top > 0 || margins.bottom > 0 || margins.left > 0 || margins.right > 0) && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute border-2 border-dashed border-[var(--accent-warm)]"
                      style={{
                        top: `${margins.top}%`,
                        bottom: `${margins.bottom}%`,
                        left: `${margins.left}%`,
                        right: `${margins.right}%`,
                      }}
                    />
                  )}
                </div>
              </div>
            )}

            {mode === 'slider' && (
              <div className="flex flex-col gap-2">
                <div className={`relative w-full aspect-[4/4] max-h-[52dvh] rounded-xl overflow-hidden flex items-center justify-center ${bgClass}`}>
                  {processedPreviewUrl && (
                    <img
                      src={processedPreviewUrl}
                      alt="İşlenmiş görsel"
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                  )}
                  {originalPreviewUrl && (
                    <div
                      className="absolute inset-0 overflow-hidden pointer-events-none"
                      style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                    >
                      <img
                        src={originalPreviewUrl}
                        alt="Orijinal görsel"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--accent-primary)] shadow"
                    style={{ left: `${sliderPos}%` }}
                  />
                  <span className="pointer-events-none absolute top-2 left-2 rounded bg-black/65 px-2 py-0.5 text-[11px] text-white">
                    Orijinal
                  </span>
                  <span className="pointer-events-none absolute top-2 right-2 rounded bg-black/65 px-2 py-0.5 text-[11px] text-white">
                    İşlenmiş
                  </span>
                </div>
                <label className="flex items-center gap-3 text-xs text-[var(--ink-secondary)]">
                  <span className="shrink-0">Karşılaştırma</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderPos}
                    onChange={(e) => setSliderPos(Number(e.target.value))}
                    className="flex-1 accent-[var(--accent-primary)]"
                    aria-label="Orijinal ve işlenmiş karşılaştırma sürgüsü"
                  />
                  <span className="w-10 text-right tabular-nums">{sliderPos}%</span>
                </label>
              </div>
            )}

            {mode === 'side_by_side' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <figure className="flex flex-col gap-1.5">
                  <div className={`aspect-[3/4] max-h-[46dvh] rounded-xl overflow-hidden flex items-center justify-center p-2 ${bgClass}`}>
                    {originalPreviewUrl && (
                      <img src={originalPreviewUrl} alt="Orijinal" className="max-w-full max-h-full object-contain" />
                    )}
                  </div>
                  <figcaption className="text-center text-xs text-[var(--ink-muted)]">Orijinal Fotoğraf</figcaption>
                </figure>
                <figure className="flex flex-col gap-1.5">
                  <div className={`aspect-[3/4] max-h-[46dvh] rounded-xl overflow-hidden flex items-center justify-center p-2 ${bgClass}`}>
                    {processedPreviewUrl && (
                      <img src={processedPreviewUrl} alt="İşlenmiş şeffaf PNG" className="max-w-full max-h-full object-contain" />
                    )}
                  </div>
                  <figcaption className="text-center text-xs text-[var(--ink-muted)]">İşlenmiş (Şeffaf PNG)</figcaption>
                </figure>
              </div>
            )}
          </div>

          {/* Sağ Araç Paneli */}
          <aside className="lg:col-span-4 flex flex-col gap-4">
            {/* Fırça Kontrolleri */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Maske Fırçası
                </h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={undoCount === 0}
                    aria-label="Geri al"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-35"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoCount === 0}
                    aria-label="İleri al"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-35"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBrushTool('erase');
                    setMode('edit');
                  }}
                  aria-pressed={brushTool === 'erase'}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    brushTool === 'erase'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : 'border-[var(--border-hairline)] bg-white text-[var(--ink-primary)]'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Sil
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrushTool('restore');
                    setMode('edit');
                  }}
                  aria-pressed={brushTool === 'restore'}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    brushTool === 'restore'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : 'border-[var(--border-hairline)] bg-white text-[var(--ink-primary)]'
                  }`}
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  Geri Getir
                </button>
              </div>

              <label className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                <span className="flex justify-between">
                  <span>Fırça Boyutu</span>
                  <span className="tabular-nums">{brushRadius} px</span>
                </span>
                <input
                  type="range"
                  min={8}
                  max={80}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="accent-[var(--accent-primary)]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                <span className="flex justify-between">
                  <span>Kenar Yumuşaklığı</span>
                  <span className="tabular-nums">{Math.round(brushSoftness * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(brushSoftness * 100)}
                  onChange={(e) => setBrushSoftness(Number(e.target.value) / 100)}
                  className="accent-[var(--accent-primary)]"
                />
              </label>

              <button
                type="button"
                disabled={running || saving}
                onClick={handleResetMask}
                className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
              >
                Maskeyi Sıfırla (Tam Orijinal)
              </button>
            </div>

            {/* Döndürme ve Kırpma */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-3.5 flex flex-col gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                Döndürme &amp; Kırpma
              </h2>

              <button
                type="button"
                disabled={running || saving || !frameSize.w}
                onClick={() => void handleAutoAlign()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[#D4C3A8] bg-[#FBF6EE] px-3 text-xs font-medium text-[#5B4323] hover:bg-[#F5EBD9] cursor-pointer disabled:opacity-40"
              >
                <AlignCenterVertical className="h-3.5 w-3.5" />
                Otomatik Hizala (Eğim Düzelt)
              </button>

              {alignNotice && (
                <p role="status" className="text-[11px] leading-snug text-[var(--accent-warm)]">
                  {alignNotice}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={running || saving}
                  onClick={() => void handleRotate(rotationDeg - 90)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  90° Sola
                </button>
                <button
                  type="button"
                  disabled={running || saving}
                  onClick={() => void handleRotate(rotationDeg + 90)}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  90° Sağa
                </button>
              </div>

              <label className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                <span className="flex justify-between">
                  <span>Açı Ayarı</span>
                  <span className="tabular-nums">{rotationDeg}°</span>
                </span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  disabled={running || saving}
                  value={rotationDeg}
                  onChange={(e) => void handleRotate(Number(e.target.value))}
                  className="accent-[var(--accent-primary)] disabled:opacity-40"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={running || saving}
                  onClick={handleAutoCrop}
                  className="inline-flex flex-1 min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
                >
                  <Scissors className="h-3.5 w-3.5" />
                  Otomatik Kırp
                </button>
                <button
                  type="button"
                  disabled={running || saving}
                  onClick={() => setMargins({ top: 0, bottom: 0, left: 0, right: 0 })}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 text-xs text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
                >
                  <Crop className="h-3.5 w-3.5" />
                  Sıfırla
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--ink-muted)]">
                {(
                  [
                    ['top', 'Üst'],
                    ['bottom', 'Alt'],
                    ['left', 'Sol'],
                    ['right', 'Sağ'],
                  ] as const
                ).map(([edge, label]) => (
                  <label key={edge} className="flex flex-col gap-0.5">
                    <span className="flex justify-between">
                      <span>{label}</span>
                      <span className="tabular-nums">%{margins[edge]}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={margins[edge]}
                      onChange={(e) =>
                        setMargins((prev) => ({ ...prev, [edge]: Number(e.target.value) }))
                      }
                      className="accent-[var(--accent-primary)]"
                    />
                  </label>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
              Not: Yalnızca seçilen piksellerin saydamlığı değişir; katlanmış veya görünmeyen kısımlar uydurulmaz. Orijinal fotoğrafınız cihaz hafızasında değişmeden korunur.
            </p>
          </aside>
        </div>
      </div>
    </EditorialDialog>
  );
};
