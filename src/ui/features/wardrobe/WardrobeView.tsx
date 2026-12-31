import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Heart, Plus, RotateCcw, Search } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  COLOR_ORDER,
  COLOR_PALETTE,
  LIFECYCLE_LABELS,
  SEASON_LABELS,
  SEASON_ORDER,
  type Garment,
  type GarmentCategory,
  type GarmentColorKey,
  type LifecycleStatus,
  type SeasonTag,
} from '../../../core/domain/garment.ts';
import { estimateAllGarmentsCleanliness } from '../../../core/services/laundryEstimator.ts';
import { countByLifecycle, filterGarments } from '../../../core/services/wardrobeFilter.ts';
import { getLocalDateString } from '../../../core/services/wearLogRules.ts';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';
import { GarmentTile } from './GarmentTile.tsx';
import { TodayQuickPickCard } from './TodayQuickPickCard.tsx';

const BatchUploadDialog = lazy(() =>
  import('./BatchUploadDialog.tsx').then((m) => ({ default: m.BatchUploadDialog })),
);
const GarmentDetailDialog = lazy(() =>
  import('./GarmentDetailDialog.tsx').then((m) => ({ default: m.GarmentDetailDialog })),
);

const LIFECYCLE_TABS: ReadonlyArray<{ key: LifecycleStatus | 'all'; label: string }> = [
  { key: 'active', label: LIFECYCLE_LABELS.active },
  { key: 'cull_candidate', label: LIFECYCLE_LABELS.cull_candidate },
  { key: 'try_30_days', label: LIFECYCLE_LABELS.try_30_days },
  { key: 'archived', label: LIFECYCLE_LABELS.archived },
  { key: 'all', label: 'Tümü' },
];

const LIFECYCLE_EMPTY: Partial<Record<LifecycleStatus | 'all', { title: string; body: string }>> = {
  cull_candidate: {
    title: 'Elenmeye aday parça yok',
    body: 'Parçalarınız yeterince giyildikçe Analiz → Sadeleştirme bölümü gereksiz olanları burada önerir.',
  },
  try_30_days: {
    title: '30 gün denenen parça yok',
    body: 'Analiz → Sadeleştirme’de bir parça için “30 Gün Dene” seçtiğinizde burada görünür.',
  },
  archived: {
    title: 'Arşivde parça yok',
    body: 'Bağışladığınız veya sattığınız parçalar silinmeden burada saklanır ve geri getirilebilir.',
  },
};

interface WardrobeViewProps {
  onOpenStudio?: () => void;
  onOpenAdvisor?: () => void;
  onOpenAnalytics?: () => void;
}

export const WardrobeView: React.FC<WardrobeViewProps> = ({
  onOpenStudio,
  onOpenAdvisor,
  onOpenAnalytics,
}) => {
  const garments = useWardrobeStore((s) => s.garments);
  const wearLogs = useWardrobeStore((s) => s.wearLogs);
  const weather = useWardrobeStore((s) => s.weatherSnapshot);
  const weatherHistoryByDate = useWardrobeStore((s) => s.weatherHistoryByDate);
  const lastWashedByGarmentId = useWardrobeStore((s) => s.lastWashedByGarmentId);
  const filter = useWardrobeStore((s) => s.filter);
  const loading = useWardrobeStore((s) => s.loading);
  const setFilter = useWardrobeStore((s) => s.setFilter);
  const resetFilters = useWardrobeStore((s) => s.resetFilters);
  const addGarmentBundles = useWardrobeStore((s) => s.addGarmentBundles);
  const updateGarment = useWardrobeStore((s) => s.updateGarment);
  const deleteGarment = useWardrobeStore((s) => s.deleteGarment);
  const toggleFavorite = useWardrobeStore((s) => s.toggleFavorite);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedGarmentId, setSelectedGarmentId] = useState<string | null>(null);

  const counts = useMemo(() => countByLifecycle(garments), [garments]);
  const visibleGarments = useMemo(() => filterGarments(garments, filter), [garments, filter]);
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

  const selectedGarment: Garment | null = useMemo(
    () => (selectedGarmentId ? garments.find((g) => g.id === selectedGarmentId) ?? null : null),
    [garments, selectedGarmentId],
  );

  const hasActiveFacetFilter =
    filter.query.trim() !== '' ||
    filter.category !== 'all' ||
    filter.color !== 'all' ||
    filter.season !== 'all' ||
    filter.favoritesOnly;

  const lifecycleEmpty = hasActiveFacetFilter ? undefined : LIFECYCLE_EMPTY[filter.lifecycleStatus];

  return (
    <div className="flex flex-col gap-6 pb-10">
      {/* Editoryal Başlık ve Birincil Aksiyon */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            Kişisel Arşiv
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <h1 className="font-editorial text-[clamp(1.85rem,1.4rem+1.8vw,2.75rem)] font-medium leading-none text-[var(--ink-primary)]">
              Dolabım
            </h1>
            <span className="text-sm text-[var(--ink-muted)] tabular-nums">
              {counts.active} aktif · {counts.all} toplam
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 transition-opacity cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          Parça Ekle
        </button>
      </header>

      {loading ? (
        <div
          aria-hidden="true"
          className="min-h-[388px] rounded-xl border border-[var(--border-hairline)] bg-white p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="h-9 w-56 animate-pulse rounded-lg bg-[#F2F0EB]" />
          <div className="h-16 w-full animate-pulse rounded-xl bg-[#F5F3EE]" />
          <div className="h-10 w-72 animate-pulse rounded-full bg-[#F2F0EB]" />
          <div className="flex-1 min-h-[180px] animate-pulse rounded-xl bg-[#F5F3EE]" />
        </div>
      ) : garments.length > 0 ? (
        <TodayQuickPickCard
          onOpenGarment={(g) => setSelectedGarmentId(g.id)}
          onOpenStudio={() => onOpenStudio?.()}
          onOpenAdvisor={() => onOpenAdvisor?.()}
        />
      ) : null}

      {/* Durum Sekmeleri */}
      <nav aria-label="Gardırop durum sekmeleri" className="flex items-center gap-4 sm:gap-5 overflow-x-auto no-scrollbar border-b border-[var(--border-hairline)] max-sm:[mask-image:linear-gradient(to_right,black_88%,transparent)]">
        {LIFECYCLE_TABS.map((tab) => {
          const active = filter.lifecycleStatus === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter({ lifecycleStatus: tab.key })}
              aria-current={active ? 'page' : undefined}
              className={`relative shrink-0 min-h-[44px] inline-flex items-center gap-1.5 text-sm transition-colors cursor-pointer ${
                active
                  ? 'font-medium text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[11px] tabular-nums text-[var(--ink-muted)]">
                {counts[tab.key]}
              </span>
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--ink-primary)]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Arama ve Sade Filtre Şeridi */}
      <section aria-label="Arama ve filtreler" className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <input
            id="wardrobe-search"
            name="wardrobeSearch"
            type="search"
            value={filter.query}
            onChange={(e) => setFilter({ query: e.target.value })}
            placeholder="Parça adı, marka veya beden ara..."
            aria-label="Dolapta ara"
            className="w-full min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-white pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 max-lg:[mask-image:linear-gradient(to_right,black_90%,transparent)]">
          <select
            id="wardrobe-category"
            name="wardrobeCategory"
            aria-label="Kategori filtresi"
            value={filter.category}
            onChange={(e) => setFilter({ category: e.target.value as GarmentCategory | 'all' })}
            className="min-h-[44px] shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs sm:text-sm text-[var(--ink-primary)] cursor-pointer"
          >
            <option value="all">Tüm Kategoriler</option>
            {CATEGORY_ORDER.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <select
            id="wardrobe-season"
            name="wardrobeSeason"
            aria-label="Mevsim filtresi"
            value={filter.season}
            onChange={(e) => setFilter({ season: e.target.value as SeasonTag | 'all' })}
            className="min-h-[44px] shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs sm:text-sm text-[var(--ink-primary)] cursor-pointer"
          >
            <option value="all">Tüm Mevsimler</option>
            {SEASON_ORDER.map((season) => (
              <option key={season} value={season}>
                {SEASON_LABELS[season]}
              </option>
            ))}
          </select>

          <select
            id="wardrobe-color"
            name="wardrobeColor"
            aria-label="Renk filtresi"
            value={filter.color}
            onChange={(e) => setFilter({ color: e.target.value as GarmentColorKey | 'all' })}
            className="min-h-[44px] shrink-0 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs sm:text-sm text-[var(--ink-primary)] cursor-pointer"
          >
            <option value="all">Tüm Renkler</option>
            {COLOR_ORDER.map((c) => (
              <option key={c} value={c}>
                {COLOR_PALETTE[c].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFilter({ favoritesOnly: !filter.favoritesOnly })}
            aria-pressed={filter.favoritesOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              filter.favoritesOnly
                ? 'border-[var(--accent-warm)] bg-[#FBF7F1] text-[var(--accent-warm)]'
                : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <Heart className="h-3.5 w-3.5" fill={filter.favoritesOnly ? 'currentColor' : 'none'} />
            Favoriler
          </button>

          {hasActiveFacetFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Sıfırla
            </button>
          )}
        </div>
      </section>

      {/* Çerçevesiz Editoryal Kıyafet Izgarası (@container) */}
      <section className="wardrobe-container">
        {loading ? (
          <div className="wardrobe-grid">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="flex flex-col gap-2.5">
                <div className="aspect-[3/4] w-full animate-pulse bg-[#F2F0EB]" />
                <div className="h-3.5 w-2/3 animate-pulse bg-[#ECEAE4] rounded" />
                <div className="h-3 w-1/3 animate-pulse bg-[#F0EEE8] rounded" />
              </div>
            ))}
          </div>
        ) : visibleGarments.length === 0 ? (
          <div className="py-16 text-center border border-dashed border-[var(--border-hairline)] rounded-xl bg-white/60 px-4">
            <h2 className="font-editorial text-xl text-[var(--ink-primary)]">
              {garments.length === 0
                ? 'Dolabınızda henüz parça yok'
                : lifecycleEmpty
                  ? lifecycleEmpty.title
                  : 'Bu filtrelerle eşleşen parça bulunamadı'}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-muted)] max-w-md mx-auto">
              {garments.length === 0
                ? 'Fotoğraf ekleyerek dijital gardırobunuzu oluşturmaya başlayabilir veya Profil sekmesinden 12 parçalık örnek kataloğu yükleyebilirsiniz.'
                : lifecycleEmpty
                  ? lifecycleEmpty.body
                  : 'Arama metnini veya seçili filtreleri temizleyerek diğer parçalarınızı görebilirsiniz.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {garments.length > 0 && !lifecycleEmpty && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  Filtreleri Temizle
                </button>
              )}
              {lifecycleEmpty &&
                onOpenAnalytics &&
                (filter.lifecycleStatus === 'cull_candidate' ||
                  filter.lifecycleStatus === 'try_30_days') && (
                  <button
                    type="button"
                    onClick={onOpenAnalytics}
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-hairline)] bg-white px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                  >
                    Analiz &amp; Sadeleştirme&apos;yi Aç
                  </button>
                )}
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:opacity-92 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Parça Ekle
              </button>
            </div>
          </div>
        ) : (
          <div className="wardrobe-grid">
            {visibleGarments.map((garment) => (
              <GarmentTile
                key={garment.id}
                garment={garment}
                cleanliness={cleanlinessMap[garment.id]}
                onOpen={(g) => setSelectedGarmentId(g.id)}
                onToggleFavorite={(id) => void toggleFavorite(id)}
              />
            ))}
          </div>
        )}
      </section>

      {uploadOpen && (
        <Suspense fallback={null}>
          <BatchUploadDialog
            open={uploadOpen}
            onClose={() => setUploadOpen(false)}
            onCommit={async (bundles) => {
              await addGarmentBundles(bundles);
            }}
          />
        </Suspense>
      )}

      {selectedGarment && (
        <Suspense fallback={null}>
          <GarmentDetailDialog
            garment={selectedGarment}
            onClose={() => setSelectedGarmentId(null)}
            onSave={updateGarment}
            onDelete={deleteGarment}
          />
        </Suspense>
      )}
    </div>
  );
};
