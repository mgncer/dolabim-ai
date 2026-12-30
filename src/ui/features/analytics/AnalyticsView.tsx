import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarCheck,
  Check,
  Clock,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ARCHIVE_REASON_LABELS,
  CATEGORY_LABELS,
  CORE_SCENARIOS,
  formatScenarioLabel,
  SEASON_LABELS,
  type Garment,
  type ScenarioTag,
} from '../../../core/domain/garment.ts';
import type { WearLog } from '../../../core/domain/wearLog.ts';
import {
  evaluateCullingCandidates,
  evaluateFirstDayQuickScan,
  type CullingDecision,
  type FirstDayScanAnswers,
} from '../../../core/services/cullingEngine.ts';
import {
  computeWearAnalytics,
  getLocalDateString,
} from '../../../core/services/wearLogRules.ts';
import { BlobImage } from '../../components/BlobImage.tsx';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';
import { NeedsSection } from './NeedsSection.tsx';

type AnalyticsSubTab = 'log' | 'analytics' | 'culling' | 'needs';

function formatCurrencyTry(value: number): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: value >= 100 ? 0 : 2,
  }).format(value);
}

function formatDateTr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

export const AnalyticsView: React.FC = () => {
  const garments = useWardrobeStore((s) => s.garments);
  const outfits = useWardrobeStore((s) => s.outfits);
  const wearLogs = useWardrobeStore((s) => s.wearLogs);
  const needs = useWardrobeStore((s) => s.needs);
  const profile = useWardrobeStore((s) => s.profile);
  const logWear = useWardrobeStore((s) => s.logWear);
  const deleteWearLog = useWardrobeStore((s) => s.deleteWearLog);
  const applyCullingDecision = useWardrobeStore((s) => s.applyCullingDecision);
  const updateCullingThresholds = useWardrobeStore((s) => s.updateCullingThresholds);

  const [subTab, setSubTab] = useState<AnalyticsSubTab>('log');

  // Wear log form state
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [logMode, setLogMode] = useState<'outfit' | 'pieces'>(() =>
    outfits.length > 0 ? 'outfit' : 'pieces',
  );
  const [logDate, setLogDate] = useState<string>(() => getLocalDateString());
  const [logScenario, setLogScenario] = useState<ScenarioTag>('work');
  const [customScenario, setCustomScenario] = useState('');
  const [selectedOutfitId, setSelectedOutfitId] = useState<string>('');
  const [selectedGarmentIds, setSelectedGarmentIds] = useState<string[]>([]);
  const [logNotes, setLogNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateConflict, setDuplicateConflict] = useState<{
    message: string;
    log: WearLog;
  } | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Threshold draft state (kept in sync with persisted profile)
  const [minWeeksDraft, setMinWeeksDraft] = useState<string>(
    String(profile.cullingThresholds.minWeeksInSeason),
  );
  const [maxWearsDraft, setMaxWearsDraft] = useState<string>(
    String(profile.cullingThresholds.maxWearsToFlag),
  );
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [thresholdSaving, setThresholdSaving] = useState(false);

  useEffect(() => {
    setMinWeeksDraft(String(profile.cullingThresholds.minWeeksInSeason));
    setMaxWearsDraft(String(profile.cullingThresholds.maxWearsToFlag));
  }, [profile.cullingThresholds.minWeeksInSeason, profile.cullingThresholds.maxWearsToFlag]);

  // First-day quick scan dialog state (queue snapshot prevents index skip on archive)
  const [quickScanOpen, setQuickScanOpen] = useState(false);
  const [scanQueueIds, setScanQueueIds] = useState<string[]>([]);
  const [scanIndex, setScanIndex] = useState(0);
  const [scanAnswers, setScanAnswers] = useState<FirstDayScanAnswers>({
    wornInLast12Months: true,
    fitsWell: true,
    wouldBuyAgain: true,
  });

  const garmentById = useMemo(() => {
    const map = new Map<string, Garment>();
    for (const g of garments) map.set(g.id, g);
    return map;
  }, [garments]);

  const outfitById = useMemo(() => {
    const map = new Map<string, (typeof outfits)[number]>();
    for (const o of outfits) map.set(o.id, o);
    return map;
  }, [outfits]);

  const activeGarments = useMemo(
    () => garments.filter((g) => g.lifecycleStatus !== 'archived'),
    [garments],
  );

  const trialGarments = useMemo(
    () => garments.filter((g) => g.lifecycleStatus === 'try_30_days'),
    [garments],
  );

  const archivedGarments = useMemo(
    () => garments.filter((g) => g.lifecycleStatus === 'archived'),
    [garments],
  );

  const analytics = useMemo(
    () => computeWearAnalytics(garments, wearLogs, outfits),
    [garments, wearLogs, outfits],
  );

  const culling = useMemo(
    () => evaluateCullingCandidates(garments, wearLogs, profile.cullingThresholds),
    [garments, wearLogs, profile.cullingThresholds],
  );

  const customScenariosInUse = useMemo(() => {
    const extra = new Set<string>();
    for (const o of outfits) {
      for (const s of o.scenarios) {
        if (!CORE_SCENARIOS.includes(s)) extra.add(s);
      }
    }
    for (const l of wearLogs) {
      if (!CORE_SCENARIOS.includes(l.scenario)) extra.add(l.scenario);
    }
    if (logScenario && !CORE_SCENARIOS.includes(logScenario)) {
      extra.add(logScenario);
    }
    return Array.from(extra);
  }, [outfits, wearLogs, logScenario]);

  const scenarioOptions = useMemo(
    () => [...CORE_SCENARIOS, ...customScenariosInUse],
    [customScenariosInUse],
  );

  const currentScanGarment = scanQueueIds[scanIndex] ? garmentById.get(scanQueueIds[scanIndex]) ?? null : null;
  const scanTotalCount = scanQueueIds.length;
  const scanSuggestion = useMemo(
    () => evaluateFirstDayQuickScan(scanAnswers),
    [scanAnswers],
  );

  const resetLogForm = () => {
    setEditingLogId(null);
    setLogDate(getLocalDateString());
    setLogScenario('work');
    setCustomScenario('');
    setSelectedOutfitId('');
    setSelectedGarmentIds([]);
    setLogNotes('');
    setFormError(null);
    setDuplicateConflict(null);
  };

  const loadLogIntoForm = (log: WearLog) => {
    setEditingLogId(log.id);
    setLogDate(log.date);
    setLogScenario(log.scenario);
    setLogNotes(log.notes ?? '');
    if (log.outfitId && outfitById.has(log.outfitId)) {
      setLogMode('outfit');
      setSelectedOutfitId(log.outfitId);
      setSelectedGarmentIds(log.garmentIds);
    } else {
      setLogMode('pieces');
      setSelectedOutfitId('');
      setSelectedGarmentIds(log.garmentIds);
    }
    setFormError(null);
    setDuplicateConflict(null);
    setFormSuccess(null);
    setSubTab('log');
  };

  const toggleGarmentSelection = (id: string) => {
    setSelectedGarmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setFormError(null);
    setDuplicateConflict(null);
  };

  const handleSelectOutfit = (outfitId: string) => {
    setSelectedOutfitId(outfitId);
    const chosen = outfitById.get(outfitId);
    if (chosen) {
      setSelectedGarmentIds(chosen.layers.map((l) => l.garmentId));
      if (chosen.scenarios[0] && !editingLogId) {
        setLogScenario(chosen.scenarios[0]);
      }
    } else {
      setSelectedGarmentIds([]);
    }
    setFormError(null);
    setDuplicateConflict(null);
  };

  const handleAddCustomScenario = () => {
    const trimmed = customScenario.trim();
    if (!trimmed) return;
    setLogScenario(trimmed);
    setCustomScenario('');
  };

  const handleSubmitWearLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setDuplicateConflict(null);
    setFormSuccess(null);

    const effectiveOutfitId = logMode === 'outfit' ? selectedOutfitId || undefined : undefined;
    const effectiveGarmentIds =
      logMode === 'outfit' && effectiveOutfitId
        ? Array.from(new Set(outfitById.get(effectiveOutfitId)?.layers.map((l) => l.garmentId) ?? []))
        : Array.from(new Set(selectedGarmentIds));

    if (effectiveGarmentIds.length === 0) {
      setFormError(
        logMode === 'outfit'
          ? 'Lütfen kayıtlı bir kombin seçin veya "Tekil / Özel Parçalar" moduna geçin.'
          : 'En az 1 kıyafet parçası seçmelisiniz.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await logWear({
        id: editingLogId ?? undefined,
        date: logDate,
        scenario: logScenario,
        outfitId: effectiveOutfitId,
        garmentIds: effectiveGarmentIds,
        notes: logNotes,
      });

      if (!res.ok) {
        if (res.duplicate && res.conflictingLog) {
          setDuplicateConflict({
            message:
              res.message ??
              'Bu kombini bu tarihte ve senaryoda zaten kaydettiniz. Mevcut kaydı düzenleyebilirsiniz.',
            log: res.conflictingLog,
          });
        } else {
          setFormError(res.message ?? 'Giyim kaydı eklenemedi.');
        }
        return;
      }

      setFormSuccess(
        editingLogId
          ? 'Giyim kaydı güncellendi.'
          : `${formatDateTr(logDate)} · ${formatScenarioLabel(logScenario)} için kaydedildi.`,
      );
      resetLogForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Giyim kaydı kaydedilemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    setThresholdError(null);
    const weeksStr = minWeeksDraft.trim();
    const wearsStr = maxWearsDraft.trim();
    if (!weeksStr || !wearsStr) {
      setThresholdError('Lütfen her iki eşik alanını da doldurun.');
      return;
    }
    const weeks = Number(weeksStr);
    const wears = Number(wearsStr);
    if (!Number.isFinite(weeks) || !Number.isFinite(wears) || weeks < 1 || wears < 0) {
      setThresholdError('Geçerli sayısal eşik değerleri girin.');
      return;
    }
    setThresholdSaving(true);
    try {
      await updateCullingThresholds(weeks, wears);
    } finally {
      setThresholdSaving(false);
    }
  };

  const handleStartQuickScan = () => {
    setScanQueueIds(activeGarments.map((g) => g.id));
    setScanIndex(0);
    setScanAnswers({
      wornInLast12Months: true,
      fitsWell: true,
      wouldBuyAgain: true,
    });
    setQuickScanOpen(true);
  };

  const handleApplyScanDecision = async (decision: CullingDecision) => {
    if (!currentScanGarment) return;
    await applyCullingDecision(currentScanGarment.id, decision);
    if (scanIndex + 1 < scanQueueIds.length) {
      setScanIndex((prev) => prev + 1);
      setScanAnswers({
        wornInLast12Months: true,
        fitsWell: true,
        wouldBuyAgain: true,
      });
    } else {
      setQuickScanOpen(false);
    }
  };

  const prefillSingleGarmentLog = (garmentId: string) => {
    setEditingLogId(null);
    setLogMode('pieces');
    setSelectedOutfitId('');
    setSelectedGarmentIds([garmentId]);
    setLogDate(getLocalDateString());
    setFormError(null);
    setDuplicateConflict(null);
    setFormSuccess(null);
    setSubTab('log');
  };

  const maxScenarioCount = Math.max(
    1,
    ...analytics.scenarioBreakdown.map((item) => item.count),
  );

  return (
    <div className="flex flex-col gap-5 pb-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-warm)]">
            Kullanım & Sadeleştirme
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-3xl font-medium text-[var(--ink-primary)]">
            Giydim, Analiz, Eleme ve İhtiyaçlar
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)] max-w-2xl">
            Gerçek kullanım sıklığınızı kaydedin, giyim başı maliyeti takip edin, mevsim-duyarlı eleme yapın ve gardırobunuzdaki yapısal eksikleri görün.
          </p>
        </div>

        <nav
          aria-label="Analiz bölümleri"
          className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-1"
        >
          {(
            [
              { id: 'log', label: `Giydim (${wearLogs.length})` },
              { id: 'analytics', label: 'Analiz' },
              { id: 'culling', label: 'Sadeleştirme' },
              { id: 'needs', label: `İhtiyaçlar (${needs.length})` },
            ] as const
          ).map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setSubTab(item.id)}
                className={`min-h-11 px-2.5 sm:px-3.5 rounded-md text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[#F3F1EC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* SUB-TAB 1: GİYDİM GÜNLÜĞÜ */}
      {subTab === 'log' && (
        <section className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitWearLog}
            className="lg:col-span-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                  {editingLogId ? 'Giyim Kaydını Düzenle' : 'Giyim Kaydı Ekle'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Aynı gün farklı senaryolara (ör. İş ve Tiyatro) izin verilir; çift kayıt otomatik önlenir.
                </p>
              </div>
              {editingLogId && (
                <button
                  type="button"
                  onClick={resetLogForm}
                  className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4 cursor-pointer shrink-0"
                >
                  İptal
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 rounded-lg border border-[var(--border-hairline)] p-1 bg-[var(--bg-canvas-editorial)]">
              <button
                type="button"
                onClick={() => {
                  setLogMode('outfit');
                  setFormError(null);
                  setDuplicateConflict(null);
                }}
                className={`min-h-10 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  logMode === 'outfit'
                    ? 'bg-[var(--bg-studio-pure)] text-[var(--ink-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Kayıtlı Kombin ({outfits.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogMode('pieces');
                  setSelectedOutfitId('');
                  setFormError(null);
                  setDuplicateConflict(null);
                }}
                className={`min-h-10 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  logMode === 'pieces'
                    ? 'bg-[var(--bg-studio-pure)] text-[var(--ink-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Tekil / Özel Parçalar
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="wear-date" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Tarih (geçmiş gün seçebilirsiniz)
              </label>
              <input
                id="wear-date"
                type="date"
                value={logDate}
                onChange={(e) => {
                  setLogDate(e.target.value);
                  setDuplicateConflict(null);
                }}
                required
                className="w-full min-h-11 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] px-3 text-sm text-[var(--ink-primary)] tabular-nums"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--ink-secondary)]">
                Kullanım Senaryosu
              </span>
              <div className="flex flex-wrap gap-2">
                {scenarioOptions.map((scenario) => {
                  const selected = logScenario === scenario;
                  return (
                    <button
                      key={scenario}
                      type="button"
                      onClick={() => {
                        setLogScenario(scenario);
                        setDuplicateConflict(null);
                      }}
                      className={`min-h-10 px-3.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                      }`}
                    >
                      {formatScenarioLabel(scenario)}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customScenario}
                  onChange={(e) => setCustomScenario(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomScenario();
                    }
                  }}
                  placeholder="Özel senaryo (ör. Seyahat)"
                  className="flex-1 min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomScenario}
                  className="min-h-10 px-3 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  Ekle
                </button>
              </div>
            </div>

            {logMode === 'outfit' ? (
              <div className="space-y-2">
                <label htmlFor="wear-outfit" className="block text-xs font-medium text-[var(--ink-secondary)]">
                  Kombin Seçin
                </label>
                {outfits.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border-hairline)] p-3 text-xs text-[var(--ink-muted)]">
                    Henüz kayıtlı kombin yok. Stüdyo sekmesinden kombin oluşturabilir veya &ldquo;Tekil / Özel Parçalar&rdquo; modunu kullanabilirsiniz.
                  </p>
                ) : (
                  <select
                    id="wear-outfit"
                    value={selectedOutfitId}
                    onChange={(e) => handleSelectOutfit(e.target.value)}
                    className="w-full min-h-11 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] px-3 text-sm text-[var(--ink-primary)]"
                  >
                    <option value="">Kombin seçin…</option>
                    {outfits.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.layers.length} parça · {o.scenarios.map(formatScenarioLabel).join(', ')})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    Aktif Parçalar ({selectedGarmentIds.length} seçili)
                  </span>
                  {selectedGarmentIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedGarmentIds([])}
                      className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      Temizle
                    </button>
                  )}
                </div>
                <div className="max-h-64 overflow-y-auto overscroll-contain grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1">
                  {activeGarments.map((g) => {
                    const checked = selectedGarmentIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => toggleGarmentSelection(g.id)}
                        className={`relative flex flex-col items-center rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                          checked
                            ? 'border-[var(--accent-primary)] bg-[#F1F3F6]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] hover:border-[#C9C5BC]'
                        }`}
                      >
                        {checked && (
                          <span className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        <div className="h-16 w-full flex items-center justify-center">
                          <BlobImage
                            blobId={g.processedImageBlobId}
                            alt={g.name}
                            className="max-h-16 max-w-full object-contain"
                          />
                        </div>
                        <span className="mt-1.5 w-full text-[11px] font-medium text-[var(--ink-primary)] line-clamp-2 leading-tight">
                          {g.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="wear-notes" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Not (isteğe bağlı)
              </label>
              <input
                id="wear-notes"
                type="text"
                value={logNotes}
                onChange={(e) => setLogNotes(e.target.value)}
                placeholder="Ör. Serin hava, yağmur yoktu"
                className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
              />
            </div>

            {duplicateConflict && (
              <div
                role="alert"
                className="rounded-lg border border-[#D8C7AE] bg-[#FBF6EE] p-3 text-xs text-[#5B4323] space-y-2"
              >
                <p className="font-medium">{duplicateConflict.message}</p>
                <p className="text-[11px]">
                  Çakışan kayıt: {formatDateTr(duplicateConflict.log.date)} ·{' '}
                  {formatScenarioLabel(duplicateConflict.log.scenario)} ({duplicateConflict.log.garmentIds.length} parça)
                </p>
                <button
                  type="button"
                  onClick={() => loadLogIntoForm(duplicateConflict.log)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[#C6AF8D] bg-white px-3 text-xs font-medium text-[#5B4323] hover:bg-[#F6EDE0] cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Mevcut Kaydı Düzenle
                </button>
              </div>
            )}

            {formError && (
              <p role="alert" className="text-xs text-[#8F2D2D]">
                {formError}
              </p>
            )}

            {formSuccess && (
              <p className="text-xs font-medium text-[#2E5E4E]">
                {formSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-12 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:bg-[#16202F] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <CalendarCheck className="h-4 w-4" />
              {editingLogId ? 'Kaydı Güncelle' : 'Giyim Kaydını Ekle'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                Geçmiş Giyim Kayıtları
              </h2>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {wearLogs.length} kayıt · {analytics.uniqueWearDays} farklı gün
              </span>
            </div>

            {wearLogs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-8 text-center">
                <p className="font-editorial text-lg text-[var(--ink-primary)]">
                  Henüz giyim kaydı yok
                </p>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
                  Bugün giydiğiniz kombini veya tek bir parçayı giriş formundan kaydederek gerçek kullanım analizini başlatabilirsiniz.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)]">
                {wearLogs.map((log) => {
                  const linkedOutfit = log.outfitId ? outfitById.get(log.outfitId) : undefined;
                  const resolvedGarments = log.garmentIds
                    .map((id) => garmentById.get(id))
                    .filter((g): g is Garment => Boolean(g));
                  const isConfirmingDelete = confirmDeleteId === log.id;

                  return (
                    <li key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3.5">
                      <div className="flex -space-x-2 shrink-0">
                        {resolvedGarments.slice(0, 4).map((g) => (
                          <div
                            key={g.id}
                            className="h-12 w-10 rounded-md border border-[var(--border-hairline)] bg-white p-0.5 flex items-center justify-center"
                          >
                            <BlobImage
                              blobId={g.processedImageBlobId}
                              alt={g.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                        ))}
                        {resolvedGarments.length > 4 && (
                          <div className="h-12 w-10 rounded-md border border-[var(--border-hairline)] bg-[#F5F3EE] flex items-center justify-center text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums">
                            +{resolvedGarments.length - 4}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-medium text-[var(--ink-primary)] tabular-nums">
                            {formatDateTr(log.date)}
                          </span>
                          <span className="text-xs text-[var(--accent-warm)] font-medium">
                            {formatScenarioLabel(log.scenario)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)] truncate">
                          {linkedOutfit
                            ? linkedOutfit.name
                            : resolvedGarments.map((g) => g.name).join(', ') || `${log.garmentIds.length} parça`}
                        </p>
                        {log.notes && (
                          <p className="mt-0.5 text-xs text-[var(--ink-muted)] italic">
                            &ldquo;{log.notes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => loadLogIntoForm(log)}
                          aria-label="Kaydı düzenle"
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Düzenle
                        </button>
                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteWearLog(log.id);
                                setConfirmDeleteId(null);
                                if (editingLogId === log.id) resetLogForm();
                              }}
                              className="inline-flex min-h-10 items-center rounded-lg bg-[#8F2D2D] px-3 text-xs font-medium text-white hover:bg-[#732323] cursor-pointer"
                            >
                              Sil
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border-hairline)] px-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer"
                            >
                              Vazgeç
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(log.id)}
                            aria-label="Kaydı sil"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[#8F2D2D] hover:border-[#E2C2C2] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* SUB-TAB 2: ANALİZ */}
      {subTab === 'analytics' && (
        <section className="mt-6 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Toplam Giyim Kaydı</p>
              <p className="mt-1 font-editorial text-3xl font-medium text-[var(--ink-primary)] tabular-nums">
                {analytics.totalLogs}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)] tabular-nums">
                {analytics.uniqueWearDays} farklı gün · {analytics.uniqueCombinations} farklı kombin
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Kombin Çeşitliliği</p>
              <p className="mt-1 font-editorial text-3xl font-medium text-[var(--ink-primary)] tabular-nums">
                {analytics.diversityScore}
                <span className="text-base text-[var(--ink-muted)] font-sans"> / 100</span>
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Kapsam ve tekrar etmeyen kombin dengesi
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Aktif Dolap Kapsamı</p>
              <p className="mt-1 font-editorial text-3xl font-medium text-[var(--ink-primary)] tabular-nums">
                %{analytics.activeCoveragePct}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)] tabular-nums">
                {analytics.wornActiveCount} / {analytics.activeGarmentCount} aktif parça giyildi
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-4">
              <p className="text-xs text-[var(--ink-muted)]">Unutulan Parçalar</p>
              <p className="mt-1 font-editorial text-3xl font-medium text-[var(--ink-primary)] tabular-nums">
                {analytics.forgotten.length}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Hiç giyilmemiş veya 30+ gün bekleyen
              </p>
            </div>
          </div>

          {/* Scenario Breakdown */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5">
            <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
              Senaryo Dağılımı
            </h2>
            {analytics.scenarioBreakdown.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--ink-muted)]">
                Giyim kaydı eklediğinizde kullanım senaryolarınız burada özetlenir.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {analytics.scenarioBreakdown.map((item) => {
                  const pct = Math.round((item.count / maxScenarioCount) * 100);
                  return (
                    <div key={item.scenario} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--ink-primary)]">
                          {formatScenarioLabel(item.scenario)}
                        </span>
                        <span className="text-[var(--ink-secondary)] tabular-nums">
                          {item.count} kez
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F1EFEA] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Most / Least Worn */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5">
              <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                En Sık Giyilenler
              </h2>
              {analytics.mostWorn.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  Henüz giyim kaydı bulunmuyor.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                  {analytics.mostWorn.map((stat) => (
                    <li key={stat.garment.id} className="py-2.5 flex items-center gap-3">
                      <div className="h-12 w-10 shrink-0 flex items-center justify-center rounded bg-[var(--bg-canvas-editorial)] p-0.5">
                        <BlobImage
                          blobId={stat.garment.processedImageBlobId}
                          alt={stat.garment.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                          {stat.garment.name}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          Son: {stat.lastWornDate ? formatDateTr(stat.lastWornDate) : '—'}
                        </p>
                      </div>
                      <span className="text-sm font-medium text-[var(--ink-primary)] tabular-nums shrink-0">
                        {stat.wearCount}×
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5">
              <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                En Az Giyilenler
              </h2>
              {analytics.leastWorn.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--ink-muted)]">
                  Aktif dolabınızda parça yok.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
                  {analytics.leastWorn.map((stat) => (
                    <li key={stat.garment.id} className="py-2.5 flex items-center gap-3">
                      <div className="h-12 w-10 shrink-0 flex items-center justify-center rounded bg-[var(--bg-canvas-editorial)] p-0.5">
                        <BlobImage
                          blobId={stat.garment.processedImageBlobId}
                          alt={stat.garment.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                          {stat.garment.name}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {CATEGORY_LABELS[stat.garment.category]}
                        </p>
                      </div>
                      <span className="text-sm font-medium text-[var(--ink-secondary)] tabular-nums shrink-0">
                        {stat.wearCount}×
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Forgotten Items */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                Unutulan Parçalar
              </h2>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {analytics.forgotten.length} parça
              </span>
            </div>
            {analytics.forgotten.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--ink-secondary)]">
                Harika — tüm aktif parçalarınız son 30 gün içinde giyilmiş.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {analytics.forgotten.slice(0, 9).map((stat) => (
                  <div
                    key={stat.garment.id}
                    className="flex items-center gap-3 rounded-lg border border-[var(--border-hairline)] p-2.5"
                  >
                    <div className="h-14 w-11 shrink-0 flex items-center justify-center">
                      <BlobImage
                        blobId={stat.garment.processedImageBlobId}
                        alt={stat.garment.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--ink-primary)] line-clamp-2">
                        {stat.garment.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                        {stat.lastWornDate === null
                          ? 'Henüz giyilmedi'
                          : `${stat.daysSinceLastWear} gündür giyilmedi`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => prefillSingleGarmentLog(stat.garment.id)}
                      className="min-h-11 shrink-0 rounded-md border border-[var(--border-hairline)] px-2.5 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      Giydim
                    </button>
                  </div>
                ))}
              </div>
            )}
            {analytics.forgotten.length > 9 && (
              <p className="mt-3 text-xs text-[var(--ink-muted)]">
                İlk 9 parça gösteriliyor; kalan {analytics.forgotten.length - 9} parçayı
                Sadeleştirme sekmesinde görebilirsiniz.
              </p>
            )}
          </div>

          {/* Cost Per Wear */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5">
            <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
              Giyim Başı Maliyet
            </h2>
            {analytics.costPerWearLeaderboard.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--ink-muted)]">
                İsteğe bağlı alış fiyatını Dolap sekmesinde parça detayına girip en az 1 giyim kaydı eklediğinizde giyim başı maliyet burada hesaplanır.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-left text-xs font-medium text-[var(--ink-muted)]">
                      <th className="py-2 pr-3">Parça</th>
                      <th className="py-2 px-3 text-right">Fiyat</th>
                      <th className="py-2 px-3 text-right">Giyim</th>
                      <th className="py-2 pl-3 text-right">Giyim Başı</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {analytics.costPerWearLeaderboard.map((stat) => (
                      <tr key={stat.garment.id}>
                        <td className="py-2.5 pr-3 text-[var(--ink-primary)] font-medium">
                          {stat.garment.name}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--ink-secondary)] tabular-nums">
                          {stat.garment.purchasePrice !== undefined
                            ? formatCurrencyTry(stat.garment.purchasePrice)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--ink-secondary)] tabular-nums">
                          {stat.wearCount}×
                        </td>
                        <td className="py-2.5 pl-3 text-right font-medium text-[var(--accent-primary)] tabular-nums">
                          {stat.costPerWear !== null ? formatCurrencyTry(stat.costPerWear) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </section>
      )}

      {/* SUB-TAB 4: BOŞLUK & İHTİYAÇLAR */}
      {subTab === 'needs' && <NeedsSection />}

      {/* SUB-TAB 3: SADELEŞTİRME */}
      {subTab === 'culling' && (
        <section className="mt-6 space-y-6">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--accent-warm)]">
                Aktif Mevsim: {SEASON_LABELS[culling.currentSeason]}
              </p>
              <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                Mevsim-Duyarlı Sadeleştirme
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Mevsim dışı{' '}
                <strong className="font-medium text-[var(--ink-primary)] tabular-nums">
                  {culling.offSeasonProtectedCount}
                </strong>{' '}
                parça korunuyor (kışlık mont yazın aday olmaz). Hiçbir parça kalıcı silinmez; kararınız geri alınabilir Arşiv&apos;e taşır.
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartQuickScan}
              disabled={activeGarments.length === 0}
              className="min-h-11 shrink-0 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:bg-[#16202F] disabled:opacity-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <Sparkles className="h-4 w-4" />
              İlk Gün Hızlı Tarama
            </button>
          </div>

          <form
            onSubmit={handleSaveThresholds}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-4 flex flex-col sm:flex-row sm:items-end gap-4"
          >
            <div className="flex-1 space-y-1">
              <label htmlFor="cull-weeks" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Kendi mevsiminde en az takip süresi (hafta)
              </label>
              <input
                id="cull-weeks"
                type="number"
                min={1}
                max={52}
                value={minWeeksDraft}
                onChange={(e) => setMinWeeksDraft(e.target.value)}
                className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm tabular-nums"
              />
            </div>
            <div className="flex-1 space-y-1">
              <label htmlFor="cull-wears" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Aday göstermek için en fazla giyim sayısı
              </label>
              <input
                id="cull-wears"
                type="number"
                min={0}
                max={20}
                value={maxWearsDraft}
                onChange={(e) => setMaxWearsDraft(e.target.value)}
                className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={thresholdSaving}
              className="min-h-10 px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:bg-[#EFECE5] cursor-pointer"
            >
              Eşikleri Kaydet
            </button>
            {thresholdError && (
              <p role="alert" className="text-xs text-[#8F2D2D] sm:col-span-full">
                {thresholdError}
              </p>
            )}
          </form>

          {!culling.hasSufficientData ? (
            <div className="rounded-xl border border-dashed border-[#D5C9B6] bg-[#FBF9F4] p-6 space-y-2">
              <div className="flex items-center gap-2 text-[#6B5335]">
                <Clock className="h-4 w-4 shrink-0" />
                <h3 className="text-sm font-medium">Yetersiz mevsimsel veri</h3>
              </div>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                {culling.insufficientDataMessage}
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                İlk günden dolabınızı sadeleştirmek dilerseniz yukarıdaki &ldquo;İlk Gün Hızlı Tarama&rdquo; akışını başlatabilirsiniz.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                Elenmeye Aday Parçalar ({culling.candidates.length})
              </h3>
              {culling.candidates.length === 0 ? (
                <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 text-sm text-[var(--ink-secondary)]">
                  Şu an belirlediğiniz eşiklere göre elenmeye aday parça bulunmuyor.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)]">
                  {culling.candidates.map((cand) => (
                    <li
                      key={cand.garment.id}
                      className="p-4 flex flex-col md:flex-row md:items-center gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="h-16 w-14 shrink-0 flex items-center justify-center rounded bg-[var(--bg-canvas-editorial)] p-1">
                          <BlobImage
                            blobId={cand.garment.processedImageBlobId}
                            alt={cand.garment.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                            {cand.garment.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                            {cand.reason}
                          </p>
                        </div>
                      </div>
                      <CullingActionButtons
                        onSelect={(decision) => void applyCullingDecision(cand.garment.id, decision)}
                      />
                    </li>
                  ))}
                </ul>
              )}

            </div>
          )}

          {culling.specialOccasionReview.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="font-editorial text-lg font-medium text-[var(--ink-primary)]">
                Özel Gün Parçaları (Yıllık Değerlendirme)
              </h3>
              <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)]">
                {culling.specialOccasionReview.map((cand) => (
                  <li
                    key={cand.garment.id}
                    className="p-4 flex flex-col md:flex-row md:items-center gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="h-14 w-12 shrink-0 flex items-center justify-center rounded bg-[var(--bg-canvas-editorial)] p-1">
                        <BlobImage
                          blobId={cand.garment.processedImageBlobId}
                          alt={cand.garment.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--ink-primary)] truncate">
                          {cand.garment.name}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {cand.reason}
                        </p>
                      </div>
                    </div>
                    <CullingActionButtons
                      onSelect={(decision) => void applyCullingDecision(cand.garment.id, decision)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 30 Gün Dene & Arşiv Özeti */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 space-y-3">
              <h3 className="font-editorial text-lg font-medium text-[var(--ink-primary)]">
                30 Gün Denemede ({trialGarments.length})
              </h3>
              {trialGarments.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  Şu an 30 gün deneme listesinde parça yok.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {trialGarments.map((g) => (
                    <li key={g.id} className="py-2 flex items-center justify-between gap-2">
                      <span className="text-sm text-[var(--ink-primary)] truncate">{g.name}</span>
                      <button
                        type="button"
                        onClick={() => void applyCullingDecision(g.id, 'keep')}
                        className="min-h-10 shrink-0 rounded-md border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                      >
                        Aktifte Tut
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 space-y-3">
              <h3 className="font-editorial text-lg font-medium text-[var(--ink-primary)] inline-flex items-center gap-2">
                <Archive className="h-4 w-4 text-[var(--ink-muted)]" />
                Arşiv ({archivedGarments.length})
              </h3>
              {archivedGarments.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  Bağışla veya Sat kararı verdiğiniz parçalar silinmeden buraya taşınır ve her zaman geri alınabilir.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {archivedGarments.map((g) => (
                    <li key={g.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm text-[var(--ink-primary)] truncate">{g.name}</p>
                        {g.archiveReason && (
                          <p className="text-[11px] text-[var(--ink-muted)]">
                            {ARCHIVE_REASON_LABELS[g.archiveReason]}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void applyCullingDecision(g.id, 'keep')}
                        className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Geri Al
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* First-Day Quick Scan Dialog */}
      <EditorialDialog
        open={quickScanOpen}
        title="İlk Gün Hızlı Tarama"
        subtitle={
          currentScanGarment
            ? `Parça ${scanIndex + 1} / ${scanTotalCount} — ${currentScanGarment.name}`
            : 'Aktif dolabınızdaki tüm parçalar tarandı.'
        }
        onClose={() => setQuickScanOpen(false)}
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={scanIndex === 0}
              onClick={() => setScanIndex((i) => Math.max(0, i - 1))}
              className="min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] disabled:opacity-40 cursor-pointer"
            >
              Önceki
            </button>
            <button
              type="button"
              onClick={() => {
                if (scanIndex + 1 < scanTotalCount) {
                  setScanIndex((i) => i + 1);
                } else {
                  setQuickScanOpen(false);
                }
              }}
              className="min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] cursor-pointer"
            >
              {scanIndex + 1 < scanTotalCount ? 'Atla' : 'Bitir'}
            </button>
          </div>
        }
      >
        {currentScanGarment && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="h-36 w-32 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white p-2 flex items-center justify-center">
                <BlobImage
                  blobId={currentScanGarment.processedImageBlobId}
                  alt={currentScanGarment.name}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-xs text-[var(--accent-warm)]">
                  {CATEGORY_LABELS[currentScanGarment.category]}
                </p>
                <h2 className="mt-0.5 font-editorial text-xl font-medium text-[var(--ink-primary)]">
                  {currentScanGarment.name}
                </h2>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Üç soruyu yanıtlayın; sistem kural bazlı bir karar önerir, son söz sizdedir.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <QuickScanToggle
                question="Son 12 ayda giydin mi?"
                value={scanAnswers.wornInLast12Months}
                onChange={(v) => setScanAnswers((a) => ({ ...a, wornInLast12Months: v }))}
              />
              <QuickScanToggle
                question="Üstüne tam oluyor mu?"
                value={scanAnswers.fitsWell}
                onChange={(v) => setScanAnswers((a) => ({ ...a, fitsWell: v }))}
              />
              <QuickScanToggle
                question="Bugün mağazada görsen yine alır mıydın?"
                value={scanAnswers.wouldBuyAgain}
                onChange={(v) => setScanAnswers((a) => ({ ...a, wouldBuyAgain: v }))}
              />
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3.5">
              <p className="text-xs font-medium text-[var(--ink-primary)]">
                Öneri:{' '}
                {scanSuggestion.suggestion === 'keep'
                  ? 'Tut'
                  : scanSuggestion.suggestion === 'try_30_days'
                    ? '30 Gün Dene'
                    : 'Arşive Ayır (Bağışla / Sat)'}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                {scanSuggestion.reason}
              </p>
            </div>

            <CullingActionButtons
              fullWidth
              onSelect={(decision) => void handleApplyScanDecision(decision)}
            />
          </div>
        )}
      </EditorialDialog>
    </div>
  );
};

interface CullingActionButtonsProps {
  onSelect: (decision: CullingDecision) => void;
  fullWidth?: boolean;
}

function CullingActionButtons({ onSelect, fullWidth = false }: CullingActionButtonsProps) {
  return (
    <div className={`grid grid-cols-2 sm:flex sm:flex-wrap gap-2 ${fullWidth ? 'w-full' : 'shrink-0'}`}>
      <button
        type="button"
        onClick={() => onSelect('keep')}
        className="min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer flex-1 sm:flex-none"
      >
        Tut
      </button>
      <button
        type="button"
        onClick={() => onSelect('try_30_days')}
        className="min-h-10 rounded-lg border border-[#D4C3A8] bg-[#FBF6EE] px-3 text-xs font-medium text-[#6B502A] hover:bg-[#F5EBD9] cursor-pointer flex-1 sm:flex-none"
      >
        30 Gün Dene
      </button>
      <button
        type="button"
        onClick={() => onSelect('donate')}
        className="min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer flex-1 sm:flex-none"
      >
        Bağışla
      </button>
      <button
        type="button"
        onClick={() => onSelect('sell')}
        className="min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer flex-1 sm:flex-none"
      >
        Sat
      </button>
    </div>
  );
}

interface QuickScanToggleProps {
  question: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

function QuickScanToggle({ question, value, onChange }: QuickScanToggleProps) {
  return (
    <div
      role="group"
      aria-label={question}
      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] px-3.5 py-2.5"
    >
      <span className="text-sm text-[var(--ink-primary)]">{question}</span>
      <div className="inline-flex rounded-md border border-[var(--border-hairline)] p-0.5 shrink-0">
        <button
          type="button"
          aria-pressed={value}
          onClick={() => onChange(true)}
          className={`min-h-10 px-3 rounded text-xs font-medium cursor-pointer ${
            value ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--ink-secondary)]'
          }`}
        >
          Evet
        </button>
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange(false)}
          className={`min-h-10 px-3 rounded text-xs font-medium cursor-pointer ${
            !value ? 'bg-[#8C6D46] text-white' : 'text-[var(--ink-secondary)]'
          }`}
        >
          Hayır
        </button>
      </div>
    </div>
  );
}
