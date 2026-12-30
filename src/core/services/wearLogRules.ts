import type { Garment, ScenarioTag } from '../domain/garment.ts';
import type { Outfit } from '../domain/outfit.ts';
import { buildWearLogSignature, type WearLog } from '../domain/wearLog.ts';

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  signatureKey: string;
  conflictingLog?: WearLog;
  message?: string;
}

/**
 * Aynı tarih + aynı kullanım senaryosu + aynı parça kümesi için çift kaydı akıllıca önler.
 * Aynı gün farklı senaryolara (ör. gündüz İş, akşam Tiyatro) izin verir.
 */
export function checkWearLogDuplicate(
  existingLogs: readonly WearLog[],
  date: string,
  scenario: ScenarioTag,
  garmentIds: readonly string[],
  ignoreLogId?: string,
): DuplicateCheckResult {
  const signatureKey = buildWearLogSignature(date, scenario, garmentIds);
  const conflictingLog = existingLogs.find(
    (log) => log.id !== ignoreLogId && log.signatureKey === signatureKey,
  );
  if (conflictingLog) {
    return {
      isDuplicate: true,
      signatureKey,
      conflictingLog,
      message: 'Bu kombini (veya parça kümesini) bu tarihte ve senaryoda zaten kaydettiniz. Mevcut kaydı düzenleyebilirsiniz.',
    };
  }
  return { isDuplicate: false, signatureKey };
}

export interface CreateWearLogInput {
  id?: string;
  date: string;
  scenario: ScenarioTag;
  outfitId?: string;
  garmentIds: readonly string[];
  notes?: string;
  nowIso?: string;
}

function makeWearLogId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `wl_${globalThis.crypto.randomUUID()}`;
  }
  return `wl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createWearLogEntry(input: CreateWearLogInput): WearLog {
  const uniqueIds = Array.from(new Set(input.garmentIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new Error('En az 1 kıyafet parçası seçilmelidir.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw new Error('Geçerli bir tarih seçin (YYYY-AA-GG).');
  }
  return {
    id: input.id ?? makeWearLogId(),
    date: input.date,
    scenario: input.scenario,
    outfitId: input.outfitId,
    garmentIds: uniqueIds,
    signatureKey: buildWearLogSignature(input.date, input.scenario, uniqueIds),
    notes: input.notes?.trim() || undefined,
    createdAt: input.nowIso ?? new Date().toISOString(),
  };
}

export interface GarmentWearStat {
  garment: Garment;
  wearCount: number;
  lastWornDate: string | null;
  daysSinceLastWear: number | null;
  costPerWear: number | null;
}

export interface WearAnalyticsSummary {
  totalLogs: number;
  uniqueWearDays: number;
  uniqueCombinations: number;
  activeGarmentCount: number;
  wornActiveCount: number;
  activeCoveragePct: number;
  diversityScore: number; // 0..100
  scenarioBreakdown: Array<{ scenario: ScenarioTag; count: number }>;
  garmentStats: GarmentWearStat[];
  mostWorn: GarmentWearStat[];
  leastWorn: GarmentWearStat[];
  forgotten: GarmentWearStat[];
  costPerWearLeaderboard: GarmentWearStat[];
  savedOutfitsCount: number;
  usedSavedOutfitsCount: number;
}

function daysBetweenDateStrings(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86_400_000));
}

export function computeWearAnalytics(
  garments: readonly Garment[],
  wearLogs: readonly WearLog[],
  outfits: readonly Outfit[],
  options: { now?: Date; forgottenDays?: number } = {},
): WearAnalyticsSummary {
  const todayStr = getLocalDateString(options.now ?? new Date());
  const forgottenDays = options.forgottenDays ?? 30;

  const wearCountById = new Map<string, number>();
  const lastDateById = new Map<string, string>();
  const scenarioCount = new Map<ScenarioTag, number>();
  const uniqueDays = new Set<string>();
  const uniqueCombos = new Set<string>();
  const usedOutfitIds = new Set<string>();

  for (const log of wearLogs) {
    uniqueDays.add(log.date);
    scenarioCount.set(log.scenario, (scenarioCount.get(log.scenario) ?? 0) + 1);
    const comboKey = Array.from(new Set(log.garmentIds)).sort().join(',');
    uniqueCombos.add(comboKey);
    if (log.outfitId) usedOutfitIds.add(log.outfitId);

    for (const gId of new Set(log.garmentIds)) {
      wearCountById.set(gId, (wearCountById.get(gId) ?? 0) + 1);
      const prevLast = lastDateById.get(gId);
      if (!prevLast || log.date > prevLast) {
        lastDateById.set(gId, log.date);
      }
    }
  }

  const activeGarments = garments.filter((g) => g.lifecycleStatus !== 'archived');

  const garmentStats: GarmentWearStat[] = activeGarments.map((garment) => {
    const wearCount = wearCountById.get(garment.id) ?? 0;
    const lastWornDate = lastDateById.get(garment.id) ?? null;
    const daysSinceLastWear = lastWornDate ? daysBetweenDateStrings(lastWornDate, todayStr) : null;
    const costPerWear =
      typeof garment.purchasePrice === 'number' && garment.purchasePrice >= 0 && wearCount > 0
        ? garment.purchasePrice / wearCount
        : null;

    return {
      garment,
      wearCount,
      lastWornDate,
      daysSinceLastWear,
      costPerWear,
    };
  });

  const mostWorn = [...garmentStats]
    .filter((s) => s.wearCount > 0)
    .sort((a, b) => b.wearCount - a.wearCount || a.garment.name.localeCompare(b.garment.name, 'tr-TR'))
    .slice(0, 6);

  const leastWorn = [...garmentStats]
    .sort((a, b) => a.wearCount - b.wearCount || a.garment.name.localeCompare(b.garment.name, 'tr-TR'))
    .slice(0, 6);

  const forgotten = [...garmentStats]
    .filter((s) => {
      if (s.wearCount === 0) return true;
      return s.daysSinceLastWear !== null && s.daysSinceLastWear >= forgottenDays;
    })
    .sort((a, b) => {
      const da = a.daysSinceLastWear ?? 9999;
      const db = b.daysSinceLastWear ?? 9999;
      return db - da;
    });

  const costPerWearLeaderboard = [...garmentStats]
    .filter((s) => s.costPerWear !== null)
    .sort((a, b) => (a.costPerWear ?? Infinity) - (b.costPerWear ?? Infinity));

  const wornActiveCount = garmentStats.filter((s) => s.wearCount > 0).length;
  const activeCoveragePct =
    activeGarments.length > 0 ? Math.round((wornActiveCount / activeGarments.length) * 100) : 0;

  const comboVarietyRatio =
    wearLogs.length > 0 ? Math.min(1, uniqueCombos.size / wearLogs.length) : 0;
  const diversityScore =
    wearLogs.length === 0
      ? 0
      : Math.round(activeCoveragePct * 0.5 + comboVarietyRatio * 100 * 0.5);

  const scenarioBreakdown = Array.from(scenarioCount.entries())
    .map(([scenario, count]) => ({ scenario, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalLogs: wearLogs.length,
    uniqueWearDays: uniqueDays.size,
    uniqueCombinations: uniqueCombos.size,
    activeGarmentCount: activeGarments.length,
    wornActiveCount,
    activeCoveragePct,
    diversityScore,
    scenarioBreakdown,
    garmentStats,
    mostWorn,
    leastWorn,
    forgotten,
    costPerWearLeaderboard,
    savedOutfitsCount: outfits.length,
    usedSavedOutfitsCount: usedOutfitIds.size,
  };
}
