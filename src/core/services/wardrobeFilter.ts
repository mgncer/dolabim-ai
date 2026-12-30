import {
  CATEGORY_ORDER,
  type Garment,
  type GarmentCategory,
  type GarmentColorKey,
  type LifecycleStatus,
  type ScenarioTag,
  type SeasonTag,
} from '../domain/garment.ts';

export type WardrobeSortKey = 'newest' | 'name' | 'category';

export interface WardrobeFilterState {
  query: string;
  lifecycleStatus: LifecycleStatus | 'all';
  category: GarmentCategory | 'all';
  color: GarmentColorKey | 'all';
  season: SeasonTag | 'all';
  scenario: ScenarioTag | 'all';
  favoritesOnly: boolean;
  sortBy: WardrobeSortKey;
}

export const INITIAL_WARDROBE_FILTER: WardrobeFilterState = {
  query: '',
  lifecycleStatus: 'active',
  category: 'all',
  color: 'all',
  season: 'all',
  scenario: 'all',
  favoritesOnly: false,
  sortBy: 'category',
};

const CATEGORY_RANK = new Map<GarmentCategory, number>(
  CATEGORY_ORDER.map((cat, idx) => [cat, idx]),
);

function normalizeTr(value: string): string {
  return value.toLocaleLowerCase('tr-TR').trim();
}

export function filterGarments(
  garments: readonly Garment[],
  filter: WardrobeFilterState,
): Garment[] {
  const normalizedQuery = normalizeTr(filter.query);

  const filtered = garments.filter((item) => {
    if (filter.lifecycleStatus !== 'all' && item.lifecycleStatus !== filter.lifecycleStatus) {
      return false;
    }
    if (filter.category !== 'all' && item.category !== filter.category) {
      return false;
    }
    if (filter.color !== 'all' && item.primaryColor !== filter.color && item.secondaryColor !== filter.color) {
      return false;
    }
    if (filter.season !== 'all' && !item.seasons.includes(filter.season)) {
      return false;
    }
    if (filter.scenario !== 'all' && !item.scenarios.includes(filter.scenario)) {
      return false;
    }
    if (filter.favoritesOnly && !item.isFavorite) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = normalizeTr(
        [item.name, item.brand ?? '', item.notes ?? '', item.sizeLabel ?? ''].join(' '),
      );
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (filter.sortBy === 'name') {
      return a.name.localeCompare(b.name, 'tr-TR');
    }
    if (filter.sortBy === 'category') {
      const ra = CATEGORY_RANK.get(a.category) ?? 99;
      const rb = CATEGORY_RANK.get(b.category) ?? 99;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, 'tr-TR');
    }
    // newest first
    const byCreated = b.createdAt.localeCompare(a.createdAt);
    if (byCreated !== 0) return byCreated;
    return a.name.localeCompare(b.name, 'tr-TR');
  });
}

export function countByLifecycle(
  garments: readonly Garment[],
): Record<LifecycleStatus | 'all', number> {
  const counts: Record<LifecycleStatus | 'all', number> = {
    all: garments.length,
    active: 0,
    cull_candidate: 0,
    try_30_days: 0,
    archived: 0,
  };
  for (const item of garments) {
    counts[item.lifecycleStatus] += 1;
  }
  return counts;
}
