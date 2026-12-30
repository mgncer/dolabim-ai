import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  ChevronDown,
  ChevronUp,
  Droplets,
  Layers,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  CORE_SCENARIOS,
  formatScenarioLabel,
  type Garment,
  type ScenarioTag,
} from '../../../core/domain/garment.ts';
import { getSeasonForDate } from '../../../core/services/cullingEngine.ts';
import { estimateAllGarmentsCleanliness } from '../../../core/services/laundryEstimator.ts';
import { recommendOutfits } from '../../../core/services/styleEngine.ts';
import { getLocalDateString } from '../../../core/services/wearLogRules.ts';
import {
  formatWeatherConditionLabel,
  inferSeasonFromWeather,
} from '../../../core/services/weatherRules.ts';
import { BlobImage } from '../../components/BlobImage.tsx';
import { WeatherBar } from '../../components/WeatherBar.tsx';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';

interface TodayQuickPickCardProps {
  onOpenGarment: (garment: Garment) => void;
  onOpenStudio: () => void;
  onOpenAdvisor: () => void;
}

export const TodayQuickPickCard: React.FC<TodayQuickPickCardProps> = ({
  onOpenGarment,
  onOpenStudio,
  onOpenAdvisor,
}) => {
  const garments = useWardrobeStore((s) => s.garments);
  const profile = useWardrobeStore((s) => s.profile);
  const wearLogs = useWardrobeStore((s) => s.wearLogs);
  const feedback = useWardrobeStore((s) => s.feedback);
  const weather = useWardrobeStore((s) => s.weatherSnapshot);
  const weatherHistoryByDate = useWardrobeStore((s) => s.weatherHistoryByDate);
  const lastWashedByGarmentId = useWardrobeStore((s) => s.lastWashedByGarmentId);
  const logWear = useWardrobeStore((s) => s.logWear);
  const setStudioDraft = useWardrobeStore((s) => s.setStudioDraft);
  const markGarmentWashed = useWardrobeStore((s) => s.markGarmentWashed);
  const moveGarmentToLaundry = useWardrobeStore((s) => s.moveGarmentToLaundry);

  const [expanded, setExpanded] = useState(true);
  const [scenario, setScenario] = useState<ScenarioTag>(() => {
    const day = new Date().getDay();
    return day === 0 || day === 6 ? 'weekend' : 'work';
  });
  const [pickIndex, setPickIndex] = useState(0);
  const [busyWear, setBusyWear] = useState(false);

  const todayDate = getLocalDateString();
  const effectiveSeason = useMemo(
    () => (weather ? inferSeasonFromWeather(weather) : getSeasonForDate(new Date())),
    [weather],
  );

  const cleanlinessMap = useMemo(
    () =>
      estimateAllGarmentsCleanliness(garments, {
        wearLogs,
        lastWashedByGarmentId,
        weatherHistoryByDate,
        todayWeather: weather,
        todayDate,
      }),
    [garments, wearLogs, lastWashedByGarmentId, weatherHistoryByDate, weather, todayDate],
  );

  const recResult = useMemo(
    () =>
      recommendOutfits({
        garments,
        profile,
        wearLogs,
        feedback,
        scenario,
        season: effectiveSeason,
        weather,
        cleanlinessByGarmentId: cleanlinessMap,
        limit: 4,
      }),
    [garments, profile, wearLogs, feedback, scenario, effectiveSeason, weather, cleanlinessMap],
  );

  const recs = recResult.recommendations;
  const activeRec = recs.length > 0 ? recs[pickIndex % recs.length] : null;

  const careAttentionItems = useMemo(() => {
    return garments
      .filter((g) => g.lifecycleStatus !== 'archived')
      .map((g) => ({ garment: g, est: cleanlinessMap[g.id] }))
      .filter(
        (x) =>
          x.est &&
          (x.est.level === 'needs_wash' || x.est.level === 'in_laundry'),
      )
      .slice(0, 4);
  }, [garments, cleanlinessMap]);

  if (garments.length === 0) return null;

  const handleWearQuickPick = async () => {
    if (!activeRec || busyWear) return;
    setBusyWear(true);
    try {
      await logWear({
        date: todayDate,
        scenario: activeRec.scenario,
        garmentIds: activeRec.garmentIds,
        notes: weather
          ? `Bugün Ne Giysem (${weather.locationLabel} ${Math.round(weather.temperatureC)}°C)`
          : 'Bugün Ne Giysem önerisi',
      });
    } finally {
      setBusyWear(false);
    }
  };

  return (
    <section
      aria-label="Bugün ne giysem hızlı öneri"
      className="rounded-xl border border-[var(--border-hairline)] bg-white p-4 sm:p-5 shadow-[0_6px_24px_-18px_rgba(24,24,27,0.16)] flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FBF6EE] border border-[#E5D5BE] text-[var(--accent-warm)]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-editorial text-lg sm:text-xl font-medium text-[var(--ink-primary)]">
              Bugün Ne Giysem?
            </h2>
            <p className="text-xs text-[var(--ink-muted)] truncate">
              {weather
                ? `${weather.locationLabel} · ${Math.round(weather.temperatureC)}°C (${formatWeatherConditionLabel(weather.weatherCode)}) ve temizlik durumuna göre`
                : 'Mevsime ve parçalarınızın temizlik durumuna göre hızlı öneri'}
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          {expanded ? (
            <>
              <span>Daralt</span>
              <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              <span>Öneriyi Aç</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {expanded && (
        <>
          <WeatherBar compact />

          {/* Senaryo ve Alternatif Seçici */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Günün planı">
              {CORE_SCENARIOS.map((sc) => {
                const active = scenario === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setScenario(sc);
                      setPickIndex(0);
                    }}
                    className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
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

            {recs.length > 1 && (
              <button
                type="button"
                onClick={() => setPickIndex((i) => (i + 1) % recs.length)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Başka Öneri ({(pickIndex % recs.length) + 1}/{recs.length})
              </button>
            )}
          </div>

          {activeRec ? (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-3.5 sm:p-4 flex flex-col gap-3.5">
              {/* Tıklanabilir, tam okunabilir parça kartları */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                {activeRec.garments.map((g) => {
                  const est = cleanlinessMap[g.id];
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onOpenGarment(g)}
                      className="group flex flex-col items-center rounded-lg border border-[var(--border-hairline)] bg-white p-2.5 text-center hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
                    >
                      <div className="h-20 w-full flex items-center justify-center">
                        <BlobImage
                          blobId={g.processedImageBlobId}
                          alt={g.name}
                          className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                        />
                      </div>
                      <span className="mt-1.5 w-full text-[11px] font-medium leading-snug text-[var(--ink-primary)] line-clamp-2">
                        {g.name}
                      </span>
                      {est && (
                        <span
                          className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            est.level === 'needs_wash'
                              ? 'bg-[#FDF2F2] text-[#8B2626]'
                              : est.level === 'wash_soon'
                                ? 'bg-[#FBF6EE] text-[#6E502A]'
                                : 'bg-[#F2F6F3] text-[#1F5C3F]'
                          }`}
                        >
                          {est.badgeLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
                {activeRec.explanation}
              </p>

              {activeRec.weatherWarning && (
                <p className="text-xs text-[#7A4B1E] bg-[#FBF6EE] border border-[#E5D5BE] rounded-lg px-3 py-2">
                  {activeRec.weatherWarning}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyWear}
                  onClick={() => void handleWearQuickPick()}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-xs sm:text-sm font-medium text-white hover:opacity-92 disabled:opacity-50 cursor-pointer"
                >
                  <CalendarCheck className="h-4 w-4" />
                  Bugün Bunu Giydim
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudioDraft({
                      garmentIds: activeRec.garmentIds,
                      scenario: activeRec.scenario,
                      season: activeRec.season,
                      explanation: activeRec.explanation,
                    });
                    onOpenStudio();
                  }}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-white px-3.5 text-xs sm:text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  <Layers className="h-4 w-4" />
                  Stüdyo&apos;da Düzenle
                </button>
                <button
                  type="button"
                  onClick={onOpenAdvisor}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs sm:text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer ml-auto"
                >
                  Tüm Öneriler
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              {recResult.insufficientReason ??
                'Bu senaryo için öneri oluşturmaya yetecek temiz üst, alt ve ayakkabı bulunamadı.'}
            </p>
          )}

          {/* Yıkama / Bakım Bekleyen Parçalar Uyarısı */}
          {careAttentionItems.length > 0 && (
            <div className="rounded-lg border border-[#E5D5BE] bg-[#FBF6EE]/80 p-3 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#5B4323]">
                <Droplets className="h-3.5 w-3.5 shrink-0" />
                <span>Yıkama veya Bakım Bekleyen Parçalar</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {careAttentionItems.map(({ garment: g, est }) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white/90 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-[var(--ink-primary)]">{g.name}</span>
                      <span className="text-[var(--ink-muted)]"> · {est.reason}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {est.level === 'needs_wash' && g.condition !== 'laundry' && (
                        <button
                          type="button"
                          onClick={() => void moveGarmentToLaundry(g.id)}
                          className="min-h-8 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[#F3F1EC] cursor-pointer"
                        >
                          Sepete Al
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void markGarmentWashed(g.id)}
                        className="min-h-8 rounded-md bg-[var(--accent-primary)] px-2.5 text-[11px] font-medium text-white cursor-pointer"
                      >
                        Temizlendi
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
