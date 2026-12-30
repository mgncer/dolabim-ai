import { describe, expect, it } from 'vitest';
import { createGarment, type Garment } from '../../src/core/domain/garment.ts';
import { createDefaultUserProfile } from '../../src/core/domain/profile.ts';
import {
  buildComboSignature,
  localRuleBasedAdvisor,
  recommendOutfits,
} from '../../src/core/services/styleEngine.ts';
import { createWearLogEntry } from '../../src/core/services/wearLogRules.ts';

function buildStarterWardrobe(): Garment[] {
  return [
    createGarment({
      id: 'g_tee',
      name: 'Beyaz Ağır Gramaj Tişört',
      category: 'top_tshirt',
      primaryColor: 'white',
      pattern: 'solid',
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      fabricWeight: 'light',
      fit: 'regular',
      formality: 2,
      scenarios: ['weekend', 'work'],
      originalImageBlobId: 'o1',
      processedImageBlobId: 'p1',
    }),
    createGarment({
      id: 'g_knit',
      name: 'Lacivert Jakar Desenli Triko',
      category: 'top_knit',
      primaryColor: 'navy',
      pattern: 'jacquard_knit',
      seasons: ['autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 3,
      scenarios: ['weekend', 'theater', 'work'],
      originalImageBlobId: 'o2',
      processedImageBlobId: 'p2',
    }),
    createGarment({
      id: 'g_shirt',
      name: 'Açık Mavi Oxford Gömlek',
      category: 'top_shirt',
      primaryColor: 'light_blue',
      pattern: 'textured',
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      fabricWeight: 'light',
      fit: 'regular',
      formality: 4,
      scenarios: ['work', 'theater', 'special'],
      originalImageBlobId: 'o3',
      processedImageBlobId: 'p3',
    }),
    createGarment({
      id: 'g_blazer',
      name: 'Gece Laciverti Yün Blazer',
      category: 'outerwear_jacket',
      primaryColor: 'navy',
      pattern: 'solid',
      seasons: ['spring', 'autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 4,
      scenarios: ['work', 'theater', 'special'],
      originalImageBlobId: 'o4',
      processedImageBlobId: 'p4',
    }),
    createGarment({
      id: 'g_coat',
      name: 'Devetüyü Klasik Yün Kaban',
      category: 'outerwear_coat',
      primaryColor: 'camel',
      pattern: 'solid',
      seasons: ['winter'],
      fabricWeight: 'heavy',
      fit: 'regular',
      formality: 4,
      scenarios: ['work', 'theater', 'special'],
      originalImageBlobId: 'o5',
      processedImageBlobId: 'p5',
    }),
    createGarment({
      id: 'g_chino',
      name: 'Taş Bej Chino Pantolon',
      category: 'bottom_trousers',
      primaryColor: 'beige',
      pattern: 'solid',
      seasons: ['spring', 'summer', 'autumn'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 3,
      scenarios: ['work', 'weekend', 'theater'],
      originalImageBlobId: 'o6',
      processedImageBlobId: 'p6',
    }),
    createGarment({
      id: 'g_jean',
      name: 'Koyu İndigo Selvedge Jean',
      category: 'bottom_denim',
      primaryColor: 'indigo',
      pattern: 'solid',
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'slim',
      formality: 2,
      scenarios: ['weekend', 'work'],
      originalImageBlobId: 'o7',
      processedImageBlobId: 'p7',
    }),
    createGarment({
      id: 'g_wool_trousers',
      name: 'Antrasit Yün Kumaş Pantolon',
      category: 'bottom_trousers',
      primaryColor: 'charcoal',
      pattern: 'solid',
      seasons: ['spring', 'autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 5,
      scenarios: ['work', 'theater', 'special'],
      originalImageBlobId: 'o8',
      processedImageBlobId: 'p8',
    }),
    createGarment({
      id: 'g_loafer',
      name: 'Kahve Süet Penny Loafer',
      category: 'footwear',
      primaryColor: 'brown',
      pattern: 'solid',
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 4,
      scenarios: ['work', 'theater', 'special'],
      originalImageBlobId: 'o9',
      processedImageBlobId: 'p9',
    }),
    createGarment({
      id: 'g_sneaker',
      name: 'Beyaz Deri Minimalist Sneaker',
      category: 'footwear',
      primaryColor: 'white',
      pattern: 'solid',
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 2,
      scenarios: ['weekend', 'work'],
      originalImageBlobId: 'o10',
      processedImageBlobId: 'p10',
    }),
    createGarment({
      id: 'g_belt',
      name: 'Kahve Deri Kemer',
      category: 'accessory',
      primaryColor: 'brown',
      pattern: 'solid',
      seasons: ['spring', 'summer', 'autumn', 'winter'],
      fabricWeight: 'medium',
      fit: 'regular',
      formality: 4,
      scenarios: ['work', 'theater', 'special'],
      originalImageBlobId: 'o11',
      processedImageBlobId: 'p11',
    }),
  ];
}

describe('styleEngine', () => {
  it('generates at least 3 distinct, explainable recommendations for every core scenario via AdvisorPort', async () => {
    const garments = buildStarterWardrobe();
    const profile = createDefaultUserProfile();

    for (const scenario of ['work', 'weekend', 'theater', 'special'] as const) {
      const res = await localRuleBasedAdvisor.recommend({
        garments,
        profile,
        wearLogs: [],
        feedback: [],
        scenario,
        season: 'autumn',
        limit: 4,
      });

      expect(res.recommendations.length).toBeGreaterThanOrEqual(3);
      const uniqueSigs = new Set(res.recommendations.map((r) => r.signature));
      expect(uniqueSigs.size).toBe(res.recommendations.length);

      for (const rec of res.recommendations) {
        expect(rec.score).toBeGreaterThanOrEqual(40);
        expect(rec.score).toBeLessThanOrEqual(100);
        expect(rec.explanation.length).toBeGreaterThan(20);
        // Honesty check: deterministic engine never claims AI branding
        expect(rec.engineLabel).toContain('Kural Tabanlı');
      }
    }
  });

  it('respects avoidedColors, avoidedFits, archived/laundry constraints, and excludes heavy coats in summer', () => {
    const garments = buildStarterWardrobe();
    const archivedKnit = { ...garments[1], lifecycleStatus: 'archived' as const };
    const laundryTee = { ...garments[0], condition: 'laundry' as const };
    const modified = [laundryTee, archivedKnit, ...garments.slice(2)];

    const profile = {
      ...createDefaultUserProfile(),
      avoidedColors: ['beige' as const],
      avoidedFits: ['slim' as const],
    };

    const summerRes = recommendOutfits({
      garments: modified,
      profile,
      wearLogs: [],
      feedback: [],
      scenario: 'work',
      season: 'summer',
      limit: 4,
    });

    expect(summerRes.recommendations.length).toBeGreaterThan(0);
    for (const rec of summerRes.recommendations) {
      expect(rec.garmentIds).not.toContain('g_knit');  // archived
      expect(rec.garmentIds).not.toContain('g_tee');   // laundry
      expect(rec.garmentIds).not.toContain('g_chino'); // avoided color beige
      expect(rec.garmentIds).not.toContain('g_jean');  // avoided fit slim
      expect(rec.garmentIds).not.toContain('g_coat');  // heavy winter coat in summer
    }
  });

  it('applies like/dislike feedback weights and boosts forgotten or 30-day-trial garments', () => {
    const garments = buildStarterWardrobe().map((g) =>
      g.id === 'g_knit' ? { ...g, lifecycleStatus: 'try_30_days' as const } : g,
    );
    const profile = createDefaultUserProfile();

    // Mark shirt + wool trousers as worn today so knit gets rotation priority
    const logs = [
      createWearLogEntry({
        date: '2026-12-30',
        scenario: 'work',
        garmentIds: ['g_shirt', 'g_wool_trousers', 'g_loafer'],
      }),
    ];

    const base = recommendOutfits({
      garments,
      profile,
      wearLogs: logs,
      feedback: [],
      scenario: 'theater',
      season: 'winter',
      limit: 4,
      now: new Date(2026, 11, 30),
    });

    const topRec = base.recommendations[0];
    expect(topRec).toBeDefined();

    const afterDislike = recommendOutfits({
      garments,
      profile,
      wearLogs: logs,
      feedback: [
        {
          id: 'fb_1',
          garmentIdsSignature: buildComboSignature(topRec.garmentIds),
          scenario: 'theater',
          vote: 'dislike',
          reasonTag: 'color',
          createdAt: '2026-12-30T10:00:00.000Z',
        },
      ],
      scenario: 'theater',
      season: 'winter',
      limit: 4,
      now: new Date(2026, 11, 30),
    });

    const sameAfter = afterDislike.recommendations.find((r) => r.signature === topRec.signature);
    if (sameAfter) {
      expect(sameAfter.score).toBeLessThan(topRec.score);
    } else {
      // Disliked combo dropped out of top 4 altogether
      expect(afterDislike.recommendations[0].signature).not.toBe(topRec.signature);
    }

    const withKnit = base.recommendations.find((r) => r.garmentIds.includes('g_knit'));
    expect(withKnit?.breakdown.rotationBonus).toBeGreaterThan(0);

    // Pinning an accessory on weekend or pinning outerwear in summer must still return valid combos
    const pinnedBelt = recommendOutfits({
      garments,
      profile,
      wearLogs: [],
      feedback: [],
      scenario: 'weekend',
      season: 'summer',
      pinnedGarmentId: 'g_belt',
      limit: 3,
    });
    expect(pinnedBelt.recommendations.length).toBeGreaterThan(0);
    expect(pinnedBelt.recommendations.every((r) => r.garmentIds.includes('g_belt'))).toBe(true);
  });
});
