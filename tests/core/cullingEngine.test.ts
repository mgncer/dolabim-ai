import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import {
  applyCullingDecision,
  countWeeksInOwnSeason,
  evaluateCullingCandidates,
  evaluateFirstDayQuickScan,
} from '../../src/core/services/cullingEngine.ts';
import { createWearLogEntry } from '../../src/core/services/wearLogRules.ts';

describe('cullingEngine', () => {
  it('never flags a winter coat as a cull candidate during summer', () => {
    const winterCoat = createGarment({
      id: 'coat_winter',
      name: 'Devetüyü Kışlık Kaban',
      category: 'outerwear_coat',
      primaryColor: 'camel',
      seasons: ['winter'],
      scenarios: ['work'],
      createdAt: '2025-11-01T10:00:00.000Z',
      originalImageBlobId: 'o1',
      processedImageBlobId: 'p1',
    });
    const summerTee = createGarment({
      id: 'tee_summer',
      name: 'Yazlık Beyaz Tişört',
      category: 'top_tshirt',
      primaryColor: 'white',
      seasons: ['summer'],
      scenarios: ['weekend'],
      createdAt: '2026-05-15T10:00:00.000Z',
      originalImageBlobId: 'o2',
      processedImageBlobId: 'p2',
    });

    const summerDate = new Date(2026, 7, 15); // August 15, 2026 (Summer)
    const evalSummer = evaluateCullingCandidates([winterCoat, summerTee], [], {
      minWeeksInSeason: 8,
      maxWearsToFlag: 1,
    }, summerDate);

    expect(evalSummer.currentSeason).toBe('summer');
    expect(evalSummer.hasSufficientData).toBe(true);
    expect(evalSummer.offSeasonProtectedCount).toBe(1);
    expect(evalSummer.candidates.map((c) => c.garment.id)).toEqual(['tee_summer']);
    expect(evalSummer.candidates.some((c) => c.garment.id === 'coat_winter')).toBe(false);
  });

  it('returns insufficient data instead of inventing candidates when tracking window is below 8 weeks', () => {
    const freshItem = createGarment({
      id: 'fresh_1',
      name: 'Yeni Kazak',
      category: 'top_knit',
      primaryColor: 'navy',
      seasons: ['winter'],
      scenarios: ['weekend'],
      createdAt: '2026-12-20T10:00:00.000Z',
      originalImageBlobId: 'o1',
      processedImageBlobId: 'p1',
    });
    const res = evaluateCullingCandidates([freshItem], [], {
      minWeeksInSeason: 8,
      maxWearsToFlag: 1,
    }, new Date(2026, 11, 30));

    expect(res.hasSufficientData).toBe(false);
    expect(res.candidates).toHaveLength(0);
    expect(res.insufficientDataMessage).toMatch(/8 hafta/);

    // Even with 5+ wear logs, if no garment reached its seasonal tracking window, stay honest
    const fiveLogs = [1, 2, 3, 4, 5].map((day) =>
      createWearLogEntry({ date: `2026-12-2${day}`, scenario: 'weekend', garmentIds: ['fresh_1'] }),
    );
    const resWithLogs = evaluateCullingCandidates([freshItem], fiveLogs, {
      minWeeksInSeason: 8,
      maxWearsToFlag: 1,
    }, new Date(2026, 11, 30));
    expect(resWithLogs.hasSufficientData).toBe(false);
    expect(resWithLogs.candidates).toHaveLength(0);
  });

  it('separates special-occasion-only items with yearly window and excludes try_30_days from candidates', () => {
    const tux = createGarment({
      id: 'tux_1',
      name: 'Smokin Ceket',
      category: 'outerwear_jacket',
      primaryColor: 'black',
      seasons: ['winter', 'autumn', 'spring', 'summer'],
      scenarios: ['special'],
      createdAt: '2025-12-01T10:00:00.000Z',
      originalImageBlobId: 'o1',
      processedImageBlobId: 'p1',
    });
    const newTux = createGarment({
      id: 'tux_new',
      name: 'Yeni Smokin',
      category: 'outerwear_jacket',
      primaryColor: 'navy',
      seasons: ['winter', 'autumn', 'spring', 'summer'],
      scenarios: ['special'],
      createdAt: '2026-09-01T10:00:00.000Z',
      originalImageBlobId: 'o3',
      processedImageBlobId: 'p3',
    });
    const regularShirt = createGarment({
      id: 'shirt_reg',
      name: 'Günlük Gömlek',
      category: 'top_shirt',
      primaryColor: 'white',
      seasons: ['winter'],
      scenarios: ['work'],
      createdAt: '2026-09-01T10:00:00.000Z',
      originalImageBlobId: 'o2',
      processedImageBlobId: 'p2',
    });

    const evalRes = evaluateCullingCandidates(
      [tux, newTux, regularShirt],
      [createWearLogEntry({ date: '2026-12-10', scenario: 'work', garmentIds: ['shirt_reg'] })],
      { minWeeksInSeason: 4, maxWearsToFlag: 1 },
      new Date(2026, 11, 30),
    );
    expect(evalRes.candidates.map((c) => c.garment.id)).toEqual(['shirt_reg']);
    // Only the ~1-year-old special-occasion jacket surfaces for yearly review
    expect(evalRes.specialOccasionReview.map((c) => c.garment.id)).toEqual(['tux_1']);

    // Once placed in try_30_days, it must no longer appear in candidates
    const onTrial = applyCullingDecision(regularShirt, 'try_30_days', '2026-12-30T10:00:00.000Z');
    const afterTrial = evaluateCullingCandidates(
      [tux, onTrial],
      [],
      { minWeeksInSeason: 4, maxWearsToFlag: 1 },
      new Date(2026, 11, 30),
    );
    expect(afterTrial.candidates).toHaveLength(0);

    // Quick scan + decisions
    expect(evaluateFirstDayQuickScan({ wornInLast12Months: false, fitsWell: false, wouldBuyAgain: false }).suggestion).toBe('cull_candidate');
    expect(evaluateFirstDayQuickScan({ wornInLast12Months: false, fitsWell: true, wouldBuyAgain: true }).suggestion).toBe('try_30_days');
    expect(evaluateFirstDayQuickScan({ wornInLast12Months: true, fitsWell: true, wouldBuyAgain: true }).suggestion).toBe('keep');

    const archived = applyCullingDecision(regularShirt, 'donate', '2026-12-30T10:00:00.000Z');
    expect(archived.lifecycleStatus).toBe('archived');
    expect(archived.archiveReason).toBe('donate');

    const restored = applyCullingDecision(archived, 'keep', '2026-12-30T11:00:00.000Z');
    expect(restored.lifecycleStatus).toBe('active');
    expect(restored.archiveReason).toBeUndefined();

    expect(countWeeksInOwnSeason('2026-06-01T00:00:00.000Z', ['winter'], new Date(2026, 7, 30))).toBe(0);
  });
});
