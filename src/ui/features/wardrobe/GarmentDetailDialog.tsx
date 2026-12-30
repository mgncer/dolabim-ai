import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Droplets, Heart, Scissors, Trash2 } from 'lucide-react';
import {
  ARCHIVE_REASON_LABELS,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  COLOR_ORDER,
  COLOR_PALETTE,
  CONDITION_LABELS,
  CORE_SCENARIOS,
  FABRIC_WEIGHT_LABELS,
  FIT_LABELS,
  FORMALITY_LABELS,
  formatScenarioLabel,
  LIFECYCLE_LABELS,
  PATTERN_LABELS,
  SEASON_LABELS,
  SEASON_ORDER,
  type ArchiveReason,
  type FabricWeight,
  type FitType,
  type FormalityLevel,
  type Garment,
  type GarmentCategory,
  type GarmentColorKey,
  type GarmentPattern,
  type LifecycleStatus,
  type PhysicalCondition,
  type ScenarioTag,
  type SeasonTag,
} from '../../../core/domain/garment.ts';
import { estimateGarmentCleanliness } from '../../../core/services/laundryEstimator.ts';
import { getLocalDateString } from '../../../core/services/wearLogRules.ts';
import { BlobImage } from '../../components/BlobImage.tsx';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import { uow, useWardrobeStore } from '../../state/useWardrobeStore.ts';

const CutoutStudioDialog = lazy(() =>
  import('./CutoutStudioDialog.tsx').then((m) => ({ default: m.CutoutStudioDialog })),
);

type PreviewBg = 'white' | 'dark' | 'checker';

interface GarmentDetailDialogProps {
  garment: Garment | null;
  onClose: () => void;
  onSave: (updated: Garment) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const GarmentDetailDialog: React.FC<GarmentDetailDialogProps> = ({
  garment,
  onClose,
  onSave,
  onDelete,
}) => {
  const saveGarmentCutout = useWardrobeStore((s) => s.saveGarmentCutout);
  const wearLogs = useWardrobeStore((s) => s.wearLogs);
  const weather = useWardrobeStore((s) => s.weatherSnapshot);
  const weatherHistoryByDate = useWardrobeStore((s) => s.weatherHistoryByDate);
  const lastWashedByGarmentId = useWardrobeStore((s) => s.lastWashedByGarmentId);
  const markGarmentWashed = useWardrobeStore((s) => s.markGarmentWashed);
  const moveGarmentToLaundry = useWardrobeStore((s) => s.moveGarmentToLaundry);
  const [draft, setDraft] = useState<Garment | null>(garment);
  const [previewBg, setPreviewBg] = useState<PreviewBg>('white');
  const [showOriginal, setShowOriginal] = useState(false);
  const [priceText, setPriceText] = useState('');
  const [customScenario, setCustomScenario] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [cutoutOpen, setCutoutOpen] = useState(false);
  const [cutoutOriginalBlob, setCutoutOriginalBlob] = useState<Blob | null>(null);
  const [cutoutMaskBlob, setCutoutMaskBlob] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (garment) {
      setDraft({ ...garment, seasons: [...garment.seasons], scenarios: [...garment.scenarios] });
      setPriceText(garment.purchasePrice != null ? String(garment.purchasePrice) : '');
      setShowOriginal(false);
      setPreviewBg('white');
      setConfirmDeleteOpen(false);
      setCutoutOpen(false);
      setCutoutOriginalBlob(null);
      setCutoutMaskBlob(null);
      setFormError(null);
      setCustomScenario('');
    } else {
      setDraft(null);
    }
  }, [garment]);

  const cleanliness = useMemo(
    () =>
      draft
        ? estimateGarmentCleanliness(draft, {
            wearLogs,
            lastWashedByGarmentId,
            weatherHistoryByDate,
            todayWeather: weather,
            todayDate: getLocalDateString(),
          })
        : null,
    [draft, wearLogs, lastWashedByGarmentId, weatherHistoryByDate, weather],
  );

  if (!draft) return null;

  const openCutoutStudio = async () => {
    setFormError(null);
    const [origRec, maskRec] = await Promise.all([
      uow.blobs.get(draft.originalImageBlobId),
      draft.alphaMaskBlobId ? uow.blobs.get(draft.alphaMaskBlobId) : Promise.resolve(undefined),
    ]);
    if (!origRec) {
      setFormError('Orijinal görsel dosyası bulunamadı.');
      return;
    }
    setCutoutOriginalBlob(origRec.data);
    setCutoutMaskBlob(maskRec?.data ?? null);
    setCutoutOpen(true);
  };

  const hasSeparateOriginal = draft.originalImageBlobId !== draft.processedImageBlobId;

  const toggleSeason = (season: SeasonTag) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.seasons.includes(season);
      if (exists && prev.seasons.length === 1) return prev;
      return {
        ...prev,
        seasons: exists ? prev.seasons.filter((s) => s !== season) : [...prev.seasons, season],
      };
    });
  };

  const toggleScenario = (scenario: ScenarioTag) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const exists = prev.scenarios.includes(scenario);
      if (exists && prev.scenarios.length === 1) return prev;
      return {
        ...prev,
        scenarios: exists ? prev.scenarios.filter((s) => s !== scenario) : [...prev.scenarios, scenario],
      };
    });
  };

  const addCustomScenario = () => {
    const trimmed = customScenario.trim();
    if (!trimmed) return;
    setDraft((prev) => {
      if (!prev) return prev;
      if (prev.scenarios.includes(trimmed)) return prev;
      return { ...prev, scenarios: [...prev.scenarios, trimmed] };
    });
    setCustomScenario('');
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setFormError('Parça adı boş bırakılamaz.');
      return;
    }
    const parsedPrice = priceText.trim() === '' ? undefined : Number(priceText.replace(',', '.'));
    if (parsedPrice !== undefined && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setFormError('Geçerli bir fiyat girin.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await onSave({
        ...draft,
        name: draft.name.trim(),
        purchasePrice: parsedPrice,
        archiveReason: draft.lifecycleStatus === 'archived' ? draft.archiveReason ?? 'seasonal_store' : undefined,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Kayıt sırasında hata oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickArchiveToggle = async () => {
    const nextStatus: LifecycleStatus = draft.lifecycleStatus === 'archived' ? 'active' : 'archived';
    const nextDraft: Garment = {
      ...draft,
      lifecycleStatus: nextStatus,
      archiveReason: nextStatus === 'archived' ? draft.archiveReason ?? 'seasonal_store' : undefined,
    };
    setDraft(nextDraft);
    setSaving(true);
    try {
      await onSave(nextDraft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    setSaving(true);
    try {
      await onDelete(draft.id);
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const allScenarioChoices = Array.from(new Set([...CORE_SCENARIOS, ...draft.scenarios]));
  const bgClass =
    previewBg === 'dark'
      ? 'bg-[var(--bg-contrast-check)]'
      : previewBg === 'checker'
        ? 'checkerboard-bg'
        : 'bg-[var(--bg-studio-pure)] border border-[var(--border-hairline)]';

  return (
    <>
      <EditorialDialog
        open={Boolean(garment) && !cutoutOpen && !confirmDeleteOpen}
        title={draft.name || 'Parça Detayı'}
        subtitle={`${CATEGORY_LABELS[draft.category]} · ${COLOR_PALETTE[draft.primaryColor].label}${draft.isSeedCatalog ? ' · Örnek Katalog' : ''}`}
        onClose={onClose}
        maxWidthClass="max-w-4xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleQuickArchiveToggle}
                disabled={saving}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] transition-colors cursor-pointer disabled:opacity-50"
              >
                {draft.lifecycleStatus === 'archived' ? (
                  <>
                    <ArchiveRestore className="h-4 w-4" />
                    Aktif Dolaba Al
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    Arşivle
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                disabled={saving}
                aria-label="Parçayı kalıcı olarak sil"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-[#9B2C2C] hover:bg-[#FDF2F2] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">Sil</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-xs sm:text-sm font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] transition-colors cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex min-h-[44px] items-center rounded-lg bg-[var(--accent-primary)] px-4 sm:px-5 text-xs sm:text-sm font-medium text-white hover:opacity-92 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Sol: Şeffaflık Kontrol Önizlemesi & Temizlik Durumu */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <div className={`relative aspect-[3/4] max-h-[36dvh] md:max-h-none w-full rounded-lg flex items-center justify-center p-4 sm:p-5 transition-colors ${bgClass}`}>
              <BlobImage
                blobId={showOriginal ? draft.originalImageBlobId : draft.processedImageBlobId}
                alt={draft.name}
                className="max-h-full max-w-full object-contain"
              />
              <button
                type="button"
                onClick={() => setDraft({ ...draft, isFavorite: !draft.isFavorite })}
                aria-label={draft.isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                aria-pressed={draft.isFavorite}
                className={`absolute top-2.5 right-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/90 border border-black/10 transition-colors cursor-pointer ${
                  draft.isFavorite ? 'text-[var(--accent-warm)]' : 'text-[var(--ink-secondary)]'
                }`}
              >
                <Heart className="h-4 w-4" fill={draft.isFavorite ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] p-0.5 bg-[var(--bg-canvas-editorial)]" role="group" aria-label="Önizleme zemin rengi">
                {(
                  [
                    ['white', 'Beyaz'],
                    ['dark', 'Koyu'],
                    ['checker', 'Dama'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewBg(key)}
                    aria-pressed={previewBg === key}
                    className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                      previewBg === key
                        ? 'bg-white text-[var(--ink-primary)] shadow-xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {hasSeparateOriginal && (
                <button
                  type="button"
                  onClick={() => setShowOriginal((v) => !v)}
                  className="text-xs font-medium text-[var(--accent-primary)] underline underline-offset-4 cursor-pointer"
                >
                  {showOriginal ? 'İşlenmişi Göster' : 'Orijinali Göster'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void openCutoutStudio()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent-primary)] bg-white px-4 text-xs sm:text-sm font-medium text-[var(--accent-primary)] hover:bg-[#F3F5F8] transition-colors cursor-pointer"
            >
              <Scissors className="h-4 w-4" />
              Arka Planı Temizle / Düzenle
            </button>

            {cleanliness && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
                    <Droplets className="h-3.5 w-3.5 text-[var(--accent-warm)]" />
                    {cleanliness.careMode === 'wash' ? 'Kirlilik & Yıkama Tahmini' : 'Bakım & Havalandırma'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      cleanliness.level === 'needs_wash' || cleanliness.level === 'in_laundry'
                        ? 'bg-[#FDF2F2] text-[#8B2626]'
                        : cleanliness.level === 'wash_soon'
                          ? 'bg-[#FBF6EE] text-[#6E502A]'
                          : 'bg-[#F2F6F3] text-[#1F5C3F]'
                    }`}
                  >
                    {cleanliness.badgeLabel} · %{cleanliness.soilPercent}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E5E3DC] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      cleanliness.soilPercent >= 85
                        ? 'bg-[#9B2C2C]'
                        : cleanliness.soilPercent >= 55
                          ? 'bg-[var(--accent-warm)]'
                          : 'bg-[#2E6F4E]'
                    }`}
                    style={{ width: `${cleanliness.soilPercent}%` }}
                  />
                </div>
                <p className="text-[11px] leading-snug text-[var(--ink-secondary)]">
                  {cleanliness.reason}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {draft.condition !== 'laundry' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, condition: 'laundry' });
                        void moveGarmentToLaundry(draft.id);
                      }}
                      className="inline-flex min-h-9 flex-1 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      Kirli Sepetine Al
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (draft.condition === 'laundry') {
                        setDraft({ ...draft, condition: 'good' });
                      }
                      void markGarmentWashed(draft.id);
                    }}
                    className="inline-flex min-h-9 flex-1 items-center justify-center rounded-md bg-[var(--accent-primary)] px-2.5 text-xs font-medium text-white cursor-pointer"
                  >
                    {cleanliness.careMode === 'wash' ? 'Yıkandı İşaretle' : 'Bakım Yapıldı'}
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
              Beyaz ve açık renkli parçalarda kesim kenarlarını <strong>Koyu</strong> veya <strong>Dama</strong> zeminde kontrol edebilirsiniz. Orijinal fotoğrafınız her zaman ayrı saklanır.
            </p>
          </div>

          {/* Sağ: Tüm v1 Etiket Alanları */}
          <div className="md:col-span-7 flex flex-col gap-4">
            {formError && (
              <div role="alert" className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-3.5 py-2.5 text-sm text-[#8B2626]">
                {formError}
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Parça Adı</span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Kategori</span>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as GarmentCategory })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Baskın Renk</span>
                <select
                  value={draft.primaryColor}
                  onChange={(e) => {
                    const color = e.target.value as GarmentColorKey;
                    setDraft({
                      ...draft,
                      primaryColor: color,
                      primaryColorHex: COLOR_PALETTE[color].hex,
                    });
                  }}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {COLOR_ORDER.map((key) => (
                    <option key={key} value={key}>
                      {COLOR_PALETTE[key].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Desen</span>
                <select
                  value={draft.pattern}
                  onChange={(e) => setDraft({ ...draft, pattern: e.target.value as GarmentPattern })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {Object.entries(PATTERN_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Kumaş Kalınlığı</span>
                <select
                  value={draft.fabricWeight}
                  onChange={(e) => setDraft({ ...draft, fabricWeight: e.target.value as FabricWeight })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {Object.entries(FABRIC_WEIGHT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Kalıp</span>
                <select
                  value={draft.fit}
                  onChange={(e) => setDraft({ ...draft, fit: e.target.value as FitType })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {Object.entries(FIT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Resmiyet Düzeyi</span>
                <select
                  value={draft.formality}
                  onChange={(e) => setDraft({ ...draft, formality: Number(e.target.value) as FormalityLevel })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {([1, 2, 3, 4, 5] as const).map((level) => (
                    <option key={level} value={level}>
                      {level} — {FORMALITY_LABELS[level]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Fiziksel Durum</span>
                <select
                  value={draft.condition}
                  onChange={(e) => setDraft({ ...draft, condition: e.target.value as PhysicalCondition })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {Object.entries(CONDITION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Gardırop Durumu</span>
                <select
                  value={draft.lifecycleStatus}
                  onChange={(e) => {
                    const status = e.target.value as LifecycleStatus;
                    setDraft({
                      ...draft,
                      lifecycleStatus: status,
                      archiveReason: status === 'archived' ? draft.archiveReason ?? 'seasonal_store' : undefined,
                    });
                  }}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {Object.entries(LIFECYCLE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {draft.lifecycleStatus === 'archived' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Arşiv Nedeni</span>
                <select
                  value={draft.archiveReason ?? 'seasonal_store'}
                  onChange={(e) => setDraft({ ...draft, archiveReason: e.target.value as ArchiveReason })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                >
                  {Object.entries(ARCHIVE_REASON_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Mevsimler */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Mevsimler</span>
              <div className="flex flex-wrap gap-2">
                {SEASON_ORDER.map((season) => {
                  const active = draft.seasons.includes(season);
                  return (
                    <button
                      key={season}
                      type="button"
                      onClick={() => toggleSeason(season)}
                      aria-pressed={active}
                      className={`min-h-[38px] rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                          : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                      }`}
                    >
                      {SEASON_LABELS[season]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Kullanım Alanları */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Kullanım Alanları</span>
              <div className="flex flex-wrap gap-2">
                {allScenarioChoices.map((tag) => {
                  const active = draft.scenarios.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleScenario(tag)}
                      aria-pressed={active}
                      className={`min-h-[38px] rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                          : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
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
                      addCustomScenario();
                    }
                  }}
                  placeholder="Özel etiket ekle (ör. Seyahat)"
                  className="flex-1 min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs text-[var(--ink-primary)]"
                />
                <button
                  type="button"
                  onClick={addCustomScenario}
                  className="min-h-[40px] rounded-lg border border-[var(--border-hairline)] bg-white px-3.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  Ekle
                </button>
              </div>
            </div>

            {/* İsteğe Bağlı Detaylar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Marka (isteğe bağlı)</span>
                <input
                  type="text"
                  value={draft.brand ?? ''}
                  onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Beden</span>
                <input
                  type="text"
                  value={draft.sizeLabel ?? ''}
                  onChange={(e) => setDraft({ ...draft, sizeLabel: e.target.value })}
                  placeholder="M, 48, 32/32"
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Fiyat (₺)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value)}
                  placeholder="Giyim başı maliyet"
                  className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)] tabular-nums"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">Notlar</span>
              <textarea
                rows={2}
                value={draft.notes ?? ''}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="rounded-lg border border-[var(--border-hairline)] bg-white p-3 text-sm text-[var(--ink-primary)] resize-y"
              />
            </label>
          </div>
        </div>
      </EditorialDialog>

      {/* Güvenli Silme Onay Diyaloğu (İptal varsayılan odaklı) */}
      <EditorialDialog
        open={confirmDeleteOpen}
        title="Parçayı kalıcı olarak sil?"
        subtitle="Bu işlem geri alınamaz. Parçayı saklamak isterseniz bunun yerine arşivleyebilirsiniz."
        onClose={() => setConfirmDeleteOpen(false)}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmDeleteOpen(false)}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleDeleteConfirmed}
              disabled={saving}
              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#9B2C2C] px-4 text-sm font-medium text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              Kalıcı Olarak Sil
            </button>
          </div>
        }
      >
        <p className="text-sm text-[var(--ink-secondary)]">
          <strong>{draft.name}</strong> kaydı ve yalnızca bu parçaya bağlı görsel dosyalar cihazınızdan kaldırılacaktır.
        </p>
      </EditorialDialog>

      {cutoutOpen && (
        <Suspense fallback={null}>
          <CutoutStudioDialog
            open={cutoutOpen}
            title={draft.name}
            garmentCategory={draft.category}
            originalBlob={cutoutOriginalBlob}
            initialMaskBlob={cutoutMaskBlob}
            initialRotationDeg={draft.rotationDeg}
            initialCropBox={draft.cropBox}
            onClose={() => setCutoutOpen(false)}
            onSave={async (payload) => {
              await saveGarmentCutout(draft.id, {
                processedBlob: payload.processedBlob,
                alphaMaskBlob: payload.alphaMaskBlob,
                rotationDeg: payload.rotationDeg,
                cropBox: payload.cropBox,
                aspectRatio: payload.aspectRatio,
              });
              const latest = await uow.garments.getById(draft.id);
              if (latest) {
                setDraft((prev) =>
                  prev
                    ? {
                        ...prev,
                        processedImageBlobId: latest.processedImageBlobId,
                        alphaMaskBlobId: latest.alphaMaskBlobId,
                        rotationDeg: latest.rotationDeg,
                        cropBox: latest.cropBox,
                        aspectRatio: latest.aspectRatio,
                        updatedAt: latest.updatedAt,
                      }
                    : prev,
                );
              }
            }}
          />
        </Suspense>
      )}
    </>
  );
};
