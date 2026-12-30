import {
  COLOR_PALETTE,
  formatScenarioLabel,
  SEASON_LABELS,
  type FabricWeight,
  type FitType,
  type Garment,
  type GarmentColorKey,
  type GarmentPattern,
  type ScenarioTag,
  type SeasonTag,
} from '../domain/garment.ts';
import type { RecommendationFeedback, UserStyleProfile } from '../domain/profile.ts';
import type { WearLog } from '../domain/wearLog.ts';
import type {
  AdvisorPort,
  StyleRecommendation,
  StyleRecommendationRequest,
  StyleRecommendationResult,
  StyleScoreBreakdown,
} from '../ports/advisorPort.ts';
import type { GarmentCleanlinessEstimate } from './laundryEstimator.ts';
import { scoreOutfitForWeather } from './weatherRules.ts';
import { getLocalDateString } from './wearLogRules.ts';

export const LOCAL_STYLE_ENGINE_LABEL = 'Kural Tabanlı Yerel Stil Motoru';

const NEUTRAL_COLORS = new Set<GarmentColorKey>([
  'white',
  'cream',
  'beige',
  'camel',
  'brown',
  'navy',
  'charcoal',
  'grey',
  'black',
  'indigo',
]);

const ACCENT_COLORS = new Set<GarmentColorKey>(['olive', 'burgundy', 'terracotta', 'light_blue', 'multi']);

const HARMONIOUS_PAIRS: Record<GarmentColorKey, readonly GarmentColorKey[]> = {
  white: ['navy', 'indigo', 'beige', 'camel', 'charcoal', 'grey', 'black', 'olive', 'brown', 'light_blue', 'burgundy', 'terracotta', 'cream'],
  cream: ['navy', 'indigo', 'camel', 'brown', 'olive', 'charcoal', 'beige', 'burgundy', 'terracotta', 'grey'],
  beige: ['navy', 'white', 'light_blue', 'brown', 'olive', 'camel', 'indigo', 'cream', 'burgundy', 'charcoal'],
  camel: ['navy', 'white', 'cream', 'charcoal', 'indigo', 'brown', 'black', 'beige', 'grey'],
  brown: ['cream', 'white', 'beige', 'navy', 'indigo', 'olive', 'camel', 'light_blue', 'grey'],
  navy: ['white', 'cream', 'beige', 'grey', 'light_blue', 'camel', 'brown', 'olive', 'burgundy', 'charcoal'],
  light_blue: ['navy', 'beige', 'charcoal', 'grey', 'brown', 'white', 'indigo', 'camel', 'olive'],
  indigo: ['white', 'cream', 'light_blue', 'olive', 'camel', 'brown', 'grey', 'beige', 'burgundy', 'navy'],
  charcoal: ['white', 'light_blue', 'grey', 'black', 'burgundy', 'camel', 'navy', 'cream', 'brown'],
  grey: ['white', 'navy', 'black', 'charcoal', 'light_blue', 'burgundy', 'indigo', 'brown', 'olive'],
  black: ['white', 'grey', 'charcoal', 'camel', 'cream', 'burgundy', 'olive', 'beige'],
  olive: ['white', 'cream', 'beige', 'indigo', 'brown', 'navy', 'charcoal', 'camel', 'black'],
  burgundy: ['navy', 'charcoal', 'grey', 'white', 'cream', 'beige', 'indigo', 'brown'],
  terracotta: ['cream', 'white', 'beige', 'indigo', 'navy', 'olive', 'brown'],
  multi: ['white', 'navy', 'beige', 'charcoal', 'indigo', 'cream', 'brown'],
};

const BUSY_PATTERNS = new Set<GarmentPattern>(['striped', 'checked', 'jacquard_knit', 'graphic']);

const WEIGHT_RANK: Record<FabricWeight, number> = {
  light: 1,
  medium: 2,
  heavy: 3,
};

export function buildComboSignature(garmentIds: readonly string[]): string {
  return Array.from(new Set(garmentIds.filter(Boolean))).sort().join(',');
}

function isTop(g: Garment): boolean {
  return g.category === 'top_shirt' || g.category === 'top_knit' || g.category === 'top_tshirt';
}

function isBottom(g: Garment): boolean {
  return g.category === 'bottom_trousers' || g.category === 'bottom_denim';
}

function isOuterwear(g: Garment): boolean {
  return g.category === 'outerwear_coat' || g.category === 'outerwear_jacket';
}

function daysBetween(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86_400_000));
}

function getTargetFormalityRange(
  scenario: ScenarioTag,
  profile: UserStyleProfile,
): [number, number] {
  if (scenario === 'work') {
    if (profile.weeklyLifeMix.workDressCode === 'formal') return [4, 5];
    if (profile.weeklyLifeMix.workDressCode === 'business_casual') return [3.2, 4.6];
    if (profile.weeklyLifeMix.workDressCode === 'casual') return [2, 3.5];
    return [2.8, 4.2];
  }
  if (scenario === 'weekend') {
    if (profile.weeklyLifeMix.weekendStyle === 'smart_casual') return [2, 3.5];
    if (profile.weeklyLifeMix.weekendStyle === 'sporty') return [1, 2.6];
    return [1.4, 3.0];
  }
  if (scenario === 'theater') return [3.0, 4.5];
  if (scenario === 'special') return [3.6, 5.0];
  return [2.2, 4.0];
}

function scoreColorHarmony(
  items: readonly Garment[],
  profile: UserStyleProfile,
): { score: number; note: string } {
  const colors = items.map((g) => g.primaryColor);
  let pairSum = 0;
  let pairCount = 0;
  let hasNavyBlackClash = false;

  for (let i = 0; i < colors.length; i += 1) {
    for (let j = i + 1; j < colors.length; j += 1) {
      const a = colors[i];
      const b = colors[j];
      pairCount += 1;
      if (a === b) {
        // Tonal neutrals work well; identical strong accents slightly less
        pairSum += NEUTRAL_COLORS.has(a) ? 0.88 : 0.55;
      } else if (
        (a === 'navy' && b === 'black') ||
        (a === 'black' && b === 'navy')
      ) {
        hasNavyBlackClash = true;
        pairSum += 0.35;
      } else if (
        HARMONIOUS_PAIRS[a]?.includes(b) ||
        HARMONIOUS_PAIRS[b]?.includes(a)
      ) {
        pairSum += 1.0;
      } else {
        pairSum += 0.45;
      }
    }
  }

  const uniqueAccents = new Set(colors.filter((c) => ACCENT_COLORS.has(c)));
  const neutralCount = colors.filter((c) => NEUTRAL_COLORS.has(c)).length;

  let raw = pairCount > 0 ? (pairSum / pairCount) * 24 : 18;
  if (uniqueAccents.size <= 1 && neutralCount >= 2) {
    raw += 5;
  } else if (uniqueAccents.size >= 3) {
    raw -= 6;
  }
  if (hasNavyBlackClash) {
    raw -= 5;
  }

  const likedMatches = items.filter((g) => profile.likedColors.includes(g.primaryColor)).length;
  if (likedMatches > 0) {
    raw += Math.min(3, likedMatches * 1.5);
  }

  const score = Math.max(0, Math.min(30, Math.round(raw)));
  const top = items.find(isTop);
  const bottom = items.find(isBottom);
  const colorSummary =
    top && bottom
      ? top.primaryColor === bottom.primaryColor
        ? `ton-sür-ton ${COLOR_PALETTE[top.primaryColor].label.toLocaleLowerCase('tr-TR')} palet kuruyor`
        : `${COLOR_PALETTE[top.primaryColor].label.toLocaleLowerCase('tr-TR')} ve ${COLOR_PALETTE[bottom.primaryColor].label.toLocaleLowerCase('tr-TR')} tonları dengeli bir palet kuruyor`
      : 'nötr ağırlıklı uyumlu bir renk dengesi kuruluyor';

  return { score, note: colorSummary };
}

function scorePatternBalance(items: readonly Garment[]): { score: number; note: string | null } {
  const busyItems = items.filter((g) => BUSY_PATTERNS.has(g.pattern));
  if (busyItems.length === 0) {
    return { score: 13, note: null };
  }
  if (busyItems.length === 1) {
    return {
      score: 15,
      note: `${busyItems[0].name.toLocaleLowerCase('tr-TR')} odak desenini düz tamamlayıcılarla dengeliyor`,
    };
  }
  return {
    score: Math.max(2, 15 - (busyItems.length - 1) * 7),
    note: null,
  };
}

function scoreSeasonAndLayering(
  items: readonly Garment[],
  season: SeasonTag,
): { score: number; note: string | null } {
  let matching = 0;
  let heavyInSummer = false;

  for (const g of items) {
    if (g.seasons.includes(season)) {
      matching += 1;
    }
    if (season === 'summer' && (g.fabricWeight === 'heavy' || g.category === 'outerwear_coat')) {
      heavyInSummer = true;
    }
  }

  let raw = (matching / Math.max(1, items.length)) * 15;
  if (heavyInSummer) raw -= 10;

  const top = items.find(isTop);
  const outer = items.find(isOuterwear);

  if (outer && top) {
    // Inner-to-outer increasing weight rule
    if (WEIGHT_RANK[outer.fabricWeight] >= WEIGHT_RANK[top.fabricWeight]) {
      raw += 5;
    } else {
      raw -= 3;
    }
  } else if (season === 'winter' && !outer) {
    raw -= 4;
  } else if (season === 'summer' && !outer) {
    raw += 5;
  } else {
    raw += 3;
  }

  const score = Math.max(0, Math.min(20, Math.round(raw)));
  const note =
    outer && score >= 16
      ? `${SEASON_LABELS[season].toLocaleLowerCase('tr-TR')} havasına uygun katmanlı bir gramaj geçişi sunuyor`
      : null;

  return { score, note };
}

function scoreScenarioAndFormality(
  items: readonly Garment[],
  scenario: ScenarioTag,
  profile: UserStyleProfile,
): { score: number; note: string } {
  const [minF, maxF] = getTargetFormalityRange(scenario, profile);
  const avgFormality = items.reduce((acc, g) => acc + g.formality, 0) / items.length;
  const formalities = items.map((g) => g.formality);
  const spread = Math.max(...formalities) - Math.min(...formalities);

  let raw = 14;
  if (avgFormality >= minF && avgFormality <= maxF) {
    raw += 6;
  } else {
    const dist = avgFormality < minF ? minF - avgFormality : avgFormality - maxF;
    raw -= dist * 6;
  }

  // Scenario tag match ratio
  const tagMatches = items.filter((g) => g.scenarios.includes(scenario)).length;
  raw += (tagMatches / items.length) * 4 - 2;

  // Penalize jarring formality clash (e.g. formal dress trousers + sporty level-1 piece)
  if (spread >= 3) {
    raw -= 6;
  }

  // In non-casual work settings, tee + denim + casual sneaker together is smart-casual Friday rather than 20/20 office attire
  if (scenario === 'work' && profile.weeklyLifeMix.workDressCode !== 'casual') {
    const hasTee = items.some((g) => g.category === 'top_tshirt');
    const hasDenim = items.some((g) => g.category === 'bottom_denim');
    const hasCasualShoe = items.some((g) => g.category === 'footwear' && g.formality <= 2);
    if (hasTee && hasDenim && hasCasualShoe) {
      raw -= 3;
    }
  }

  const score = Math.max(0, Math.min(20, Math.round(raw)));
  return {
    score,
    note: `${formatScenarioLabel(scenario)} senaryosunun resmiyet düzeyine tam oturuyor`,
  };
}

function scoreBodyAndProfile(
  items: readonly Garment[],
  profile: UserStyleProfile,
): { score: number; note: string | null } {
  let raw = 5;
  let note: string | null = null;

  const preferredSet = new Set<FitType>(profile.preferredFits);
  const fitMatches = items.filter((g) => preferredSet.has(g.fit)).length;
  if (preferredSet.size > 0) {
    raw += (fitMatches / items.length) * 3;
  }

  const top = items.find(isTop);
  const bottom = items.find(isBottom);
  const outer = items.find(isOuterwear);

  // Silhouette proportion balance
  if (top && bottom) {
    if (top.fit === 'relaxed' && bottom.fit === 'slim') {
      raw -= 1.5;
    } else if (top.fit === bottom.fit || bottom.fit === 'regular') {
      raw += 1;
    }
  }

  // Optional height/weight proportion guidance
  if (profile.heightCm && profile.heightCm < 175 && top && bottom) {
    // Low-contrast vertical continuity elongates shorter silhouettes
    const darks = new Set<GarmentColorKey>(['navy', 'indigo', 'charcoal', 'black', 'brown', 'olive']);
    const lights = new Set<GarmentColorKey>(['white', 'cream', 'beige', 'light_blue', 'grey']);
    if (
      (darks.has(top.primaryColor) && darks.has(bottom.primaryColor)) ||
      (lights.has(top.primaryColor) && lights.has(bottom.primaryColor))
    ) {
      raw += 2;
      note = 'dikey ton sürekliliğiyle boy oranını kesmeden dengeliyor';
    }
  }

  if (profile.heightCm && profile.weightKg && profile.heightCm > 120) {
    const bmi = profile.weightKg / ((profile.heightCm / 100) ** 2);
    if (bmi >= 26 && items.every((g) => g.fit !== 'slim')) {
      raw += 1.5;
      note = note ?? 'rahat ve düzenli kalıplarla vücut oranını dengeliyor';
    } else if (bmi < 21 && outer) {
      raw += 1.5;
      note = note ?? 'katmanlı üst yapısıyla omuz ve gövde hattına hacim katıyor';
    }
  }

  // Style archetype nudge
  if (profile.styleArchetypes.includes('minimalist')) {
    const allClean = items.every((g) => g.pattern === 'solid' || g.pattern === 'textured');
    if (allClean) raw += 1;
  }
  if (profile.styleArchetypes.includes('classic_tailored') && outer?.category === 'outerwear_jacket') {
    raw += 1;
  }

  return { score: Math.max(0, Math.min(10, Math.round(raw))), note };
}

function buildRotationIndex(
  garments: readonly Garment[],
  wearLogs: readonly WearLog[],
  todayStr: string,
): { forgottenIds: Set<string>; trialIds: Set<string>; daysSinceById: Map<string, number | null> } {
  const lastDate = new Map<string, string>();
  for (const log of wearLogs) {
    for (const id of log.garmentIds) {
      const prev = lastDate.get(id);
      if (!prev || log.date > prev) lastDate.set(id, log.date);
    }
  }

  const forgottenIds = new Set<string>();
  const trialIds = new Set<string>();
  const daysSinceById = new Map<string, number | null>();

  for (const g of garments) {
    if (g.lifecycleStatus === 'try_30_days') {
      trialIds.add(g.id);
    }
    const last = lastDate.get(g.id);
    if (!last) {
      daysSinceById.set(g.id, null);
      if (wearLogs.length > 0) {
        forgottenIds.add(g.id);
      }
    } else {
      const diff = daysBetween(last, todayStr);
      daysSinceById.set(g.id, diff);
      if (diff >= 30) {
        forgottenIds.add(g.id);
      }
    }
  }

  return { forgottenIds, trialIds, daysSinceById };
}

function scoreFeedbackDelta(
  signature: string,
  items: readonly Garment[],
  scenario: ScenarioTag,
  feedback: readonly RecommendationFeedback[],
): number {
  let delta = 0;

  for (const fb of feedback) {
    if (fb.garmentIdsSignature === signature && fb.scenario === scenario) {
      delta += fb.vote === 'like' ? 12 : -20;
    } else if (fb.garmentIdsSignature === signature) {
      delta += fb.vote === 'like' ? 6 : -12;
    } else if (fb.scenario === scenario) {
      // Soft transfer weight from partial overlap
      const fbIds = new Set(fb.garmentIdsSignature.split(','));
      const overlap = items.filter((g) => fbIds.has(g.id)).length;
      if (overlap >= 2) {
        delta += fb.vote === 'like' ? 3 : -4;
      }
    }
  }

  return Math.max(-20, Math.min(15, Math.round(delta)));
}

function scoreCleanlinessDelta(
  items: readonly Garment[],
  cleanlinessMap: Readonly<Record<string, GarmentCleanlinessEstimate>> | undefined,
  pinnedGarmentId?: string,
): { delta: number; laundryWarningNames: string[] } {
  if (!cleanlinessMap) {
    return { delta: 0, laundryWarningNames: [] };
  }
  let delta = 0;
  const warningNames: string[] = [];

  for (const g of items) {
    const est = cleanlinessMap[g.id];
    if (!est) continue;
    if (est.level === 'needs_wash') {
      warningNames.push(g.name);
      // Pinned piece still warned, otherwise strongly nudged down so clean pieces lead
      delta -= g.id === pinnedGarmentId ? 4 : 12;
    } else if (est.level === 'wash_soon') {
      delta -= 3;
    } else if (est.level === 'fresh') {
      delta += 1;
    }
  }

  return {
    delta: Math.max(-18, Math.min(4, Math.round(delta))),
    laundryWarningNames: warningNames,
  };
}

function buildExplanation(
  items: readonly Garment[],
  scenario: ScenarioTag,
  colorNote: string,
  patternNote: string | null,
  layerNote: string | null,
  weatherNote: string | null,
  bodyNote: string | null,
  forgottenNames: readonly string[],
): string {
  const parts: string[] = [];

  if (patternNote) {
    parts.push(patternNote);
  } else {
    parts.push(colorNote);
  }

  if (weatherNote) {
    parts.push(weatherNote);
  } else if (forgottenNames.length > 0) {
    parts.push(`az kullanılan ${forgottenNames[0].toLocaleLowerCase('tr-TR')} parçasını öne çıkarıyor`);
  } else if (layerNote) {
    parts.push(layerNote);
  } else if (bodyNote) {
    parts.push(bodyNote);
  } else {
    parts.push(`${formatScenarioLabel(scenario)} senaryosuna uyumlu bir resmiyet dengesi kuruyor`);
  }

  const lead = items.map((g) => g.name).slice(0, 2).join(' ve ');
  const rawSentence = `${lead} merkezli bu kombin, ${parts.slice(0, 2).join(' ve ')}.`;
  return rawSentence.charAt(0).toLocaleUpperCase('tr-TR') + rawSentence.slice(1);
}

/**
 * Yerel, ücretsiz, deterministik ve açıklanabilir Erkek Giyim Stil Motoru.
 */
export function recommendOutfits(request: StyleRecommendationRequest): StyleRecommendationResult {
  const limit = Math.max(1, Math.min(8, request.limit ?? 4));
  const todayStr = getLocalDateString(request.now ?? new Date());
  const avoidedColors = new Set(request.profile.avoidedColors);
  const avoidedFits = new Set(request.profile.avoidedFits);
  const isHotWeatherActive =
    Boolean(request.weather) && (request.weather?.apparentTemperatureC ?? 0) >= 24;

  // 1. Hard constraints
  const eligible = request.garments.filter((g) => {
    if (g.lifecycleStatus === 'archived') return false;
    if (g.condition === 'laundry' || g.condition === 'doesnt_fit') return false;
    if (g.id === request.pinnedGarmentId) return true;
    if (avoidedColors.has(g.primaryColor)) return false;
    if (avoidedFits.has(g.fit)) return false;
    return true;
  });

  const tops = eligible.filter(isTop);
  const bottoms = eligible.filter(isBottom);
  const footwear = eligible.filter((g) => g.category === 'footwear');
  const outerwear = eligible.filter((g) => {
    if (!isOuterwear(g)) return false;
    if (g.id === request.pinnedGarmentId) return true;
    if (
      (request.season === 'summer' || isHotWeatherActive) &&
      (g.fabricWeight === 'heavy' || g.category === 'outerwear_coat')
    ) {
      return false;
    }
    return true;
  });
  const accessories = eligible.filter((g) => g.category === 'accessory');

  if (tops.length === 0 || bottoms.length === 0 || footwear.length === 0) {
    const missing: string[] = [];
    if (tops.length === 0) missing.push('üst giyim');
    if (bottoms.length === 0) missing.push('pantolon/jean');
    if (footwear.length === 0) missing.push('ayakkabı');
    return {
      recommendations: [],
      insufficientReason: `Kombin önerisi oluşturmak için aktif dolapta en az birer ${missing.join(', ')} bulunmalıdır (kaçınılan renk/kalıp veya sepette/arşiv filtrelerini kontrol edin).`,
      consideredGarmentCount: eligible.length,
    };
  }

  const { forgottenIds, trialIds } = buildRotationIndex(eligible, request.wearLogs, todayStr);

  // Choose outerwear options: none + matching outerwear (always honor pinned outerwear)
  const outerChoices: Array<Garment | null> =
    request.season === 'summer' || isHotWeatherActive
      ? [
          null,
          ...outerwear.filter(
            (o) => o.fabricWeight === 'light' || o.id === request.pinnedGarmentId,
          ),
        ]
      : [null, ...outerwear];

  // Pick a compatible accessory (always honor pinned accessory)
  const pinnedAccessory = request.pinnedGarmentId
    ? accessories.find((a) => a.id === request.pinnedGarmentId) ?? null
    : null;
  const bestAccessoryFor = (shoes: Garment): Garment | null => {
    if (pinnedAccessory) return pinnedAccessory;
    if (accessories.length === 0) return null;
    const sameColor = accessories.find((a) => a.primaryColor === shoes.primaryColor);
    if (sameColor) return sameColor;
    return request.scenario === 'work' || request.scenario === 'theater' || request.scenario === 'special'
      ? accessories[0]
      : null;
  };

  interface RawCandidate {
    signature: string;
    orderedItems: Garment[];
    score: number;
    breakdown: StyleScoreBreakdown;
    colorNote: string;
    patternNote: string | null;
    layerNote: string | null;
    weatherNote: string | null;
    weatherWarning?: string;
    laundryWarningNames: string[];
    bodyNote: string | null;
    forgottenNames: string[];
  }

  const scoredCandidates: RawCandidate[] = [];

  for (const top of tops) {
    for (const bottom of bottoms) {
      for (const shoe of footwear) {
        for (const outer of outerChoices) {
          const items: Garment[] = [top, bottom, shoe];
          if (outer) items.push(outer);
          const acc = bestAccessoryFor(shoe);
          if (acc && !items.some((i) => i.id === acc.id)) {
            if (request.scenario !== 'weekend' || acc.id === request.pinnedGarmentId) {
              items.push(acc);
            }
          }

          if (request.pinnedGarmentId && !items.some((g) => g.id === request.pinnedGarmentId)) {
            continue;
          }

          const signature = buildComboSignature(items.map((g) => g.id));

          const colorRes = scoreColorHarmony(items, request.profile);
          const patternRes = scorePatternBalance(items);
          const seasonRes = scoreSeasonAndLayering(items, request.season);
          const scenarioRes = scoreScenarioAndFormality(items, request.scenario, request.profile);
          const bodyRes = scoreBodyAndProfile(items, request.profile);

          const highlightedForgotten = items.filter(
            (g) => forgottenIds.has(g.id) || trialIds.has(g.id),
          );
          const rotationBonus = Math.min(
            15,
            highlightedForgotten.reduce((accSum, g) => accSum + (trialIds.has(g.id) ? 8 : 5), 0),
          );

          const feedbackDelta = scoreFeedbackDelta(
            signature,
            items,
            request.scenario,
            request.feedback,
          );

          const weatherEval = request.weather
            ? scoreOutfitForWeather(items, request.weather)
            : { delta: 0, note: null, warning: null };

          const cleanEval = scoreCleanlinessDelta(
            items,
            request.cleanlinessByGarmentId,
            request.pinnedGarmentId,
          );

          const breakdown: StyleScoreBreakdown = {
            colorHarmony: colorRes.score,
            patternBalance: patternRes.score,
            seasonLayering: seasonRes.score,
            scenarioFormality: scenarioRes.score,
            bodyAndFit: bodyRes.score,
            rotationBonus,
            feedbackDelta,
            weatherDelta: weatherEval.delta,
            cleanlinessDelta: cleanEval.delta,
          };

          const rawTotal =
            breakdown.colorHarmony +
            breakdown.patternBalance +
            breakdown.seasonLayering +
            breakdown.scenarioFormality +
            breakdown.bodyAndFit +
            breakdown.rotationBonus +
            breakdown.feedbackDelta +
            breakdown.weatherDelta +
            breakdown.cleanlinessDelta;

          const score = Math.max(0, Math.min(100, Math.round(rawTotal)));
          const forgottenNames = highlightedForgotten.map((g) => g.name);

          // Order garments cleanly for display: coat -> jacket -> top -> bottom -> footwear -> accessory
          const orderWeight = (g: Garment): number => {
            if (g.category === 'outerwear_coat') return 1;
            if (g.category === 'outerwear_jacket') return 2;
            if (isTop(g)) return 3;
            if (isBottom(g)) return 4;
            if (g.category === 'footwear') return 5;
            return 6;
          };
          const orderedItems = [...items].sort((a, b) => orderWeight(a) - orderWeight(b));

          scoredCandidates.push({
            signature,
            orderedItems,
            score,
            breakdown,
            colorNote: colorRes.note,
            patternNote: patternRes.note,
            layerNote: seasonRes.note,
            weatherNote: weatherEval.note,
            weatherWarning: weatherEval.warning ?? undefined,
            laundryWarningNames: cleanEval.laundryWarningNames,
            bodyNote: bodyRes.note,
            forgottenNames,
          });
        }
      }
    }
  }

  scoredCandidates.sort((a, b) => b.score - a.score || a.signature.localeCompare(b.signature));

  // Diversity selection: avoid repeating identical top+bottom pairs before we exhaust distinct combos
  const pickedRaw: RawCandidate[] = [];
  const usedSignatures = new Set<string>();
  const usedCorePairs = new Set<string>();

  for (const cand of scoredCandidates) {
    if (pickedRaw.length >= limit) break;
    if (usedSignatures.has(cand.signature)) continue;
    const topId = cand.orderedItems.find(isTop)?.id ?? '';
    const bottomId = cand.orderedItems.find(isBottom)?.id ?? '';
    const coreKey = `${topId}::${bottomId}`;
    if (usedCorePairs.has(coreKey)) continue;
    usedSignatures.add(cand.signature);
    usedCorePairs.add(coreKey);
    pickedRaw.push(cand);
  }

  // Fallback fill if strict core-pair uniqueness produced fewer than limit
  if (pickedRaw.length < limit) {
    for (const cand of scoredCandidates) {
      if (pickedRaw.length >= limit) break;
      if (usedSignatures.has(cand.signature)) continue;
      usedSignatures.add(cand.signature);
      pickedRaw.push(cand);
    }
  }

  const picked: StyleRecommendation[] = pickedRaw.map((cand) => ({
    id: `rec_${request.scenario}_${request.season}_${cand.signature}`,
    signature: cand.signature,
    scenario: request.scenario,
    season: request.season,
    garments: cand.orderedItems,
    garmentIds: cand.orderedItems.map((g) => g.id),
    score: cand.score,
    breakdown: cand.breakdown,
    explanation: buildExplanation(
      cand.orderedItems,
      request.scenario,
      cand.colorNote,
      cand.patternNote,
      cand.layerNote,
      cand.weatherNote,
      cand.bodyNote,
      cand.forgottenNames,
    ),
    highlightedForgottenNames: cand.forgottenNames,
    ...(cand.weatherWarning ? { weatherWarning: cand.weatherWarning } : {}),
    ...(cand.laundryWarningNames.length > 0
      ? { laundryWarningNames: cand.laundryWarningNames }
      : {}),
    engineLabel: LOCAL_STYLE_ENGINE_LABEL,
  }));

  return {
    recommendations: picked,
    consideredGarmentCount: eligible.length,
  };
}

export const localRuleBasedAdvisor: AdvisorPort = {
  id: 'local-menswear-rules-v1',
  label: LOCAL_STYLE_ENGINE_LABEL,
  isLocal: true,
  async recommend(request: StyleRecommendationRequest): Promise<StyleRecommendationResult> {
    return recommendOutfits(request);
  },
};
