import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import { createDefaultUserProfile } from '../../src/core/domain/profile.ts';
import { analyzeWardrobeGaps, createNeedItem } from '../../src/core/services/gapAnalyzer.ts';

describe('gapAnalyzer', () => {
  it('identifies high-multiplier missing wardrobe pieces without recommending items already owned', () => {
    const minimalistWardrobe = [
      createGarment({
        id: 'g_tee',
        name: 'Beyaz Tişört',
        category: 'top_tshirt',
        primaryColor: 'white',
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        formality: 2,
        scenarios: ['weekend'],
        originalImageBlobId: 'o1',
        processedImageBlobId: 'p1',
      }),
      createGarment({
        id: 'g_jean',
        name: 'Koyu İndigo Jean',
        category: 'bottom_denim',
        primaryColor: 'indigo',
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        formality: 2,
        scenarios: ['weekend'],
        originalImageBlobId: 'o2',
        processedImageBlobId: 'p2',
      }),
      createGarment({
        id: 'g_sneaker',
        name: 'Beyaz Deri Sneaker',
        category: 'footwear',
        primaryColor: 'white',
        seasons: ['spring', 'summer', 'autumn', 'winter'],
        formality: 2,
        scenarios: ['weekend'],
        originalImageBlobId: 'o3',
        processedImageBlobId: 'p3',
      }),
    ];

    const analysis = analyzeWardrobeGaps(minimalistWardrobe, createDefaultUserProfile(), []);
    expect(analysis.scenarioCoverages).toHaveLength(4);
    expect(analysis.suggestions.length).toBeGreaterThan(0);

    // Must not recommend white sneaker or indigo denim since user already owns them
    expect(analysis.suggestions.some((s) => s.key === 'white_sneaker')).toBe(false);
    expect(analysis.suggestions.some((s) => s.key === 'indigo_denim')).toBe(false);

    // Every suggestion must have positive unlocked outfit estimate and Turkish explanation
    for (const sug of analysis.suggestions) {
      expect(sug.unlockedOutfitsEstimate).toBeGreaterThan(0);
      expect(sug.reason).toMatch(/yeni kombin/);
    }
  });

  it('validates NeedItem creation and rejects blank titles', () => {
    expect(() =>
      createNeedItem({
        title: '   ',
        category: 'footwear',
        suggestedColor: 'black',
        reason: 'Resmi kombin',
      }),
    ).toThrow(/boş olamaz/);

    const item = createNeedItem({
      title: '  Siyah Deri Derby  ',
      category: 'footwear',
      suggestedColor: 'black',
      reason: 'Özel gün eksiği',
      unlockedOutfitsEstimate: 7,
      targetScenarios: ['special', 'work', 'special'],
    });
    expect(item.title).toBe('Siyah Deri Derby');
    expect(item.targetScenarios).toEqual(['special', 'work']);
    expect(item.unlockedOutfitsEstimate).toBe(7);

    const emptyAnalysis = analyzeWardrobeGaps([], createDefaultUserProfile(), []);
    expect(emptyAnalysis.suggestions).toHaveLength(0);
  });
});
