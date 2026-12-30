import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Scissors, Sparkles, Trash2, Upload } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  COLOR_ORDER,
  COLOR_PALETTE,
  CORE_SCENARIOS,
  FIT_LABELS,
  formatScenarioLabel,
  SEASON_LABELS,
  SEASON_ORDER,
  type CropBox,
  type FitType,
  type GarmentCategory,
  type GarmentColorKey,
  type ScenarioTag,
  type SeasonTag,
} from '../../../core/domain/garment.ts';
import type { SegmentationProgress } from '../../../core/ports/segmentationPort.ts';
import {
  computeAlphaBoundingBox,
  preserveInteriorDetails,
} from '../../../core/services/maskPostProcessor.ts';
import {
  composeFinalCutout,
  renderRotatedImage,
} from '../../../adapters/vision/cutoutComposer.ts';
import { normalizeUploadFile } from '../../../adapters/vision/imageNormalize.ts';
import { getRecommendedModelId, sharedSegmenter } from '../../../adapters/vision/onnxSegmenterAdapter.ts';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import type { AddGarmentBundle } from '../../state/useWardrobeStore.ts';

const CutoutStudioDialog = lazy(() =>
  import('./CutoutStudioDialog.tsx').then((m) => ({ default: m.CutoutStudioDialog })),
);

interface QueuedUploadItem {
  tempId: string;
  previewUrl: string;
  originalBlob: Blob;
  processedBlob: Blob;
  alphaMaskBlob?: Blob;
  rotationDeg: number;
  cropBox?: CropBox;
  bgRemoved?: boolean;
  aspectRatio: number;
  name: string;
  category: GarmentCategory;
  primaryColor: GarmentColorKey;
  primaryColorHex: string;
  suggestedColor: GarmentColorKey;
  fit: FitType;
  seasons: SeasonTag[];
  scenarios: ScenarioTag[];
}

interface BatchUploadDialogProps {
  open: boolean;
  onClose: () => void;
  onCommit: (bundles: AddGarmentBundle[]) => Promise<void>;
}

export const BatchUploadDialog: React.FC<BatchUploadDialogProps> = ({
  open,
  onClose,
  onCommit,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const itemsRef = useRef<QueuedUploadItem[]>([]);

  const [items, setItems] = useState<QueuedUploadItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [processingCount, setProcessingCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studioTargetId, setStudioTargetId] = useState<string | null>(null);
  const [batchSegRunning, setBatchSegRunning] = useState(false);
  const [batchSegProgress, setBatchSegProgress] = useState<SegmentationProgress | null>(null);
  const [batchSegIndex, setBatchSegIndex] = useState<{ done: number; total: number } | null>(null);
  const batchAbortRef = useRef(false);

  // Batch defaults to speed up tagging 20-50 pieces
  const [defaultCategory, setDefaultCategory] = useState<GarmentCategory>('top_shirt');
  const [defaultFit, setDefaultFit] = useState<FitType>('regular');
  const [defaultSeasons, setDefaultSeasons] = useState<SeasonTag[]>(['spring', 'autumn']);
  const [defaultScenarios, setDefaultScenarios] = useState<ScenarioTag[]>(['weekend']);

  itemsRef.current = items;

  useEffect(() => {
    return () => {
      batchAbortRef.current = true;
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const resetAndClose = () => {
    batchAbortRef.current = true;
    for (const item of itemsRef.current) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setItems([]);
    setActiveId(null);
    setStudioTargetId(null);
    setBatchSegRunning(false);
    setBatchSegProgress(null);
    setBatchSegIndex(null);
    setError(null);
    setProcessingCount(0);
    onClose();
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name));
    if (files.length === 0) {
      setError('Lütfen PNG, JPG veya WebP görsel dosyaları seçin.');
      return;
    }

    setError(null);
    setProcessingCount((c) => c + files.length);

    const newItems: QueuedUploadItem[] = [];
    for (const file of files) {
      try {
        const norm = await normalizeUploadFile(file);
        newItems.push({
          tempId: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          previewUrl: norm.previewUrl,
          originalBlob: norm.originalBlob,
          processedBlob: norm.processedBlob,
          rotationDeg: 0,
          aspectRatio: norm.aspectRatio,
          name: norm.suggestedName,
          category: defaultCategory,
          primaryColor: norm.suggestedColor,
          primaryColorHex: norm.suggestedColorHex,
          suggestedColor: norm.suggestedColor,
          fit: defaultFit,
          seasons: [...defaultSeasons],
          scenarios: [...defaultScenarios],
        });
      } catch {
        setError(`"${file.name}" dosyası okunamadı.`);
      } finally {
        setProcessingCount((c) => Math.max(0, c - 1));
      }
    }

    if (newItems.length > 0) {
      setItems((prev) => {
        const merged = [...prev, ...newItems];
        if (!activeId) setActiveId(merged[0].tempId);
        return merged;
      });
    }
  };

  const handleBatchAutoSegment = async () => {
    if (batchSegRunning || items.length === 0) return;
    batchAbortRef.current = false;
    setBatchSegRunning(true);
    setError(null);
    const modelId = getRecommendedModelId();
    const snapshot = [...items];
    setBatchSegIndex({ done: 0, total: snapshot.length });

    try {
      for (let i = 0; i < snapshot.length; i += 1) {
        if (batchAbortRef.current) break;
        const item = snapshot[i];
        if (!itemsRef.current.some((x) => x.tempId === item.tempId)) continue;

        setBatchSegIndex({ done: i, total: snapshot.length });
        const frame = await renderRotatedImage(item.originalBlob, item.rotationDeg);
        if (batchAbortRef.current) break;

        const result = await sharedSegmenter.segment(
          { rgba: frame.rgba, width: frame.width, height: frame.height, modelId },
          (p) => {
            if (!batchAbortRef.current) setBatchSegProgress(p);
          },
        );
        if (batchAbortRef.current) break;

        const refinedMask = preserveInteriorDetails(result.rawMask, frame.width, frame.height);
        const cropBox = computeAlphaBoundingBox(refinedMask, frame.width, frame.height, {
          padRatio: 0.04,
        });
        const composed = await composeFinalCutout(frame, refinedMask, cropBox);
        if (batchAbortRef.current) break;

        const existsStill = itemsRef.current.some((x) => x.tempId === item.tempId);
        if (!existsStill) continue;

        const nextUrl = URL.createObjectURL(composed.processedBlob);
        setItems((prev) => {
          if (!prev.some((it) => it.tempId === item.tempId)) {
            URL.revokeObjectURL(nextUrl);
            return prev;
          }
          return prev.map((it) => {
            if (it.tempId !== item.tempId) return it;
            URL.revokeObjectURL(it.previewUrl);
            return {
              ...it,
              previewUrl: nextUrl,
              processedBlob: composed.processedBlob,
              alphaMaskBlob: composed.alphaMaskBlob,
              cropBox,
              bgRemoved: true,
              aspectRatio: composed.aspectRatio,
            };
          });
        });
      }
      if (!batchAbortRef.current) {
        setBatchSegIndex({ done: snapshot.length, total: snapshot.length });
      }
    } catch (err) {
      if (!batchAbortRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Toplu arka plan silme tamamlanamadı. Parçaları tekil düzenleyebilirsiniz.',
        );
      }
    } finally {
      setBatchSegRunning(false);
    }
  };

  const updateItem = (tempId: string, patch: Partial<QueuedUploadItem>) => {
    setItems((prev) => prev.map((it) => (it.tempId === tempId ? { ...it, ...patch } : it)));
  };

  const removeItem = (tempId: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.tempId === tempId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((it) => it.tempId !== tempId);
      if (activeId === tempId) {
        setActiveId(next[0]?.tempId ?? null);
      }
      return next;
    });
  };

  const applyDefaultsToAll = () => {
    setItems((prev) =>
      prev.map((it) => ({
        ...it,
        category: defaultCategory,
        fit: defaultFit,
        seasons: [...defaultSeasons],
        scenarios: [...defaultScenarios],
      })),
    );
  };

  const toggleDefaultSeason = (season: SeasonTag) => {
    setDefaultSeasons((prev) => {
      const exists = prev.includes(season);
      if (exists && prev.length === 1) return prev;
      return exists ? prev.filter((s) => s !== season) : [...prev, season];
    });
  };

  const toggleDefaultScenario = (scenario: ScenarioTag) => {
    setDefaultScenarios((prev) => {
      const exists = prev.includes(scenario);
      if (exists && prev.length === 1) return prev;
      return exists ? prev.filter((s) => s !== scenario) : [...prev, scenario];
    });
  };

  const handleSaveAll = async () => {
    if (items.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const bundles: AddGarmentBundle[] = items.map((it) => ({
        input: {
          name: it.name.trim() || 'Yeni Kıyafet',
          category: it.category,
          primaryColor: it.primaryColor,
          primaryColorHex: it.primaryColorHex,
          fit: it.fit,
          seasons: it.seasons.length > 0 ? it.seasons : ['spring', 'autumn'],
          scenarios: it.scenarios.length > 0 ? it.scenarios : ['weekend'],
          aspectRatio: it.aspectRatio,
          rotationDeg: it.rotationDeg,
          cropBox: it.cropBox,
        },
        originalBlob: it.originalBlob,
        processedBlob: it.processedBlob,
        alphaMaskBlob: it.alphaMaskBlob,
      }));
      await onCommit(bundles);
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parçalar kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const activeItem = items.find((it) => it.tempId === activeId) ?? items[0] ?? null;
  const studioTarget = studioTargetId ? items.find((it) => it.tempId === studioTargetId) ?? null : null;

  return (
    <EditorialDialog
      open={open}
      title="Fotoğraf Ekle & Hızlı Etiketle"
      subtitle="Tekli veya toplu yükleme · Baskın renk CIE LAB ile otomatik önerilir"
      onClose={resetAndClose}
      maxWidthClass="max-w-4xl"
      lightDismiss={items.length === 0}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--ink-muted)] tabular-nums">
            {processingCount > 0
              ? `${processingCount} görsel hazırlanıyor...`
              : `${items.length} parça eklenmeye hazır`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetAndClose}
              className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={items.length === 0 || processingCount > 0 || saving || batchSegRunning}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 transition-opacity cursor-pointer disabled:opacity-40"
            >
              {saving
                ? 'Kaydediliyor...'
                : items.length > 0
                  ? `Tümünü Dolaba Ekle (${items.length})`
                  : 'Dolaba Ekle'}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Fotoğraf rehberi (beyaz kıyafet ipucu dahil) */}
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
          <strong className="text-[var(--ink-primary)]">Çekim Rehberi:</strong> Kıyafetinizi düz ışıkta tepeden veya askıda çekin. Özellikle <strong>beyaz ve krem</strong> parçalarda koyu/zıt renkli bir zemin kullanın. Arka planı kuyrukta tek tıkla yerel ONNX modeliyle silebilir, gerektiğinde <strong>Sil / Geri Getir</strong> fırçasıyla düzeltebilirsiniz. Orijinal fotoğrafınız her zaman korunur.
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-3.5 py-2.5 text-sm text-[#8B2626]">
            {error}
          </div>
        )}

        {/* Gizli dosya input'ları */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Sürükle-bırak alanı */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files) void handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-xl border border-dashed p-5 sm:p-6 text-center transition-colors ${
            dragActive
              ? 'border-[var(--accent-primary)] bg-[#F1F3F6]'
              : 'border-[#CFCBC2] bg-white'
          }`}
        >
          <Upload className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
          <p className="mt-2 text-sm font-medium text-[var(--ink-primary)]">
            Fotoğrafları buraya sürükleyip bırakın
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Tek seferde 20–50 parça seçebilirsiniz (IndexedDB&apos;de güvenle saklanır)
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:opacity-92 cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              Fotoğraf Seç (Çoklu)
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              Kamera ile Çek
            </button>
          </div>
        </div>

        {/* Toplu Varsayılan Etiket Çubuğu */}
        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
              Hızlı Toplu Varsayılanlar
            </h2>
            {items.length > 0 && (
              <button
                type="button"
                onClick={applyDefaultsToAll}
                className="min-h-[34px] rounded-md border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
              >
                Tüm Kuyruğa Uygula ({items.length})
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">Kategori</span>
              <select
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value as GarmentCategory)}
                className="min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--ink-primary)]"
              >
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">Kalıp</span>
              <select
                value={defaultFit}
                onChange={(e) => setDefaultFit(e.target.value as FitType)}
                className="min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--ink-primary)]"
              >
                {Object.entries(FIT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">Mevsim</span>
              <div className="flex flex-wrap gap-1">
                {SEASON_ORDER.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleDefaultSeason(s)}
                    className={`min-h-[32px] rounded-full border px-2.5 text-[11px] font-medium cursor-pointer ${
                      defaultSeasons.includes(s)
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {SEASON_LABELS[s].slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">Kullanım</span>
              <div className="flex flex-wrap gap-1">
                {CORE_SCENARIOS.map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => toggleDefaultScenario(sc)}
                    className={`min-h-[32px] rounded-full border px-2.5 text-[11px] font-medium cursor-pointer ${
                      defaultScenarios.includes(sc)
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {formatScenarioLabel(sc)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Kuyruk & Seçili Öğe Düzenleyici */}
        {items.length > 0 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-3.5 py-2.5">
              <div className="text-xs text-[var(--ink-secondary)]">
                {batchSegRunning && batchSegIndex
                  ? `Arka plan siliniyor (${batchSegIndex.done + 1}/${batchSegIndex.total})...`
                  : `${items.filter((i) => i.bgRemoved).length}/${items.length} parçanın arka planı temizlendi`}
              </div>
              <button
                type="button"
                disabled={batchSegRunning || saving}
                onClick={() => void handleBatchAutoSegment()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--accent-primary)] bg-white px-3.5 text-xs font-medium text-[var(--accent-primary)] hover:bg-[#F3F5F8] cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {batchSegRunning ? 'İşleniyor...' : 'Tümünün Arka Planını Sil'}
              </button>
            </div>

            {batchSegProgress && batchSegRunning && (
              <div className="flex flex-col gap-1" role="status" aria-live="polite">
                <div className="flex justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                  <span>{batchSegProgress.message}</span>
                  <span>{batchSegProgress.percent}%</span>
                </div>
                <progress
                  value={batchSegProgress.percent}
                  max={100}
                  className="w-full h-1.5 rounded-full overflow-hidden accent-[var(--accent-primary)]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5 flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
                {items.map((it) => {
                  const selected = activeItem?.tempId === it.tempId;
                  return (
                    <div
                      key={it.tempId}
                      className={`flex items-center gap-3 rounded-lg border p-2 transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[#F7F8FA]'
                          : 'border-[var(--border-hairline)] bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveId(it.tempId)}
                        className="flex flex-1 items-center gap-3 text-left min-w-0 cursor-pointer"
                      >
                        <img
                          src={it.previewUrl}
                          alt={it.name}
                          className={`h-12 w-10 shrink-0 rounded object-contain ${
                            it.bgRemoved ? 'checkerboard-bg' : 'bg-[var(--bg-canvas-editorial)]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--ink-primary)] truncate">
                            {it.name}
                          </p>
                          <p className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5 mt-0.5">
                            <span
                              className="inline-block h-2 w-2 rounded-full border border-black/15"
                              style={{ backgroundColor: it.primaryColorHex }}
                            />
                            <span>{CATEGORY_LABELS[it.category]}</span>
                            <span>·</span>
                            <span>{COLOR_PALETTE[it.primaryColor].label}</span>
                            {it.bgRemoved && (
                              <>
                                <span>·</span>
                                <span className="text-[#1F6A4A] font-medium">Şeffaf</span>
                              </>
                            )}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(it.tempId)}
                        aria-label={`${it.name} kuyruktan çıkar`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] hover:text-[#9B2C2C] hover:bg-[#FDF2F2] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {activeItem && (
                <div className="md:col-span-7 rounded-lg border border-[var(--border-hairline)] bg-white p-4 flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <img
                      src={activeItem.previewUrl}
                      alt={activeItem.name}
                      className={`h-24 w-20 shrink-0 rounded object-contain border border-[var(--border-hairline)] ${
                        activeItem.bgRemoved ? 'checkerboard-bg' : 'bg-[var(--bg-canvas-editorial)]'
                      }`}
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[var(--ink-muted)]">Parça Adı</span>
                        <input
                          type="text"
                          value={activeItem.name}
                          onChange={(e) => updateItem(activeItem.tempId, { name: e.target.value })}
                          className="min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          Renk:{' '}
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--ink-primary)]">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: activeItem.primaryColorHex }}
                            />
                            {COLOR_PALETTE[activeItem.suggestedColor].label}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setStudioTargetId(activeItem.tempId)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#ECEAE4] cursor-pointer"
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          Arka Planı Sil / Düzenle
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-[var(--ink-muted)]">Kategori</span>
                      <select
                        value={activeItem.category}
                        onChange={(e) =>
                          updateItem(activeItem.tempId, { category: e.target.value as GarmentCategory })
                        }
                        className="min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-sm text-[var(--ink-primary)]"
                      >
                        {CATEGORY_ORDER.map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-[var(--ink-muted)]">Baskın Renk (Düzeltilebilir)</span>
                      <select
                        value={activeItem.primaryColor}
                        onChange={(e) => {
                          const color = e.target.value as GarmentColorKey;
                          updateItem(activeItem.tempId, {
                            primaryColor: color,
                            primaryColorHex: COLOR_PALETTE[color].hex,
                          });
                        }}
                        className="min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-sm text-[var(--ink-primary)]"
                      >
                        {COLOR_ORDER.map((k) => (
                          <option key={k} value={k}>
                            {COLOR_PALETTE[k].label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {studioTarget && (
        <Suspense fallback={null}>
          <CutoutStudioDialog
            open={Boolean(studioTarget)}
            title={studioTarget.name}
            garmentCategory={studioTarget.category}
            originalBlob={studioTarget.originalBlob}
            initialMaskBlob={studioTarget.alphaMaskBlob ?? null}
            initialRotationDeg={studioTarget.rotationDeg}
            initialCropBox={studioTarget.cropBox}
            onClose={() => setStudioTargetId(null)}
            onSave={async (payload) => {
              const nextUrl = URL.createObjectURL(payload.processedBlob);
              setItems((prev) =>
                prev.map((it) => {
                  if (it.tempId !== studioTarget.tempId) return it;
                  URL.revokeObjectURL(it.previewUrl);
                  return {
                    ...it,
                    previewUrl: nextUrl,
                    processedBlob: payload.processedBlob,
                    alphaMaskBlob: payload.alphaMaskBlob,
                    rotationDeg: payload.rotationDeg,
                    cropBox: payload.cropBox,
                    bgRemoved: true,
                    aspectRatio: payload.aspectRatio,
                    primaryColor: payload.dominantColor.colorKey,
                    primaryColorHex: payload.dominantColor.hex,
                    suggestedColor: payload.dominantColor.colorKey,
                  };
                }),
              );
            }}
          />
        </Suspense>
      )}
    </EditorialDialog>
  );
};
