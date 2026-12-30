import type { ArchiveReason, Garment, SeasonTag } from '../domain/garment.ts';
import type { WearLog } from '../domain/wearLog.ts';

export interface CullingThresholds {
  minWeeksInSeason: number;
  maxWearsToFlag: number;
}

export const DEFAULT_CULLING_THRESHOLDS: CullingThresholds = {
  minWeeksInSeason: 8,
  maxWearsToFlag: 1,
};

export type CullingDecision = 'keep' | 'try_30_days' | 'donate' | 'sell';

export interface FirstDayScanAnswers {
  wornInLast12Months: boolean;
  fitsWell: boolean;
  wouldBuyAgain: boolean;
}

export interface CullingCandidate {
  garment: Garment;
  wearCount: number;
  weeksTrackedInSeason: number;
  reason: string;
  isSpecialOccasion: boolean;
}

export interface CullingEvaluation {
  currentSeason: SeasonTag;
  hasSufficientData: boolean;
  insufficientDataMessage: string | null;
  candidates: CullingCandidate[];
  specialOccasionReview: CullingCandidate[];
  offSeasonProtectedCount: number;
}

function getSeasonForMonth(month: number): SeasonTag {
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  return 'autumn';
}

/** Kuzey Yarımküre (Türkiye) mevsim eşlemesi: 0=Ocak .. 11=Aralık */
export function getSeasonForDate(date: Date): SeasonTag {
  return getSeasonForMonth(date.getMonth());
}

/**
 * Parçanın dolaba eklendiği tarihten `now` tarihine kadar
 * yalnızca kendi aktif mevsim(ler)ine denk gelen hafta sayısını hesaplar.
 */
export function countWeeksInOwnSeason(
  createdAtIso: string,
  garmentSeasons: readonly SeasonTag[],
  now: Date,
): number {
  const startMs = Date.parse(createdAtIso);
  const endMs = now.getTime();
  if (!Number.isFinite(startMs) || endMs <= startMs || garmentSeasons.length === 0) {
    return 0;
  }

  const seasonSet = new Set(garmentSeasons);
  const start = new Date(startMs);
  const end = new Date(endMs);

  let matchingDays = 0;
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const endDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());

  // Hard cap at 4 years to stay fast for very old records
  const maxDays = 1460;
  let stepped = 0;
  while (cursor.getTime() <= endDay && stepped < maxDays) {
    const s = getSeasonForMonth(cursor.getUTCMonth());
    if (seasonSet.has(s)) {
      matchingDays += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    stepped += 1;
  }

  return Math.floor(matchingDays / 7);
}

const SPECIAL_OCCASION_MIN_WEEKS = 48;

/**
 * Mevsim-duyarlı eleme aday motoru:
 * - Kışlık mont yazın ASLA aday olmaz (mevsim dışı parçalar korunur).
 * - Özel gün (`special`) parçaları standart haftalık kuraldan muaftır; yıllık eşikle ayrı listede gösterilir.
 * - Zaten `try_30_days` veya `archived` durumundaki parçalar aday listesine tekrar düşmez.
 * - Kendi mevsiminde en az `minWeeksInSeason` (vars. 8 hafta) geçmiş ve en fazla `maxWearsToFlag` (vars. 1) kez giyilmişse aday olur.
 * - Yeterli mevsimsel veri birikmemişse uydurma aday gösterilmez.
 */
export function evaluateCullingCandidates(
  garments: readonly Garment[],
  wearLogs: readonly WearLog[],
  thresholds: CullingThresholds = DEFAULT_CULLING_THRESHOLDS,
  now = new Date(),
): CullingEvaluation {
  const currentSeason = getSeasonForDate(now);
  const minWeeks = Math.max(1, thresholds.minWeeksInSeason);
  const maxWears = Math.max(0, thresholds.maxWearsToFlag);

  const wearCounts = new Map<string, number>();
  for (const log of wearLogs) {
    for (const gId of new Set(log.garmentIds)) {
      wearCounts.set(gId, (wearCounts.get(gId) ?? 0) + 1);
    }
  }

  const active = garments.filter(
    (g) => g.lifecycleStatus !== 'archived' && g.lifecycleStatus !== 'try_30_days',
  );
  const candidates: CullingCandidate[] = [];
  const specialOccasionReview: CullingCandidate[] = [];
  let offSeasonProtectedCount = 0;
  let eligibleMeasuredCount = 0;

  for (const garment of active) {
    const inCurrentSeason = garment.seasons.includes(currentSeason);
    const isSpecial = garment.scenarios.length > 0 && garment.scenarios.every((sc) => sc === 'special');
    const wearCount = wearCounts.get(garment.id) ?? 0;

    if (!inCurrentSeason) {
      offSeasonProtectedCount += 1;
      continue;
    }

    const weeksInSeason = countWeeksInOwnSeason(garment.createdAt, garment.seasons, now);
    if (isSpecial) {
      if (weeksInSeason >= SPECIAL_OCCASION_MIN_WEEKS && wearCount === 0) {
        specialOccasionReview.push({
          garment,
          wearCount,
          weeksTrackedInSeason: weeksInSeason,
          reason: `Özel gün parçası — yıllık kullanım için ayrı değerlendirilir (${weeksInSeason} hafta takip, ${wearCount} giyim).`,
          isSpecialOccasion: true,
        });
      }
      continue;
    }

    if (weeksInSeason >= minWeeks) {
      eligibleMeasuredCount += 1;
      if (wearCount <= maxWears) {
        candidates.push({
          garment,
          wearCount,
          weeksTrackedInSeason: weeksInSeason,
          reason: `Kendi mevsiminde ${weeksInSeason} hafta geçti ve yalnızca ${wearCount} kez giyildi.`,
          isSpecialOccasion: false,
        });
      }
    }
  }

  const hasSufficientData = eligibleMeasuredCount > 0;
  const insufficientDataMessage = !hasSufficientData
    ? `Henüz yeterli mevsimsel kullanım verisi birikmedi. Parçaların kendi mevsiminde en az ${minWeeks} hafta takip edilmesi gerekir; bu sürede yapay aday gösterilmez.`
    : null;

  return {
    currentSeason,
    hasSufficientData,
    insufficientDataMessage,
    candidates: hasSufficientData ? candidates : [],
    specialOccasionReview,
    offSeasonProtectedCount,
  };
}

export function evaluateFirstDayQuickScan(
  answers: FirstDayScanAnswers,
): { suggestion: 'keep' | 'try_30_days' | 'cull_candidate'; reason: string } {
  if (!answers.fitsWell) {
    return {
      suggestion: 'cull_candidate',
      reason: 'Üstünüze tam oturmuyor; bağışlama veya satış için ayırmak en doğru adım.',
    };
  }
  if (!answers.wornInLast12Months && !answers.wouldBuyAgain) {
    return {
      suggestion: 'cull_candidate',
      reason: 'Son 12 ayda giyilmedi ve bugün tekrar almayacağınız bir parça.',
    };
  }
  if (!answers.wornInLast12Months || !answers.wouldBuyAgain) {
    return {
      suggestion: 'try_30_days',
      reason: 'Kararsız kaldığınız bu parçayı 30 gün deneyip giyim kararınızı netleştirin.',
    };
  }
  return {
    suggestion: 'keep',
    reason: 'Aktif kullandığınız ve sevdiğiniz bir temel parça; dolapta kalmalı.',
  };
}

export function applyCullingDecision(
  garment: Garment,
  decision: CullingDecision,
  nowIso = new Date().toISOString(),
): Garment {
  if (decision === 'keep') {
    return {
      ...garment,
      lifecycleStatus: 'active',
      archiveReason: undefined,
      updatedAt: nowIso,
    };
  }
  if (decision === 'try_30_days') {
    return {
      ...garment,
      lifecycleStatus: 'try_30_days',
      cullTrialStartedAt: nowIso,
      archiveReason: undefined,
      updatedAt: nowIso,
    };
  }
  const archiveReason: ArchiveReason = decision === 'donate' ? 'donate' : 'sell';
  return {
    ...garment,
    lifecycleStatus: 'archived',
    archiveReason,
    updatedAt: nowIso,
  };
}
