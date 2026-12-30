import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import {
  checkWearLogDuplicate,
  computeWearAnalytics,
  createWearLogEntry,
} from '../../src/core/services/wearLogRules.ts';

describe('wearLogRules', () => {
  const shirt = createGarment({
    id: 'shirt_1',
    name: 'Açık Mavi Oxford',
    category: 'top_shirt',
    primaryColor: 'light_blue',
    purchasePrice: 1800,
    originalImageBlobId: 'o1',
    processedImageBlobId: 'p1',
  });
  const chino = createGarment({
    id: 'chino_1',
    name: 'Taş Chino',
    category: 'bottom_trousers',
    primaryColor: 'beige',
    purchasePrice: 2000,
    originalImageBlobId: 'o2',
    processedImageBlobId: 'p2',
  });
  const blazer = createGarment({
    id: 'blazer_1',
    name: 'Lacivert Blazer',
    category: 'outerwear_jacket',
    primaryColor: 'navy',
    purchasePrice: 6000,
    originalImageBlobId: 'o3',
    processedImageBlobId: 'p3',
  });

  it('prevents duplicate logs for same date + scenario + garment set regardless of order, while allowing same-day different scenario', () => {
    const existing = [
      createWearLogEntry({
        id: 'log_1',
        date: '2026-12-30',
        scenario: 'work',
        garmentIds: ['shirt_1', 'chino_1'],
      }),
    ];

    // Exact same set in reverse order + same date + same scenario -> BLOCKED
    const dup = checkWearLogDuplicate(existing, '2026-12-30', 'work', ['chino_1', 'shirt_1']);
    expect(dup.isDuplicate).toBe(true);
    expect(dup.conflictingLog?.id).toBe('log_1');

    // Editing the same log itself -> ALLOWED
    const selfEdit = checkWearLogDuplicate(existing, '2026-12-30', 'work', ['chino_1', 'shirt_1'], 'log_1');
    expect(selfEdit.isDuplicate).toBe(false);

    // Same day + same clothes + DIFFERENT scenario ('theater') -> ALLOWED
    const diffScenario = checkWearLogDuplicate(existing, '2026-12-30', 'theater', ['shirt_1', 'chino_1']);
    expect(diffScenario.isDuplicate).toBe(false);

    // Different day + same scenario + same clothes -> ALLOWED
    const diffDay = checkWearLogDuplicate(existing, '2026-12-29', 'work', ['shirt_1', 'chino_1']);
    expect(diffDay.isDuplicate).toBe(false);
  });

  it('computes wear counts, forgotten items, diversity score, and cost-per-wear accurately', () => {
    const logs = [
      createWearLogEntry({
        id: 'l1',
        date: '2026-12-01',
        scenario: 'work',
        garmentIds: ['shirt_1', 'chino_1'],
      }),
      createWearLogEntry({
        id: 'l2',
        date: '2026-12-10',
        scenario: 'work',
        garmentIds: ['shirt_1', 'chino_1'],
      }),
      createWearLogEntry({
        id: 'l3',
        date: '2026-11-15',
        scenario: 'theater',
        garmentIds: ['blazer_1'],
      }),
    ];

    const analytics = computeWearAnalytics([shirt, chino, blazer], logs, [], {
      now: new Date(2026, 11, 30), // Dec 30, 2026
      forgottenDays: 30,
    });

    expect(analytics.totalLogs).toBe(3);
    expect(analytics.uniqueCombinations).toBe(2);
    expect(analytics.wornActiveCount).toBe(3);
    expect(analytics.activeCoveragePct).toBe(100);

    const shirtStat = analytics.garmentStats.find((s) => s.garment.id === 'shirt_1')!;
    expect(shirtStat.wearCount).toBe(2);
    expect(shirtStat.costPerWear).toBe(900); // 1800 / 2

    const chinoStat = analytics.garmentStats.find((s) => s.garment.id === 'chino_1')!;
    expect(chinoStat.costPerWear).toBe(1000); // 2000 / 2

    const blazerStat = analytics.garmentStats.find((s) => s.garment.id === 'blazer_1')!;
    expect(blazerStat.wearCount).toBe(1);
    expect(blazerStat.costPerWear).toBe(6000);
    expect(blazerStat.daysSinceLastWear).toBe(45);
    expect(analytics.forgotten.map((s) => s.garment.id)).toEqual(['blazer_1']);
  });
});
