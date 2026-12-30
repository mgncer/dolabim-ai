import type { ScenarioTag } from './garment.ts';

export interface WearLog {
  id: string;
  /** Yerel tarih "YYYY-MM-DD" */
  date: string;
  scenario: ScenarioTag;
  outfitId?: string;
  garmentIds: string[];
  /** Aynı gün + senaryo + aynı parça kümesi için çift kayıt önleyici imza */
  signatureKey: string;
  notes?: string;
  createdAt: string;
}

export function buildWearLogSignature(
  date: string,
  scenario: ScenarioTag,
  garmentIds: readonly string[],
): string {
  const uniqueSorted = Array.from(new Set(garmentIds)).sort().join(',');
  return `${date}::${scenario}::${uniqueSorted}`;
}
