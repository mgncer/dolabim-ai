import type { NeedItem } from '../domain/analytics.ts';
import {
  COLOR_PALETTE,
  createGarment,
  formatScenarioLabel,
  type FabricWeight,
  type FormalityLevel,
  type Garment,
  type GarmentCategory,
  type GarmentColorKey,
  type ScenarioTag,
  type SeasonTag,
} from '../domain/garment.ts';
import type { UserStyleProfile } from '../domain/profile.ts';
import type { WearLog } from '../domain/wearLog.ts';
import { recommendOutfits } from './styleEngine.ts';

interface CapsuleArchetype {
  key: string;
  title: string;
  category: GarmentCategory;
  suggestedColor: GarmentColorKey;
  alternateColors: readonly GarmentColorKey[];
  seasons: SeasonTag[];
  fabricWeight: FabricWeight;
  formality: FormalityLevel;
  targetScenarios: ScenarioTag[];
  whyItMatters: string;
}

const MENSWEAR_CAPSULE_ARCHETYPES: readonly CapsuleArchetype[] = [
  {
    key: 'white_oxford',
    title: 'Beyaz Oxford veya Poplin Gömlek',
    category: 'top_shirt',
    suggestedColor: 'white',
    alternateColors: ['cream'],
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'light',
    formality: 4,
    targetScenarios: ['work', 'theater', 'special'],
    whyItMatters: 'İş, tiyatro ve özel gün katmanlarının en yüksek uyumlu temel gömleği.',
  },
  {
    key: 'navy_blazer',
    title: 'Lacivert Astarsız Yün Blazer',
    category: 'outerwear_jacket',
    suggestedColor: 'navy',
    alternateColors: ['charcoal'],
    seasons: ['spring', 'autumn', 'winter'],
    fabricWeight: 'medium',
    formality: 4,
    targetScenarios: ['work', 'theater', 'special'],
    whyItMatters: 'Tişört, gömlek ve trikoyu tek hamlede smart-casual veya resmi seviyeye taşır.',
  },
  {
    key: 'stone_chino',
    title: 'Taş / Bej Chino Pantolon',
    category: 'bottom_trousers',
    suggestedColor: 'beige',
    alternateColors: ['cream'],
    seasons: ['spring', 'summer', 'autumn'],
    fabricWeight: 'medium',
    formality: 3,
    targetScenarios: ['work', 'weekend', 'theater'],
    whyItMatters: 'Lacivert, zeytin, beyaz ve kahve üstlerin neredeyse tamamıyla yüksek kontrastlı uyum kurar.',
  },
  {
    key: 'charcoal_trousers',
    title: 'Antrasit Yün Kumaş Pantolon',
    category: 'bottom_trousers',
    suggestedColor: 'charcoal',
    alternateColors: ['grey'],
    seasons: ['spring', 'autumn', 'winter'],
    fabricWeight: 'medium',
    formality: 4,
    targetScenarios: ['work', 'theater', 'special'],
    whyItMatters: 'Tiyatro ve özel gün kombinleri için resmiyet omurgası sağlar.',
  },
  {
    key: 'indigo_denim',
    title: 'Koyu İndigo Düz Kesim Jean',
    category: 'bottom_denim',
    suggestedColor: 'indigo',
    alternateColors: ['navy'],
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    formality: 2,
    targetScenarios: ['weekend', 'work'],
    whyItMatters: 'Hafta sonu ve rahat ofis günlerinde üst parçaların kullanım sıklığını artırır.',
  },
  {
    key: 'black_derby',
    title: 'Siyah Deri Derby veya Oxford Ayakkabı',
    category: 'footwear',
    suggestedColor: 'black',
    alternateColors: [],
    seasons: ['spring', 'autumn', 'winter'],
    fabricWeight: 'medium',
    formality: 5,
    targetScenarios: ['special', 'work', 'theater'],
    whyItMatters: 'Resmi ve özel gün kombinlerinde ayakkabı resmiyet boşluğunu kapatır.',
  },
  {
    key: 'brown_loafer',
    title: 'Koyu Kahve Süet veya Deri Loafer',
    category: 'footwear',
    suggestedColor: 'brown',
    alternateColors: ['camel'],
    seasons: ['spring', 'summer', 'autumn'],
    fabricWeight: 'medium',
    formality: 4,
    targetScenarios: ['work', 'theater', 'weekend'],
    whyItMatters: 'Hem chino hem kumaş pantolonla geçiş yapan çok yönlü erkek giyim ayakkabısı.',
  },
  {
    key: 'white_sneaker',
    title: 'Minimalist Beyaz Deri Sneaker',
    category: 'footwear',
    suggestedColor: 'white',
    alternateColors: ['cream'],
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    formality: 2,
    targetScenarios: ['weekend', 'work'],
    whyItMatters: 'Hafta sonu ve smart-casual kombinlerde temiz ve modern bir taban oluşturur.',
  },
  {
    key: 'neutral_knit',
    title: 'Gri veya Ekru İnce Merinos Triko',
    category: 'top_knit',
    suggestedColor: 'grey',
    alternateColors: ['cream', 'beige'],
    seasons: ['autumn', 'winter', 'spring'],
    fabricWeight: 'medium',
    formality: 3,
    targetScenarios: ['work', 'theater', 'weekend'],
    whyItMatters: 'Gömlek üstünde veya blazer altında katmanlama esnekliğini katlar.',
  },
  {
    key: 'wool_overcoat',
    title: 'Devetüyü veya Lacivert Yün Kaban',
    category: 'outerwear_coat',
    suggestedColor: 'camel',
    alternateColors: ['navy', 'charcoal'],
    seasons: ['winter', 'autumn'],
    fabricWeight: 'heavy',
    formality: 4,
    targetScenarios: ['work', 'theater', 'special'],
    whyItMatters: 'Soğuk havalarda tüm ofis ve akşam kombinlerini tek dış katmanla tamamlar.',
  },
  {
    key: 'summer_polo',
    title: 'Lacivert veya Ekru Nefes Alan Polo / Keten Gömlek',
    category: 'top_shirt',
    suggestedColor: 'navy',
    alternateColors: ['cream', 'olive'],
    seasons: ['summer', 'spring'],
    fabricWeight: 'light',
    formality: 3,
    targetScenarios: ['weekend', 'work', 'theater'],
    whyItMatters: 'Yaz aylarında yalnızca tişörte bağlı kalmadan şık kombin çeşitliliği sunar.',
  },
  {
    key: 'black_belt',
    title: 'Siyah Minimalist Deri Kemer',
    category: 'accessory',
    suggestedColor: 'black',
    alternateColors: [],
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    formality: 4,
    targetScenarios: ['special', 'work', 'theater'],
    whyItMatters: 'Antrasit pantolon ve resmi kombinlerde renk bütünlüğünü tamamlar.',
  },
];

export interface ScenarioCoverage {
  scenario: 'work' | 'weekend' | 'theater' | 'special';
  label: string;
  viableOutfitCount: number;
  status: 'strong' | 'moderate' | 'gap';
}

export interface GapSuggestion {
  key: string;
  title: string;
  category: GarmentCategory;
  suggestedColor: GarmentColorKey;
  unlockedOutfitsEstimate: number;
  targetScenarios: ScenarioTag[];
  reason: string;
}

export interface WardrobeGapAnalysis {
  scenarioCoverages: ScenarioCoverage[];
  suggestions: GapSuggestion[];
  summaryNote: string;
}

const ANALYZED_SCENARIOS: ReadonlyArray<'work' | 'weekend' | 'theater' | 'special'> = [
  'work',
  'weekend',
  'theater',
  'special',
];

function countViableCombosForScenario(
  garments: readonly Garment[],
  profile: UserStyleProfile,
  wearLogs: readonly WearLog[],
  scenario: 'work' | 'weekend' | 'theater' | 'special',
): number {
  const seasonsToCheck: SeasonTag[] =
    scenario === 'weekend' ? ['spring', 'summer', 'autumn'] : ['spring', 'autumn', 'winter'];
  const uniqueSignatures = new Set<string>();

  for (const season of seasonsToCheck) {
    const res = recommendOutfits({
      garments,
      profile,
      wearLogs,
      feedback: [],
      scenario,
      season,
      limit: 8,
    });
    for (const rec of res.recommendations) {
      if (rec.score >= 62) {
        uniqueSignatures.add(rec.signature);
      }
    }
  }
  return uniqueSignatures.size;
}

function wardrobeHasEquivalent(
  activeGarments: readonly Garment[],
  archetype: CapsuleArchetype,
): boolean {
  const acceptableColors = new Set<GarmentColorKey>([
    archetype.suggestedColor,
    ...archetype.alternateColors,
  ]);

  return activeGarments.some((g) => {
    if (g.category !== archetype.category) return false;
    if (!acceptableColors.has(g.primaryColor)) return false;
    // Also ensure formality is in the same neighborhood (e.g. a casual tee != formal shirt, sneaker != derby)
    return Math.abs(g.formality - archetype.formality) <= 1;
  });
}

/**
 * Mevcut gardırobu senaryo ve kategori eksikleri açısından simüle eder;
 * dolapta zaten var olan parçaları tekrar önermeden en yüksek kombin çarpanlı
 * gerçek boşlukları sıralar.
 */
export function analyzeWardrobeGaps(
  garments: readonly Garment[],
  profile: UserStyleProfile,
  wearLogs: readonly WearLog[],
): WardrobeGapAnalysis {
  const active = garments.filter(
    (g) => g.lifecycleStatus !== 'archived' && g.condition !== 'doesnt_fit',
  );
  const avoidedColors = new Set(profile.avoidedColors);

  const baselineByScenario = new Map<'work' | 'weekend' | 'theater' | 'special', number>();
  const scenarioCoverages: ScenarioCoverage[] = ANALYZED_SCENARIOS.map((scenario) => {
    const count = countViableCombosForScenario(active, profile, wearLogs, scenario);
    baselineByScenario.set(scenario, count);
    return {
      scenario,
      label: formatScenarioLabel(scenario),
      viableOutfitCount: count,
      status: count >= 6 ? 'strong' : count >= 3 ? 'moderate' : 'gap',
    };
  });

  if (active.length === 0) {
    return {
      scenarioCoverages,
      suggestions: [],
      summaryNote: 'Boşluk analizi için önce dolabınıza aktif parçalar ekleyin.',
    };
  }

  const avoidedFitSet = new Set(profile.avoidedFits);
  const virtualFit =
    profile.preferredFits.find((f) => !avoidedFitSet.has(f)) ??
    (['regular', 'slim', 'relaxed'] as const).find((f) => !avoidedFitSet.has(f)) ??
    'regular';

  const suggestions: GapSuggestion[] = [];

  for (const arch of MENSWEAR_CAPSULE_ARCHETYPES) {
    if (avoidedColors.has(arch.suggestedColor)) continue;
    if (wardrobeHasEquivalent(active, arch)) continue;

    const virtualPiece = createGarment({
      id: `__virtual_${arch.key}`,
      name: arch.title,
      category: arch.category,
      primaryColor: arch.suggestedColor,
      pattern: 'solid',
      seasons: arch.seasons,
      fabricWeight: arch.fabricWeight,
      fit: virtualFit,
      formality: arch.formality,
      scenarios: arch.targetScenarios,
      originalImageBlobId: '__virtual_orig',
      processedImageBlobId: '__virtual_proc',
    });

    const augmented = [...active, virtualPiece];
    let unlockedTotal = 0;
    const boostedScenarios: ScenarioTag[] = [];

    const scenariosToSimulate = ANALYZED_SCENARIOS.filter((sc) =>
      arch.targetScenarios.includes(sc),
    );
    for (const scenario of scenariosToSimulate) {
      const base = baselineByScenario.get(scenario) ?? 0;
      const next = countViableCombosForScenario(augmented, profile, wearLogs, scenario);
      const diff = Math.max(0, next - base);
      if (diff > 0) {
        unlockedTotal += diff;
        boostedScenarios.push(scenario);
      }
    }

    // Also reward direct coverage of weak/gap scenarios even if baseline hit the cap of 8
    const coversWeakScenario = arch.targetScenarios.some((sc) => {
      const cov = scenarioCoverages.find((c) => c.scenario === sc);
      return cov && cov.status !== 'strong';
    });

    const estimatedMultiplier =
      unlockedTotal > 0 ? unlockedTotal : coversWeakScenario ? 3 : 2;

    const targetLabels = (boostedScenarios.length > 0 ? boostedScenarios : arch.targetScenarios)
      .slice(0, 2)
      .map(formatScenarioLabel)
      .join(' ve ');

    suggestions.push({
      key: arch.key,
      title: arch.title,
      category: arch.category,
      suggestedColor: arch.suggestedColor,
      unlockedOutfitsEstimate: estimatedMultiplier,
      targetScenarios: boostedScenarios.length > 0 ? boostedScenarios : [...arch.targetScenarios],
      reason: `${COLOR_PALETTE[arch.suggestedColor].label} tonunda bu eksik parça ${targetLabels} senaryolarında tahmini +${estimatedMultiplier} yeni kombin açar. ${arch.whyItMatters}`,
    });
  }

  suggestions.sort(
    (a, b) =>
      b.unlockedOutfitsEstimate - a.unlockedOutfitsEstimate ||
      a.title.localeCompare(b.title, 'tr-TR'),
  );

  const weakCount = scenarioCoverages.filter((c) => c.status === 'gap').length;
  const summaryNote =
    weakCount > 0
      ? `${weakCount} kullanım senaryosunda düşük kombin çeşitliliği tespit edildi. Öncelik alışveriş değil, yüksek kombin çarpanlı gerçek eksikleri görmektir.`
      : 'Temel senaryolarınız dengeli görünüyor; aşağıda dolabınızı en az eklemeyle genişletebilecek tamamlayıcı eksikler listelenmiştir.';

  return {
    scenarioCoverages,
    suggestions: suggestions.slice(0, 5),
    summaryNote,
  };
}

export interface SaveNeedInput {
  id?: string;
  title: string;
  category: GarmentCategory;
  suggestedColor: GarmentColorKey;
  reason: string;
  unlockedOutfitsEstimate?: number;
  targetScenarios?: ScenarioTag[];
  createdAt?: string;
}

function makeNeedId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `need_${globalThis.crypto.randomUUID()}`;
  }
  return `need_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createNeedItem(
  input: SaveNeedInput,
  nowIso = new Date().toISOString(),
): NeedItem {
  const title = input.title.trim();
  if (!title) {
    throw new Error('İhtiyaç başlığı boş olamaz.');
  }
  const reason = input.reason.trim() || 'Kişisel gardırop eksiği.';
  const targetScenarios =
    input.targetScenarios && input.targetScenarios.length > 0
      ? Array.from(new Set(input.targetScenarios))
      : ['work'];

  return {
    id: input.id ?? makeNeedId(),
    title,
    category: input.category,
    suggestedColor: input.suggestedColor,
    reason,
    unlockedOutfitsEstimate: Math.max(0, Math.round(input.unlockedOutfitsEstimate ?? 0)),
    targetScenarios,
    createdAt: input.createdAt ?? nowIso,
  };
}
