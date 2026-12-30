import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import {
  countByLifecycle,
  filterGarments,
  INITIAL_WARDROBE_FILTER,
} from '../../src/core/services/wardrobeFilter.ts';

describe('wardrobeFilter service', () => {
  const items = [
    createGarment(
      {
        id: '1',
        name: 'Açık Mavi İnce Gömlek',
        category: 'top_shirt',
        primaryColor: 'light_blue',
        seasons: ['spring', 'summer'],
        scenarios: ['work'],
        isFavorite: true,
        brand: 'İtalyan Atölye',
        originalImageBlobId: 'o1',
        processedImageBlobId: 'p1',
      },
      '2026-01-01T10:00:00.000Z',
    ),
    createGarment(
      {
        id: '2',
        name: 'Devetüyü Kışlık Kaban',
        category: 'outerwear_coat',
        primaryColor: 'camel',
        seasons: ['winter'],
        scenarios: ['work', 'theater'],
        lifecycleStatus: 'archived',
        archiveReason: 'seasonal_store',
        originalImageBlobId: 'o2',
        processedImageBlobId: 'p2',
      },
      '2026-01-02T10:00:00.000Z',
    ),
    createGarment(
      {
        id: '3',
        name: 'Beyaz Tişört',
        category: 'top_tshirt',
        primaryColor: 'white',
        seasons: ['summer', 'spring', 'autumn'],
        scenarios: ['weekend'],
        lifecycleStatus: 'active',
        originalImageBlobId: 'o3',
        processedImageBlobId: 'p3',
      },
      '2026-01-03T10:00:00.000Z',
    ),
  ];

  it('filters by lifecycle status and counts accurately', () => {
    const counts = countByLifecycle(items);
    expect(counts.all).toBe(3);
    expect(counts.active).toBe(2);
    expect(counts.archived).toBe(1);

    const archived = filterGarments(items, {
      ...INITIAL_WARDROBE_FILTER,
      lifecycleStatus: 'archived',
    });
    expect(archived.map((g) => g.id)).toEqual(['2']);
  });

  it('supports Turkish case-insensitive search and facet combinations', () => {
    const byQuery = filterGarments(items, {
      ...INITIAL_WARDROBE_FILTER,
      lifecycleStatus: 'all',
      query: 'italyan',
    });
    expect(byQuery.map((g) => g.id)).toEqual(['1']);

    const byColorAndFav = filterGarments(items, {
      ...INITIAL_WARDROBE_FILTER,
      lifecycleStatus: 'all',
      color: 'light_blue',
      favoritesOnly: true,
    });
    expect(byColorAndFav.map((g) => g.id)).toEqual(['1']);

    const bySeason = filterGarments(items, {
      ...INITIAL_WARDROBE_FILTER,
      lifecycleStatus: 'all',
      season: 'winter',
    });
    expect(bySeason.map((g) => g.id)).toEqual(['2']);
  });
});
