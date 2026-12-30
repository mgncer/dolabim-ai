import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Layers,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  CORE_SCENARIOS,
  formatScenarioLabel,
  SEASON_LABELS,
  SEASON_ORDER,
  type Garment,
  type ScenarioTag,
  type SeasonTag,
} from '../../../core/domain/garment.ts';
import type { RecommendationFeedback } from '../../../core/domain/profile.ts';
import type { StyleRecommendation } from '../../../core/ports/advisorPort.ts';
import { getSeasonForDate } from '../../../core/services/cullingEngine.ts';
import { estimateAllGarmentsCleanliness } from '../../../core/services/laundryEstimator.ts';
import { buildExternalStylistPrompt } from '../../../core/services/promptExporter.ts';
import {
  LOCAL_STYLE_ENGINE_LABEL,
  recommendOutfits,
} from '../../../core/services/styleEngine.ts';
import { getLocalDateString } from '../../../core/services/wearLogRules.ts';
import { inferSeasonFromWeather } from '../../../core/services/weatherRules.ts';
import { BlobImage } from '../../components/BlobImage.tsx';
import { EditorialDialog } from '../../components/EditorialDialog.tsx';
import { WeatherBar } from '../../components/WeatherBar.tsx';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';

const GarmentDetailDialog = lazy(() =>
  import('../wardrobe/GarmentDetailDialog.tsx').then((m) => ({
    default: m.GarmentDetailDialog,
  })),
);

interface AdvisorViewProps {
  onOpenStudio: () => void;
}

const DISLIKE_REASONS: ReadonlyArray<{
  id: NonNullable<RecommendationFeedback['reasonTag']>;
  label: string;
}> = [
  { id: 'color', label: 'Renk uyumu' },
  { id: 'fit', label: 'Kalıp / oran' },
  { id: 'formality', label: 'Resmiyet düzeyi' },
  { id: 'season', label: 'Mevsim / kalınlık' },
];

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined') return false;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    textarea.remove();
  }
  return ok;
}

export const AdvisorView: React.FC<AdvisorViewProps> = ({ onOpenStudio }) => {
  const garments = useWardrobeStore((s) => s.garments);
  const profile = useWardrobeStore((s) => s.profile);
  const wearLogs = useWardrobeStore((s) => s.wearLogs);
  const feedback = useWardrobeStore((s) => s.feedback);
  const weather = useWardrobeStore((s) => s.weatherSnapshot);
  const weatherHistoryByDate = useWardrobeStore((s) => s.weatherHistoryByDate);
  const lastWashedByGarmentId = useWardrobeStore((s) => s.lastWashedByGarmentId);
  const recordFeedback = useWardrobeStore((s) => s.recordFeedback);
  const removeFeedback = useWardrobeStore((s) => s.removeFeedback);
  const logWear = useWardrobeStore((s) => s.logWear);
  const setStudioDraft = useWardrobeStore((s) => s.setStudioDraft);
  const updateGarment = useWardrobeStore((s) => s.updateGarment);
  const deleteGarment = useWardrobeStore((s) => s.deleteGarment);

  const [scenario, setScenario] = useState<ScenarioTag>('work');
  const [season, setSeason] = useState<SeasonTag>(() =>
    weather ? inferSeasonFromWeather(weather) : getSeasonForDate(new Date()),
  );
  const [seasonManuallyChosen, setSeasonManuallyChosen] = useState(false);
  const [useLiveWeather, setUseLiveWeather] = useState(true);
  const [pinnedGarmentId, setPinnedGarmentId] = useState<string>('');
  const [expandedBreakdownId, setExpandedBreakdownId] = useState<string | null>(null);
  const [dislikePickerRecId, setDislikePickerRecId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyRecId, setBusyRecId] = useState<string | null>(null);
  const [inspectedGarmentId, setInspectedGarmentId] = useState<string | null>(null);

  // External AI prompt export dialog
  const [promptDialogOpen, setPromptDialogOpen] = useState(false);
  const [includeBodyMetrics, setIncludeBodyMetrics] = useState(false);
  const [userPromptNote, setUserPromptNote] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (weather && useLiveWeather && !seasonManuallyChosen) {
      setSeason(inferSeasonFromWeather(weather));
    }
  }, [weather, useLiveWeather, seasonManuallyChosen]);

  const inspectedGarment: Garment | null = useMemo(
    () =>
      inspectedGarmentId ? garments.find((g) => g.id === inspectedGarmentId) ?? null : null,
    [garments, inspectedGarmentId],
  );

  const activeGarments = useMemo(
    () =>
      garments.filter(
        (g) => g.lifecycleStatus !== 'archived' && g.condition !== 'doesnt_fit',
      ),
    [garments],
  );

  const pinnableGarments = useMemo(
    () => activeGarments.filter((g) => g.condition !== 'laundry'),
    [activeGarments],
  );

  const effectivePinnedId = useMemo(
    () =>
      pinnedGarmentId && pinnableGarments.some((g) => g.id === pinnedGarmentId)
        ? pinnedGarmentId
        : undefined,
    [pinnedGarmentId, pinnableGarments],
  );

  const cleanlinessMap = useMemo(
    () =>
      estimateAllGarmentsCleanliness(garments, {
        wearLogs,
        lastWashedByGarmentId,
        weatherHistoryByDate,
        todayWeather: weather,
        todayDate: getLocalDateString(),
      }),
    [garments, wearLogs, lastWashedByGarmentId, weatherHistoryByDate, weather],
  );

  const result = useMemo(
    () =>
      recommendOutfits({
        garments,
        profile,
        wearLogs,
        feedback,
        scenario,
        season,
        weather: useLiveWeather ? weather : null,
        cleanlinessByGarmentId: cleanlinessMap,
        pinnedGarmentId: effectivePinnedId,
        limit: 4,
      }),
    [
      garments,
      profile,
      wearLogs,
      feedback,
      scenario,
      season,
      useLiveWeather,
      weather,
      cleanlinessMap,
      effectivePinnedId,
    ],
  );

  const exportedPromptText = useMemo(
    () =>
      buildExternalStylistPrompt({
        garments,
        profile,
        scenario,
        season,
        includeBodyMetrics,
        userNote:
          userPromptNote ||
          (weather
            ? `${weather.locationLabel} hava durumu: ${Math.round(weather.temperatureC)}°C, yağış ihtimali %${weather.precipitationProbability}`
            : ''),
      }),
    [garments, profile, scenario, season, includeBodyMetrics, userPromptNote, weather],
  );

  const getFeedbackForRec = (rec: StyleRecommendation): RecommendationFeedback | undefined =>
    feedback.find(
      (f) => f.garmentIdsSignature === rec.signature && f.scenario === rec.scenario,
    );

  const handleOpenInStudio = (rec: StyleRecommendation) => {
    setStudioDraft({
      garmentIds: rec.garmentIds,
      scenario: rec.scenario,
      season: rec.season,
      explanation: rec.explanation,
    });
    onOpenStudio();
  };

  const handleWearToday = async (rec: StyleRecommendation) => {
    if (busyRecId) return;
    setBusyRecId(rec.id);
    setActionMessage(null);
    try {
      const res = await logWear({
        date: getLocalDateString(),
        scenario: rec.scenario,
        garmentIds: rec.garmentIds,
        notes:
          useLiveWeather && weather
            ? `Stil önerisi (${weather.locationLabel} ${Math.round(weather.temperatureC)}°C)`
            : 'Stil önerisinden kaydedildi',
      });
      if (res.duplicate) {
        setActionMessage(
          `Bu kombin bugün ${formatScenarioLabel(rec.scenario)} senaryosu için zaten kaydedildi. Analiz sekmesinden düzenleyebilirsiniz.`,
        );
      } else if (!res.ok) {
        setActionMessage(res.message ?? 'Giyim kaydı eklenemedi.');
      } else {
        setActionMessage(
          `Öneri bugün (${formatScenarioLabel(rec.scenario)}) için giyim günlüğüne kaydedildi.`,
        );
      }
    } finally {
      setBusyRecId(null);
    }
  };

  const handleLike = async (rec: StyleRecommendation) => {
    const existing = getFeedbackForRec(rec);
    setDislikePickerRecId(null);
    if (existing?.vote === 'like') {
      await removeFeedback(existing.id);
      return;
    }
    await recordFeedback({
      garmentIdsSignature: rec.signature,
      scenario: rec.scenario,
      vote: 'like',
    });
  };

  const handleConfirmDislike = async (
    rec: StyleRecommendation,
    reasonTag?: RecommendationFeedback['reasonTag'],
  ) => {
    setDislikePickerRecId(null);
    await recordFeedback({
      garmentIdsSignature: rec.signature,
      scenario: rec.scenario,
      vote: 'dislike',
      reasonTag,
    });
  };

  const handleCopyPrompt = async () => {
    const ok = await copyTextToClipboard(exportedPromptText);
    setCopyStatus(ok ? 'copied' : 'failed');
    if (ok) {
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-warm)]">
            {LOCAL_STYLE_ENGINE_LABEL}
          </p>
          <h1 className="mt-1 font-editorial text-2xl sm:text-3xl font-medium text-[var(--ink-primary)]">
            Kombin Önerileri
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)] max-w-2xl">
            Renk armonisi, desen dengesi, günlük hava durumu, parçalarınızın temizlik durumu ve stil profilinize göre cihaz içinde açıklanabilir öneriler üretilir.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIncludeBodyMetrics(false);
            setCopyStatus('idle');
            setPromptDialogOpen(true);
          }}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] transition-colors cursor-pointer"
        >
          <ClipboardCopy className="h-4 w-4 text-[var(--accent-warm)]" />
          Harici AI&apos;a Danış (Kopyala)
        </button>
      </header>

      {/* Günlük Hava Durumu Çubuğu */}
      <WeatherBar />

      {/* Filtre ve Bağlam Çubuğu */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-white p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--ink-secondary)]">
              Kullanım Senaryosu
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kullanım senaryosu">
              {CORE_SCENARIOS.map((sc) => {
                const active = scenario === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setScenario(sc);
                      setActionMessage(null);
                    }}
                    className={`min-h-10 px-3.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                    }`}
                  >
                    {formatScenarioLabel(sc)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--ink-secondary)]">
              Mevsim
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mevsim seçimi">
              {SEASON_ORDER.map((s) => {
                const active = season === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSeason(s);
                      setSeasonManuallyChosen(true);
                      setActionMessage(null);
                    }}
                    className={`min-h-10 px-3.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                    }`}
                  >
                    {SEASON_LABELS[s]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="advisor-pin" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Odak Parça (isteğe bağlı)
            </label>
            <select
              id="advisor-pin"
              value={effectivePinnedId ?? ''}
              onChange={(e) => setPinnedGarmentId(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs sm:text-sm text-[var(--ink-primary)]"
            >
              <option value="">Tüm aktif dolap ({result.consideredGarmentCount} parça)</option>
              {pinnableGarments.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({CATEGORY_LABELS[g.category]})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={useLiveWeather}
              onChange={(e) => {
                const checked = e.target.checked;
                setUseLiveWeather(checked);
                if (checked && weather) {
                  setSeason(inferSeasonFromWeather(weather));
                  setSeasonManuallyChosen(false);
                }
              }}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>
              Günlük hava durumuna göre puanla{' '}
              {weather ? (
                <span className="text-[var(--ink-muted)]">
                  ({weather.locationLabel} · {Math.round(weather.temperatureC)}°C)
                </span>
              ) : null}
            </span>
          </label>

          {(profile.avoidedColors.length > 0 || profile.avoidedFits.length > 0) && (
            <span className="text-[11px] text-[var(--ink-muted)]">
              Profilinizdeki kaçınılan renk/kalıp kuralları aktif.
            </span>
          )}
        </div>
      </section>

      {actionMessage && (
        <div
          role="status"
          className="rounded-lg border border-[#D8C7AE] bg-[#FBF6EE] px-4 py-3 text-xs sm:text-sm text-[#5B4323]"
        >
          {actionMessage}
        </div>
      )}

      {/* Öneri Listesi */}
      {result.insufficientReason || result.recommendations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-white p-8 text-center space-y-2">
          <Sparkles className="mx-auto h-6 w-6 text-[var(--ink-muted)]" />
          <h2 className="font-editorial text-xl text-[var(--ink-primary)]">
            Bu ölçütlerle tam kombin üretilemedi
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] max-w-lg mx-auto">
            {result.insufficientReason ??
              'Seçtiğiniz odak parça ve mevsim filtresiyle tam bir kombin kurulamadı. Odak parçayı temizleyip tekrar deneyebilirsiniz.'}
          </p>
          {pinnedGarmentId && (
            <button
              type="button"
              onClick={() => setPinnedGarmentId('')}
              className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-4 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              Odak Parçayı Temizle
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {result.recommendations.map((rec, idx) => {
            const existingFb = getFeedbackForRec(rec);
            const breakdownOpen = expandedBreakdownId === rec.id;
            const dislikePickerOpen = dislikePickerRecId === rec.id;

            return (
              <article
                key={rec.id}
                className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-white overflow-hidden"
              >
                {/* Kutusuz Saf Beyaz Kompozisyon Önizlemesi */}
                <div className="bg-[#FFFFFF] px-4 pt-5 pb-4 border-b border-[var(--border-hairline)]">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                        Öneri {idx + 1} · {formatScenarioLabel(rec.scenario)}
                      </span>
                      {rec.highlightedForgottenNames.length > 0 && (
                        <span className="rounded-full bg-[#FBF6EE] border border-[#E5D5BE] px-2 py-0.5 text-[10px] font-medium text-[#72532C]">
                          Unutulan parça devrede
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
                      Uyum {rec.score}/100
                    </span>
                  </div>

                  {/* Görsel Silüet Dizilimi (Tıklanabilir) */}
                  <div className="flex items-end justify-center gap-2 sm:gap-3 min-h-[128px] py-1">
                    {rec.garments.map((g) => {
                      const heightClass =
                        g.category === 'outerwear_coat'
                          ? 'h-32'
                          : g.category === 'outerwear_jacket' ||
                              g.category === 'bottom_trousers' ||
                              g.category === 'bottom_denim'
                            ? 'h-28'
                            : g.category === 'footwear'
                              ? 'h-14'
                              : g.category === 'accessory'
                                ? 'h-12'
                                : 'h-24';
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setInspectedGarmentId(g.id)}
                          aria-label={`${g.name} detayını aç`}
                          className="group flex flex-col items-center justify-end flex-1 min-w-0 max-w-[110px] cursor-pointer"
                        >
                          <div className={`w-full ${heightClass} flex items-center justify-center`}>
                            <BlobImage
                              blobId={g.processedImageBlobId}
                              alt={g.name}
                              className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Tam Okunabilir, Tıklanabilir Parça Listesi (Kısalma Olmadan) */}
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-[var(--border-hairline)] pt-3">
                    {rec.garments.map((g) => {
                      const est = cleanlinessMap[g.id];
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setInspectedGarmentId(g.id)}
                          className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)]/70 px-2.5 py-1.5 text-left hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
                        >
                          <span className="text-xs font-medium text-[var(--ink-primary)] leading-snug line-clamp-2">
                            {g.name}
                          </span>
                          {est && (
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                est.level === 'needs_wash'
                                  ? 'bg-[#FDF2F2] text-[#8B2626]'
                                  : est.level === 'wash_soon'
                                    ? 'bg-[#FBF6EE] text-[#6E502A]'
                                    : 'bg-white text-[var(--ink-muted)]'
                              }`}
                            >
                              {est.badgeLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Gerekçe ve Puan Detayı */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3.5">
                  <p className="text-sm leading-relaxed text-[var(--ink-primary)]">
                    {rec.explanation}
                  </p>

                  {rec.weatherWarning && (
                    <p className="rounded-lg border border-[#E5D5BE] bg-[#FBF6EE] px-3 py-2 text-xs text-[#6E502A]">
                      {rec.weatherWarning}
                    </p>
                  )}

                  {rec.laundryWarningNames && rec.laundryWarningNames.length > 0 && (
                    <p className="rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-3 py-2 text-xs text-[#8B2626]">
                      Yıkama önerisi: {rec.laundryWarningNames.join(', ')} son giyimlerde kirlenmiş olabilir.
                    </p>
                  )}

                  <div>
                    <button
                      type="button"
                      aria-expanded={breakdownOpen}
                      onClick={() =>
                        setExpandedBreakdownId((curr) => (curr === rec.id ? null : rec.id))
                      }
                      className="inline-flex min-h-10 items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      {breakdownOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      Kural Puan Dağılımı
                    </button>

                    {breakdownOpen && (
                      <dl className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3 text-[11px] tabular-nums">
                        <div>
                          <dt className="text-[var(--ink-muted)]">Renk Armonisi</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">{rec.breakdown.colorHarmony} / 30</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Desen Dengesi</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">{rec.breakdown.patternBalance} / 15</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Mevsim &amp; Katman</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">{rec.breakdown.seasonLayering} / 20</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Senaryo &amp; Resmiyet</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">{rec.breakdown.scenarioFormality} / 20</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Profil &amp; Oran</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">{rec.breakdown.bodyAndFit} / 10</dd>
                        </div>
                        <div>
                          <dt className="text-[var(--ink-muted)]">Rotasyon &amp; Geri Bildirim</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">
                            +{rec.breakdown.rotationBonus} / {rec.breakdown.feedbackDelta >= 0 ? `+${rec.breakdown.feedbackDelta}` : rec.breakdown.feedbackDelta}
                          </dd>
                        </div>
                        {useLiveWeather && weather && (
                          <div>
                            <dt className="text-[var(--ink-muted)]">Hava Uyumu</dt>
                            <dd className="font-medium text-[var(--ink-primary)]">
                              {rec.breakdown.weatherDelta >= 0
                                ? `+${rec.breakdown.weatherDelta}`
                                : rec.breakdown.weatherDelta}
                            </dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-[var(--ink-muted)]">Temizlik Etkisi</dt>
                          <dd className="font-medium text-[var(--ink-primary)]">
                            {rec.breakdown.cleanlinessDelta >= 0
                              ? `+${rec.breakdown.cleanlinessDelta}`
                              : rec.breakdown.cleanlinessDelta}
                          </dd>
                        </div>
                      </dl>
                    )}
                  </div>

                  {/* Beğenmeme neden seçici */}
                  {dislikePickerOpen && (
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3 space-y-2">
                      <p className="text-xs font-medium text-[var(--ink-primary)]">
                        Neden uygun bulmadınız? (İsteğe bağlı)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DISLIKE_REASONS.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => void handleConfirmDislike(rec, r.id)}
                            className="min-h-10 rounded-full border border-[var(--border-hairline)] bg-white px-3 text-xs text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                          >
                            {r.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => void handleConfirmDislike(rec, undefined)}
                          className="min-h-10 rounded-full border border-transparent px-3 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                        >
                          Neden belirtmeden kaydet
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Aksiyon Çubuğu */}
                  <div className="mt-auto pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenInStudio(rec)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-medium text-white hover:bg-[#16202F] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Stüdyo&apos;da Aç
                    </button>
                    <button
                      type="button"
                      disabled={busyRecId === rec.id}
                      onClick={() => void handleWearToday(rec)}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <CalendarCheck className="h-3.5 w-3.5" />
                      Bugün Giydim
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Bu öneriyi beğen"
                        aria-pressed={existingFb?.vote === 'like'}
                        onClick={() => void handleLike(rec)}
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          existingFb?.vote === 'like'
                            ? 'border-[var(--accent-primary)] bg-[#F1F3F6] text-[var(--accent-primary)]'
                            : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <ThumbsUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Bu öneriyi beğenme"
                        aria-pressed={existingFb?.vote === 'dislike'}
                        onClick={() => {
                          if (existingFb?.vote === 'dislike') {
                            void removeFeedback(existingFb.id);
                            setDislikePickerRecId(null);
                          } else {
                            setDislikePickerRecId((curr) => (curr === rec.id ? null : rec.id));
                          }
                        }}
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          existingFb?.vote === 'dislike'
                            ? 'border-[#C89B9B] bg-[#FDF2F2] text-[#8F2D2D]'
                            : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <ThumbsDown className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Harici AI / Claude'a Danış (API'siz Panoya Kopyala) Diyaloğu */}
      <EditorialDialog
        open={promptDialogOpen}
        title="Harici AI / Claude'a Danış (API'siz)"
        subtitle="Hiçbir veri otomatik olarak dışarı gönderilmez; metni inceleyip kendi sohbetinize yapıştırabilirsiniz."
        onClose={() => {
          setPromptDialogOpen(false);
          setIncludeBodyMetrics(false);
        }}
        maxWidthClass="max-w-2xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--ink-muted)]">
              {copyStatus === 'failed'
                ? 'Otomatik kopyalama engellendi; aşağıdaki metni seçip elle kopyalayabilirsiniz.'
                : `${activeGarments.length} aktif parça özetlendi`}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:bg-[#16202F] cursor-pointer"
            >
              {copyStatus === 'copied' ? (
                <Check className="h-4 w-4" />
              ) : (
                <ClipboardCopy className="h-4 w-4" />
              )}
              {copyStatus === 'copied' ? 'Panoya Kopyalandı' : 'İstemi Panoya Kopyala'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={includeBodyMetrics}
              onChange={(e) => setIncludeBodyMetrics(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span className="text-xs sm:text-sm text-[var(--ink-primary)]">
              Yaş, boy, kilo ve beden ölçülerimi isteme dahil et{' '}
              <span className="text-[var(--ink-muted)]">(varsayılan kapalı — gizlilik öncelikli)</span>
            </span>
          </label>

          <div className="space-y-1.5">
            <label htmlFor="ext-prompt-note" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Özel Not (isteğe bağlı — ör. hava durumu veya mekan)
            </label>
            <input
              id="ext-prompt-note"
              type="text"
              value={userPromptNote}
              onChange={(e) => setUserPromptNote(e.target.value)}
              placeholder="Ör. Akşam serin olacak, yağmur ihtimali var"
              className="w-full min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ext-prompt-preview" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Kopyalanacak İstem Önizlemesi
            </label>
            <textarea
              id="ext-prompt-preview"
              readOnly
              rows={12}
              value={exportedPromptText}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3 font-mono text-xs leading-relaxed text-[var(--ink-primary)]"
            />
          </div>
        </div>
      </EditorialDialog>

      {/* Öneri kartından tıklanan parçanın detay penceresi */}
      {inspectedGarment && (
        <Suspense fallback={null}>
          <GarmentDetailDialog
            garment={inspectedGarment}
            onClose={() => setInspectedGarmentId(null)}
            onSave={updateGarment}
            onDelete={deleteGarment}
          />
        </Suspense>
      )}
    </div>
  );
};
