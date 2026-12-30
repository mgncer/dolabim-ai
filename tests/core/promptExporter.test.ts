import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import { createDefaultUserProfile } from '../../src/core/domain/profile.ts';
import { buildExternalStylistPrompt } from '../../src/core/services/promptExporter.ts';

describe('promptExporter', () => {
  const activeGarment = createGarment({
    id: 'g1',
    name: 'Lacivert Blazer',
    category: 'outerwear_jacket',
    primaryColor: 'navy',
    seasons: ['autumn', 'winter'],
    originalImageBlobId: 'o1',
    processedImageBlobId: 'p1',
  });
  const archivedGarment = createGarment({
    id: 'g2',
    name: 'Arşiv Eski Kazak',
    category: 'top_knit',
    primaryColor: 'grey',
    lifecycleStatus: 'archived',
    originalImageBlobId: 'o2',
    processedImageBlobId: 'p2',
  });
  const profile = {
    ...createDefaultUserProfile(),
    ageRange: '35-44' as const,
    heightCm: 181,
    weightKg: 79,
    usualTopSize: 'L',
    avoidedColors: ['black' as const],
  };

  it('omits body metrics by default when includeBodyMetrics is false and excludes archived items', () => {
    const prompt = buildExternalStylistPrompt({
      garments: [activeGarment, archivedGarment],
      profile,
      scenario: 'theater',
      season: 'winter',
      includeBodyMetrics: false,
      userNote: 'Akşam serin olacak',
    });

    expect(prompt).toContain('Lacivert Blazer');
    expect(prompt).not.toContain('Arşiv Eski Kazak');
    expect(prompt).toContain('Tiyatro');
    expect(prompt).toContain('Akşam serin olacak');
    expect(prompt).toContain('Siyah');
    expect(prompt).not.toContain('181 cm');
    expect(prompt).not.toContain('79 kg');
    expect(prompt).not.toContain('35-44');
  });

  it('includes body metrics only when explicitly opted in', () => {
    const prompt = buildExternalStylistPrompt({
      garments: [activeGarment],
      profile,
      scenario: 'work',
      season: 'autumn',
      includeBodyMetrics: true,
    });

    expect(prompt).toContain('181 cm');
    expect(prompt).toContain('79 kg');
    expect(prompt).toContain('35-44');
    expect(prompt).toContain('Üst beden: L');
  });
});
