import type { GarmentCategory, GarmentColorKey, ScenarioTag } from './garment.ts';

export interface NeedItem {
  id: string;
  title: string;
  category: GarmentCategory;
  suggestedColor: GarmentColorKey;
  reason: string;
  unlockedOutfitsEstimate: number;
  targetScenarios: ScenarioTag[];
  createdAt: string;
}

export interface StorageSummary {
  garmentCount: number;
  activeCount: number;
  archivedCount: number;
  outfitCount: number;
  wearLogCount: number;
  blobCount: number;
  totalBlobBytes: number;
}
