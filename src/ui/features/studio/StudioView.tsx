import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  Check,
  ChevronsDown,
  ChevronsUp,
  Download,
  Heart,
  Layers,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  UserCheck,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  CORE_SCENARIOS,
  formatScenarioLabel,
  SEASON_LABELS,
  SEASON_ORDER,
  type Garment,
  type GarmentCategory,
  type ScenarioTag,
  type SeasonTag,
} from '../../../core/domain/garment.ts';
import type { Outfit, OutfitLayer } from '../../../core/domain/outfit.ts';
import {
  applyLayoutTemplate,
  clampLayerCenter,
  clampScale,
  computeLayerRenderSize,
  createLayerForGarment,
  LAYOUT_TEMPLATES,
  MAX_LAYER_SCALE,
  MIN_LAYER_SCALE,
  moveLayerZOrder,
  wrapRotationDeg,
  type LayoutTemplateId,
} from '../../../core/services/canvasLayoutEngine.ts';
import { getLocalDateString } from '../../../core/services/wearLogRules.ts';
import { renderOutfitCanvasToPng } from '../../../adapters/vision/outfitCanvasExporter.ts';
import { BlobImage } from '../../components/BlobImage.tsx';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import { uow, useWardrobeStore } from '../../state/useWardrobeStore.ts';
import { SilhouetteGuideSvg } from './SilhouetteGuideSvg.tsx';

const MAX_UNDO = 20;

interface DragSession {
  layerId: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  canvasW: number;
  canvasH: number;
  moved: boolean;
}

function makeOutfitId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `out_${globalThis.crypto.randomUUID()}`;
  }
  return `out_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const StudioView: React.FC = () => {
  const garments = useWardrobeStore((s) => s.garments);
  const outfits = useWardrobeStore((s) => s.outfits);
  const saveOutfit = useWardrobeStore((s) => s.saveOutfit);
  const deleteOutfit = useWardrobeStore((s) => s.deleteOutfit);
  const toggleOutfitFavorite = useWardrobeStore((s) => s.toggleOutfitFavorite);
  const logWear = useWardrobeStore((s) => s.logWear);
  const studioDraft = useWardrobeStore((s) => s.studioDraft);
  const setStudioDraft = useWardrobeStore((s) => s.setStudioDraft);

  const [subView, setSubView] = useState<'canvas' | 'saved'>('canvas');
  const [editingOutfitId, setEditingOutfitId] = useState<string | null>(null);
  const [outfitName, setOutfitName] = useState('');
  const [scenarios, setScenarios] = useState<ScenarioTag[]>(['work']);
  const [customScenario, setCustomScenario] = useState('');
  const [seasons, setSeasons] = useState<SeasonTag[]>(['autumn', 'winter']);
  const [showSilhouette, setShowSilhouette] = useState(false);
  const [advisorExplanation, setAdvisorExplanation] = useState<string | undefined>(undefined);

  const [layers, setLayers] = useState<OutfitLayer[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [pickerCategory, setPickerCategory] = useState<GarmentCategory | 'all'>('all');
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [mobilePickerOpen, setMobilePickerOpen] = useState(false);
  const [pendingPickerIds, setPendingPickerIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [wearConfirmNotice, setWearConfirmNotice] = useState<string | null>(null);

  const undoRef = useRef<OutfitLayer[][]>([]);
  const redoRef = useRef<OutfitLayer[][]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);

  const activeGarments = useMemo(
    () => garments.filter((g) => g.lifecycleStatus !== 'archived'),
    [garments],
  );

  const garmentMap = useMemo(
    () => new Map<string, Garment>(garments.map((g) => [g.id, g])),
    [garments],
  );

  useEffect(() => {
    if (!studioDraft || garmentMap.size === 0) return;
    const rawLayers: OutfitLayer[] = [];
    for (const id of studioDraft.garmentIds) {
      const g = garmentMap.get(id);
      if (!g) continue;
      rawLayers.push(createLayerForGarment(g, rawLayers));
    }
    if (rawLayers.length > 0) {
      const template = rawLayers.length >= 5 ? 'winter_layered' : 'vertical_editorial';
      const laid = applyLayoutTemplate(rawLayers, garmentMap, template);
      undoRef.current = [];
      redoRef.current = [];
      setUndoCount(0);
      setRedoCount(0);
      setLayers(laid);
      setSelectedLayerId(laid[laid.length - 1]?.layerId ?? null);
      setEditingOutfitId(null);
      setOutfitName(`${formatScenarioLabel(studioDraft.scenario)} Öneri Kombini`);
      setScenarios([studioDraft.scenario]);
      setSeasons([studioDraft.season]);
      setAdvisorExplanation(studioDraft.explanation);
      setSubView('canvas');
      setStudioError(null);
    }
    setStudioDraft(null);
  }, [studioDraft, garmentMap, setStudioDraft]);

  const pickerGarments = useMemo(
    () =>
      pickerCategory === 'all'
        ? activeGarments
        : activeGarments.filter((g) => g.category === pickerCategory),
    [activeGarments, pickerCategory],
  );

  const orderedLayers = useMemo(
    () => [...layers].sort((a, b) => a.zIndex - b.zIndex),
    [layers],
  );

  const selectedLayer = useMemo(
    () => (selectedLayerId ? layers.find((l) => l.layerId === selectedLayerId) ?? null : null),
    [layers, selectedLayerId],
  );

  const syncHistoryCounts = useCallback(() => {
    setUndoCount(undoRef.current.length);
    setRedoCount(redoRef.current.length);
  }, []);

  const pushUndo = useCallback(
    (snapshot: OutfitLayer[]) => {
      undoRef.current.push(snapshot.map((l) => ({ ...l })));
      if (undoRef.current.length > MAX_UNDO) undoRef.current.shift();
      redoRef.current = [];
      syncHistoryCounts();
    },
    [syncHistoryCounts],
  );

  const commitLayers = useCallback(
    (next: OutfitLayer[]) => {
      pushUndo(layers);
      setLayers(next);
    },
    [layers, pushUndo],
  );

  const handleUndo = () => {
    const prev = undoRef.current.pop();
    if (!prev) return;
    redoRef.current.push(layers.map((l) => ({ ...l })));
    setLayers(prev);
    syncHistoryCounts();
  };

  const handleRedo = () => {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(layers.map((l) => ({ ...l })));
    setLayers(next);
    syncHistoryCounts();
  };

  const handleAddGarment = (garment: Garment) => {
    // Prevent adding duplicate identical piece silently; select existing layer if already on canvas
    const already = layers.find((l) => l.garmentId === garment.id);
    if (already) {
      setSelectedLayerId(already.layerId);
      setMobilePickerOpen(false);
      return;
    }
    const newLayer = createLayerForGarment(garment, layers);
    const next = [...layers, newLayer];
    commitLayers(next);
    setSelectedLayerId(newLayer.layerId);
    setStudioError(null);
  };

  const openMultiPicker = () => {
    setPendingPickerIds([]);
    setMobilePickerOpen(true);
  };

  const togglePendingPickerItem = (garmentId: string) => {
    if (layers.some((l) => l.garmentId === garmentId)) return;
    setPendingPickerIds((prev) =>
      prev.includes(garmentId) ? prev.filter((id) => id !== garmentId) : [...prev, garmentId],
    );
  };

  const handleCommitPendingPicker = () => {
    if (pendingPickerIds.length === 0) {
      setMobilePickerOpen(false);
      return;
    }
    const wasEmpty = layers.length === 0;
    let working = [...layers];
    let lastAddedId: string | null = null;
    for (const id of pendingPickerIds) {
      if (working.some((l) => l.garmentId === id)) continue;
      const g = garmentMap.get(id);
      if (!g) continue;
      const newLayer = createLayerForGarment(g, working);
      working.push(newLayer);
      lastAddedId = newLayer.layerId;
    }
    if (wasEmpty && working.length >= 2) {
      const tpl: LayoutTemplateId = working.length >= 5 ? 'winter_layered' : 'vertical_editorial';
      working = applyLayoutTemplate(working, garmentMap, tpl);
    }
    commitLayers(working);
    if (lastAddedId) setSelectedLayerId(lastAddedId);
    setStudioError(null);
    setPendingPickerIds([]);
    setMobilePickerOpen(false);
  };

  const handleRemoveLayer = (layerId: string) => {
    const next = layers.filter((l) => l.layerId !== layerId);
    commitLayers(next);
    if (selectedLayerId === layerId) {
      setSelectedLayerId(next[next.length - 1]?.layerId ?? null);
    }
  };

  const handleApplyTemplate = (templateId: LayoutTemplateId) => {
    if (layers.length === 0) return;
    const laid = applyLayoutTemplate(layers, garmentMap, templateId);
    commitLayers(laid);
  };

  const handleResetCanvas = () => {
    if (layers.length === 0 && !editingOutfitId) return;
    pushUndo(layers);
    setLayers([]);
    setSelectedLayerId(null);
    setEditingOutfitId(null);
    setOutfitName('');
    setScenarios(['work']);
    setSeasons(['autumn', 'winter']);
    setShowSilhouette(false);
    setAdvisorExplanation(undefined);
    setStudioError(null);
  };

  const handleMoveZ = (action: 'forward' | 'backward' | 'front' | 'back') => {
    if (!selectedLayerId) return;
    commitLayers(moveLayerZOrder(layers, selectedLayerId, action));
  };

  const updateSelectedLayer = (patch: Partial<OutfitLayer>, recordUndo = false) => {
    if (!selectedLayerId) return;
    if (recordUndo) pushUndo(layers);
    setLayers((prev) =>
      prev.map((l) => (l.layerId === selectedLayerId ? { ...l, ...patch } : l)),
    );
  };

  // Dragging via unified Pointer Events
  const handleLayerPointerDown = (e: React.PointerEvent<HTMLDivElement>, layer: OutfitLayer) => {
    e.stopPropagation();
    const container = canvasRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedLayerId(layer.layerId);
    dragRef.current = {
      layerId: layer.layerId,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layer.x,
      startY: layer.y,
      canvasW: rect.width,
      canvasH: rect.height,
      moved: false,
    };
  };

  const handleLayerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;

    if (!drag.moved && Math.hypot(dx, dy) > 3) {
      pushUndo(layers);
      drag.moved = true;
    }
    if (!drag.moved) return;

    const clamped = clampLayerCenter(
      drag.startX + dx / drag.canvasW,
      drag.startY + dy / drag.canvasH,
    );
    setLayers((prev) =>
      prev.map((l) => (l.layerId === drag.layerId ? { ...l, x: clamped.x, y: clamped.y } : l)),
    );
  };

  const handleLayerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  // Load saved outfit into studio for editing
  const handleEditOutfit = (outfit: Outfit) => {
    undoRef.current = [];
    redoRef.current = [];
    syncHistoryCounts();
    setEditingOutfitId(outfit.id);
    setOutfitName(outfit.name);
    setScenarios([...outfit.scenarios]);
    setSeasons([...outfit.seasons]);
    setShowSilhouette(outfit.showSilhouetteGuide);
    setAdvisorExplanation(outfit.sourceAdvisorExplanation);
    setLayers(outfit.layers.map((l) => ({ ...l })));
    setSelectedLayerId(outfit.layers[outfit.layers.length - 1]?.layerId ?? null);
    setStudioError(null);
    setSubView('canvas');
  };

  const handleOpenSaveDialog = () => {
    if (layers.length === 0) {
      setStudioError('Kaydetmek için önce tuvale en az 1 parça ekleyin.');
      return;
    }
    setStudioError(null);
    setSaveDialogOpen(true);
  };

  const handleConfirmSaveOutfit = async () => {
    const trimmed = outfitName.trim();
    if (!trimmed) {
      setStudioError('Kombin adı boş bırakılamaz.');
      return;
    }
    setBusy(true);
    setStudioError(null);
    try {
      const previewBlob = await renderOutfitCanvasToPng({
        layers,
        garmentMap,
        blobStore: uow.blobs,
        includeSilhouette: showSilhouette,
        width: 600,
        height: 800,
      });

      const saved = await saveOutfit({
        outfit: {
          id: editingOutfitId ?? makeOutfitId(),
          name: trimmed,
          layers: layers.map((l) => ({ ...l })),
          scenarios: scenarios.length > 0 ? scenarios : ['weekend'],
          seasons: seasons.length > 0 ? seasons : ['autumn', 'winter'],
          isFavorite: outfits.find((o) => o.id === editingOutfitId)?.isFavorite ?? false,
          showSilhouetteGuide: showSilhouette,
          sourceAdvisorExplanation: advisorExplanation,
        },
        previewBlob,
      });

      setEditingOutfitId(saved.id);
      setSaveDialogOpen(false);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Kombin kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPng = async () => {
    if (layers.length === 0) {
      setStudioError('Dışa aktarmak için önce tuvale parça ekleyin.');
      return;
    }
    setBusy(true);
    setStudioError(null);
    try {
      const blob = await renderOutfitCanvasToPng({
        layers,
        garmentMap,
        blobStore: uow.blobs,
        includeSilhouette: showSilhouette,
        width: 1200,
        height: 1600,
      });
      const slug = (outfitName.trim() || 'dolabim-kombin')
        .toLocaleLowerCase('tr-TR')
        .replace(/[^a-z0-9çğıöşü]+/g, '-');
      triggerDownload(blob, `${slug}.png`);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'PNG dışa aktarılamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickWearOutfit = async (outfit: Outfit) => {
    if (busy) return;
    setBusy(true);
    setStudioError(null);
    try {
      const today = getLocalDateString();
      const scenario = outfit.scenarios[0] ?? 'weekend';
      const garmentIds = outfit.layers.map((l) => l.garmentId);
      const res = await logWear({
        date: today,
        scenario,
        outfitId: outfit.id,
        garmentIds,
      });
      if (res.duplicate) {
        setWearConfirmNotice(
          `"${outfit.name}" bugün ${formatScenarioLabel(scenario)} senaryosu için zaten kaydedildi. Analiz sekmesinden düzenleyebilirsiniz.`,
        );
      } else if (!res.ok) {
        setWearConfirmNotice(null);
        setStudioError(res.message ?? 'Giyim kaydı eklenemedi.');
      } else {
        setWearConfirmNotice(
          `"${outfit.name}" bugün (${formatScenarioLabel(scenario)}) için kaydedildi.`,
        );
      }
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Giyim kaydı eklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const addCustomScenarioTag = () => {
    const trimmed = customScenario.trim();
    if (!trimmed) return;
    if (!scenarios.includes(trimmed)) {
      setScenarios((prev) => [...prev, trimmed]);
    }
    setCustomScenario('');
  };

  const allScenarioChoices = Array.from(new Set([...CORE_SCENARIOS, ...scenarios]));

  // Keyboard Undo / Redo shortcuts on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (subView !== 'canvas' || saveDialogOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [subView, saveDialogOpen, handleUndo, handleRedo]);

  return (
    <div className="flex flex-col gap-5 pb-12">
      {/* Başlık ve Alt Görünüm Geçişi */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            Beyaz Kombin Tuvali
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <h1 className="font-editorial text-[clamp(1.85rem,1.4rem+1.8vw,2.75rem)] font-medium leading-none text-[var(--ink-primary)]">
              Kombin Stüdyosu
            </h1>
            <span className="text-sm text-[var(--ink-muted)] tabular-nums">
              {layers.length} katman · {outfits.length} kayıtlı
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-[var(--border-hairline)] p-0.5 bg-[var(--bg-canvas-editorial)]"
            role="tablist"
            aria-label="Stüdyo görünümü"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'canvas'}
              onClick={() => setSubView('canvas')}
              className={`min-h-[40px] rounded-md px-3.5 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                subView === 'canvas'
                  ? 'bg-white text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Tuval
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subView === 'saved'}
              onClick={() => setSubView('saved')}
              className={`min-h-[40px] rounded-md px-3.5 text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                subView === 'saved'
                  ? 'bg-white text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              Kayıtlı Kombinler ({outfits.length})
            </button>
          </div>
        </div>
      </header>

      {studioError && (
        <div role="alert" className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-2.5 text-sm text-[#8B2626]">
          {studioError}
        </div>
      )}
      {wearConfirmNotice && (
        <div role="status" className="rounded-lg border border-[#E4D5BE] bg-[#FBF7F1] px-4 py-2.5 text-sm text-[#6E502A]">
          {wearConfirmNotice}
        </div>
      )}

      {subView === 'canvas' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Sol Sütun (Masaüstü): Mini Gardırop Seçici */}
          <aside className="hidden lg:flex lg:col-span-3 flex-col gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-3.5 max-h-[76dvh]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                Parça Ekle
              </h2>
              <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                {pickerGarments.length}
              </span>
            </div>

            <select
              aria-label="Stüdyo parça kategorisi"
              value={pickerCategory}
              onChange={(e) => setPickerCategory(e.target.value as GarmentCategory | 'all')}
              className="min-h-[38px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] px-2.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="all">Tüm Aktif Parçalar</option>
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-1">
              {pickerGarments.map((g) => {
                const inCanvas = layers.some((l) => l.garmentId === g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleAddGarment(g)}
                    className={`group flex flex-col items-center rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                      inCanvas
                        ? 'border-[var(--accent-primary)] bg-[#F4F6F9]'
                        : 'border-[var(--border-hairline)] bg-white hover:border-[var(--ink-primary)]'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full flex items-center justify-center bg-white">
                      <BlobImage
                        blobId={g.processedImageBlobId}
                        alt={g.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <span className="mt-1.5 w-full text-[11px] leading-tight text-[var(--ink-primary)] line-clamp-2">
                      {g.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Orta Sütun: Tek Saf Beyaz Kombin Tuvali */}
          <section className="lg:col-span-6 flex flex-col gap-3 min-w-0">
            {/* Üst Hızlı Araç Çubuğu */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoCount === 0}
                  aria-label="Geri al"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-white text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-35"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoCount === 0}
                  aria-label="İleri al"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-white text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-35"
                >
                  <Redo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetCanvas}
                  disabled={layers.length === 0}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Sıfırla
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openMultiPicker}
                  className="lg:hidden inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-medium text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Parça Ekle
                </button>
                <button
                  type="button"
                  onClick={() => setShowSilhouette((v) => !v)}
                  aria-label="Oran rehberini göster veya gizle"
                  aria-pressed={showSilhouette}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
                    showSilhouette
                      ? 'border-[var(--accent-primary)] bg-[#F1F3F6] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Oran Rehberi</span>
                </button>
              </div>
            </div>

            {/* Saf Beyaz (#FFFFFF) 3:4 Tuval */}
            <div
              ref={canvasRef}
              onPointerDown={() => setSelectedLayerId(null)}
              aria-label="Kombin tuvali"
              className="relative mx-auto w-full max-w-[560px] aspect-[3/4] bg-[#FFFFFF] border border-[var(--border-hairline)] overflow-hidden select-none shadow-[0_12px_40px_-24px_rgba(24,24,27,0.18)]"
              style={{ touchAction: 'pan-y' }}
            >
              {showSilhouette && <SilhouetteGuideSvg />}

              {layers.length === 0 && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <Layers className="h-7 w-7 text-[var(--ink-muted)]/60" />
                  <p className="mt-2 font-editorial text-lg text-[var(--ink-primary)]">
                    Temiz beyaz kombin tuvali
                  </p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)] max-w-xs">
                    Birden fazla parçayı tek seferde seçip ekleyin; sürükleyip boyutlandırın veya şablonlarla otomatik dizin.
                  </p>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={openMultiPicker}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs sm:text-sm font-medium text-white hover:opacity-92 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    Parça Seç ve Ekle
                  </button>
                </div>
              )}

              {orderedLayers.map((layer) => {
                const garment = garmentMap.get(layer.garmentId);
                if (!garment) return null;
                const size = computeLayerRenderSize(garment.category, garment.aspectRatio, layer.scale);
                const selected = layer.layerId === selectedLayerId;

                return (
                  <div
                    key={layer.layerId}
                    role="button"
                    tabIndex={0}
                    aria-label={`${garment.name} katmanı`}
                    aria-pressed={selected}
                    onPointerDown={(e) => handleLayerPointerDown(e, layer)}
                    onPointerMove={handleLayerPointerMove}
                    onPointerUp={handleLayerPointerUp}
                    onPointerCancel={handleLayerPointerUp}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedLayerId(layer.layerId);
                      } else if (e.key === 'Delete' || e.key === 'Backspace') {
                        e.preventDefault();
                        handleRemoveLayer(layer.layerId);
                      }
                    }}
                    style={{
                      position: 'absolute',
                      left: `${layer.x * 100}%`,
                      top: `${layer.y * 100}%`,
                      width: `${size.widthRatio * 100}%`,
                      height: `${size.heightRatio * 100}%`,
                      transform: `translate(-50%, -50%) rotate(${layer.rotationDeg}deg)`,
                      zIndex: layer.zIndex,
                      touchAction: 'none',
                    }}
                    className={`cursor-grab active:cursor-grabbing flex items-center justify-center transition-shadow focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] focus-visible:outline-offset-2 ${
                      selected ? 'ring-1 ring-dashed ring-[var(--accent-primary)]/70' : ''
                    }`}
                  >
                    <BlobImage
                      blobId={garment.processedImageBlobId}
                      alt={garment.name}
                      className="h-full w-full object-contain pointer-events-none select-none"
                    />
                  </div>
                );
              })}
            </div>

            {/* Tek Tık Otomatik Dizilim Şablonları */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {LAYOUT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={layers.length === 0}
                  onClick={() => handleApplyTemplate(tpl.id)}
                  title={tpl.description}
                  className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border-hairline)] bg-white px-3.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer disabled:opacity-40"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </section>

          {/* Sağ Sütun: Seçili Katman, Sıralama ve Kaydet / PNG Dışa Aktar */}
          <aside className="lg:col-span-3 flex flex-col gap-4 min-w-0">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-white p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Katman Ayarları
                </h2>
                {selectedLayer && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLayer(selectedLayer.layerId)}
                    aria-label="Seçili katmanı kaldır"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#9B2C2C] hover:bg-[#FDF2F2] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {selectedLayer && garmentMap.get(selectedLayer.garmentId) ? (
                <>
                  <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                    {garmentMap.get(selectedLayer.garmentId)?.name}
                  </p>

                  <label className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                    <span className="flex justify-between">
                      <span>Ölçek</span>
                      <span className="tabular-nums">{Math.round(selectedLayer.scale * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={MIN_LAYER_SCALE}
                      max={MAX_LAYER_SCALE}
                      step={0.02}
                      value={selectedLayer.scale}
                      onPointerDown={() => pushUndo(layers)}
                      onChange={(e) =>
                        updateSelectedLayer({ scale: clampScale(Number(e.target.value)) })
                      }
                      className="accent-[var(--accent-primary)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                    <span className="flex justify-between">
                      <span>Döndürme</span>
                      <span className="tabular-nums">{Math.round(selectedLayer.rotationDeg)}°</span>
                    </span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={selectedLayer.rotationDeg}
                      onPointerDown={() => pushUndo(layers)}
                      onChange={(e) =>
                        updateSelectedLayer({ rotationDeg: wrapRotationDeg(Number(e.target.value)) })
                      }
                      className="accent-[var(--accent-primary)]"
                    />
                  </label>

                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Katman sırası">
                    <button
                      type="button"
                      onClick={() => handleMoveZ('back')}
                      title="En arkaya gönder"
                      aria-label="En arkaya gönder"
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[var(--border-hairline)] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      <ChevronsDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveZ('backward')}
                      title="Bir katman arkaya"
                      aria-label="Bir katman arkaya"
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[var(--border-hairline)] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveZ('forward')}
                      title="Bir katman öne"
                      aria-label="Bir katman öne"
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[var(--border-hairline)] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveZ('front')}
                      title="En öne getir"
                      aria-label="En öne getir"
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[var(--border-hairline)] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      <ChevronsUp className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  Ölçek, döndürme ve katman sırasını ayarlamak için tuval üzerindeki bir parçaya dokunun.
                </p>
              )}

              {/* Katman listesi */}
              {orderedLayers.length > 0 && (
                <ul className="mt-1 border-t border-[var(--border-hairline)] pt-2.5 flex flex-col gap-1 max-h-[180px] overflow-y-auto">
                  {[...orderedLayers].reverse().map((l) => {
                    const g = garmentMap.get(l.garmentId);
                    if (!g) return null;
                    const active = l.layerId === selectedLayerId;
                    return (
                      <li key={l.layerId}>
                        <button
                          type="button"
                          onClick={() => setSelectedLayerId(l.layerId)}
                          className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                            active
                              ? 'bg-[#F1F3F6] text-[var(--ink-primary)] font-medium'
                              : 'text-[var(--ink-secondary)] hover:bg-[#F7F5F0]'
                          }`}
                        >
                          <span className="truncate">{g.name}</span>
                          <span className="text-[10px] text-[var(--ink-muted)] shrink-0">
                            {CATEGORY_LABELS[g.category].split(' ')[0]}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-white p-4 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={busy || layers.length === 0}
                onClick={handleOpenSaveDialog}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:opacity-92 cursor-pointer disabled:opacity-40"
              >
                <Save className="h-4 w-4" />
                {editingOutfitId ? 'Kombini Güncelle' : 'Kombini Kaydet'}
              </button>

              <button
                type="button"
                disabled={busy || layers.length === 0}
                onClick={() => void handleExportPng()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                PNG Olarak Dışa Aktar
              </button>
            </div>
          </aside>
        </div>
      ) : (
        /* Kayıtlı Kombinler Galerisi */
        <section>
          {outfits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-white/60 px-6 py-16 text-center">
              <h2 className="font-editorial text-xl text-[var(--ink-primary)]">
                Henüz kayıtlı kombin yok
              </h2>
              <p className="mt-1.5 text-sm text-[var(--ink-muted)] max-w-md mx-auto">
                Tuvalde parçalarınızı birleştirip senaryolarıyla kaydettiğinizde burada görünecektir.
              </p>
              <button
                type="button"
                onClick={() => setSubView('canvas')}
                className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white cursor-pointer"
              >
                Tuvale Geç
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {outfits.map((outfit) => (
                <article key={outfit.id} className="flex flex-col border border-[var(--border-hairline)] bg-white rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => handleEditOutfit(outfit)}
                    className="aspect-[3/4] w-full bg-white flex items-center justify-center p-3 cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    {outfit.previewBlobId ? (
                      <BlobImage
                        blobId={outfit.previewBlobId}
                        alt={outfit.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)]">
                        {outfit.layers.length} katman
                      </span>
                    )}
                  </button>

                  <div className="border-t border-[var(--border-hairline)] p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-[var(--ink-primary)] truncate">
                          {outfit.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          {outfit.scenarios.map(formatScenarioLabel).join(', ')} · {outfit.layers.length} parça
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleOutfitFavorite(outfit.id)}
                        aria-label="Favori durumunu değiştir"
                        aria-pressed={outfit.isFavorite}
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full cursor-pointer ${
                          outfit.isFavorite ? 'text-[var(--accent-warm)]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        <Heart className="h-4 w-4" fill={outfit.isFavorite ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickWearOutfit(outfit)}
                        className="inline-flex flex-1 min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-medium text-white disabled:opacity-60 cursor-pointer"
                      >
                        <CalendarCheck className="h-3.5 w-3.5" />
                        Bugün Giydim
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditOutfit(outfit)}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteOutfit(outfit.id)}
                        aria-label={`${outfit.name} kombinini sil`}
                        className="inline-flex min-h-[40px] w-10 items-center justify-center rounded-lg text-[#9B2C2C] hover:bg-[#FDF2F2] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Kombin Kaydetme Diyaloğu */}
      <EditorialDialog
        open={saveDialogOpen}
        title={editingOutfitId ? 'Kombini Güncelle' : 'Kombini Kaydet'}
        subtitle={`${layers.length} katmanlı kompozisyon`}
        onClose={() => {
          if (!busy) setSaveDialogOpen(false);
        }}
        lightDismiss={!busy}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setSaveDialogOpen(false)}
              className="inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] disabled:opacity-50 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmSaveOutfit()}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">Kombin Adı</span>
            <input
              type="text"
              autoFocus
              value={outfitName}
              onChange={(e) => setOutfitName(e.target.value)}
              placeholder="Örn: Kış Tiyatro Katmanlı"
              className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">Kullanım Senaryoları</span>
            <div className="flex flex-wrap gap-1.5">
              {allScenarioChoices.map((tag) => {
                const active = scenarios.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setScenarios((prev) =>
                        active
                          ? prev.length > 1
                            ? prev.filter((t) => t !== tag)
                            : prev
                          : [...prev, tag],
                      )
                    }
                    className={`min-h-[34px] rounded-full border px-3 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {formatScenarioLabel(tag)}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={customScenario}
                onChange={(e) => setCustomScenario(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomScenarioTag();
                  }
                }}
                placeholder="Özel etiket (ör. Seyahat)"
                className="flex-1 min-h-[38px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs"
              />
              <button
                type="button"
                onClick={addCustomScenarioTag}
                className="min-h-[38px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium cursor-pointer"
              >
                Ekle
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">Mevsimler</span>
            <div className="flex flex-wrap gap-1.5">
              {SEASON_ORDER.map((season) => {
                const active = seasons.includes(season);
                return (
                  <button
                    key={season}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setSeasons((prev) =>
                        active
                          ? prev.length > 1
                            ? prev.filter((s) => s !== season)
                            : prev
                          : [...prev, season],
                      )
                    }
                    className={`min-h-[34px] rounded-full border px-3 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {SEASON_LABELS[season]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </EditorialDialog>

      {/* Çoklu Seçim Destekli Parça Seçici Diyaloğu */}
      <EditorialDialog
        open={mobilePickerOpen}
        title="Tuvale Parça Ekle"
        subtitle="Birden fazla parçaya dokunup tek seferde tuvale ekleyebilirsiniz"
        onClose={() => {
          setPendingPickerIds([]);
          setMobilePickerOpen(false);
        }}
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-muted)] tabular-nums">
              {pendingPickerIds.length > 0
                ? `${pendingPickerIds.length} parça seçildi`
                : `${pickerGarments.length} aktif parça`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingPickerIds([]);
                  setMobilePickerOpen(false);
                }}
                className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={pendingPickerIds.length === 0}
                onClick={handleCommitPendingPicker}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:opacity-92 disabled:opacity-40 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                Seçilenleri Ekle ({pendingPickerIds.length})
              </button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <select
            aria-label="Parça kategorisi"
            value={pickerCategory}
            onChange={(e) => setPickerCategory(e.target.value as GarmentCategory | 'all')}
            className="min-h-11 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm"
          >
            <option value="all">Tüm Aktif Parçalar</option>
            {CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {pickerGarments.map((g) => {
              const alreadyOnCanvas = layers.some((l) => l.garmentId === g.id);
              const selected = pendingPickerIds.includes(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  disabled={alreadyOnCanvas}
                  aria-pressed={selected || alreadyOnCanvas}
                  onClick={() => togglePendingPickerItem(g.id)}
                  className={`relative flex flex-col items-center rounded-lg border p-2.5 text-center transition-colors cursor-pointer disabled:cursor-default ${
                    alreadyOnCanvas
                      ? 'border-[var(--border-hairline)] bg-[#F5F4F0] opacity-65'
                      : selected
                        ? 'border-[var(--accent-primary)] bg-[#F1F3F6] ring-1 ring-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-white hover:border-[var(--ink-primary)]'
                  }`}
                >
                  {(selected || alreadyOnCanvas) && (
                    <span
                      className={`absolute top-1.5 right-1.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                        alreadyOnCanvas
                          ? 'bg-[#E5E3DC] text-[var(--ink-secondary)]'
                          : 'bg-[var(--accent-primary)] text-white h-5 w-5 p-0'
                      }`}
                    >
                      {alreadyOnCanvas ? 'Tuvalde' : <Check className="h-3 w-3" />}
                    </span>
                  )}
                  <div className="aspect-[3/4] w-full flex items-center justify-center">
                    <BlobImage
                      blobId={g.processedImageBlobId}
                      alt={g.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <span className="mt-1.5 text-[11px] font-medium text-[var(--ink-primary)] leading-snug line-clamp-2">
                    {g.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </EditorialDialog>
    </div>
  );
};
