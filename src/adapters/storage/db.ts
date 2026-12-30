import Dexie, { type Table } from 'dexie';
import type { NeedItem } from '../../core/domain/analytics.ts';
import type { Garment } from '../../core/domain/garment.ts';
import type { Outfit } from '../../core/domain/outfit.ts';
import type { RecommendationFeedback, UserStyleProfile } from '../../core/domain/profile.ts';
import type { WearLog } from '../../core/domain/wearLog.ts';
import type { BlobRecord } from '../../core/ports/repositories.ts';

export interface MetaRecord {
  key: string;
  value: string;
}

export class DolabimAIDB extends Dexie {
  garments!: Table<Garment, string>;
  outfits!: Table<Outfit, string>;
  wearLogs!: Table<WearLog, string>;
  profile!: Table<UserStyleProfile, 'default'>;
  feedback!: Table<RecommendationFeedback, string>;
  needs!: Table<NeedItem, string>;
  blobs!: Table<BlobRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name = 'DolabimAIDB') {
    super(name);
    this.version(1).stores({
      garments:
        'id, category, primaryColor, lifecycleStatus, condition, isFavorite, createdAt, updatedAt, *seasons, *scenarios',
      outfits: 'id, isFavorite, updatedAt, *scenarios, *seasons',
      wearLogs: 'id, &signatureKey, date, scenario, outfitId, *garmentIds',
      profile: 'id',
      feedback: 'id, garmentIdsSignature, scenario, vote',
      blobs: 'id, mimeType, sizeBytes, createdAt',
      meta: 'key',
    });
    this.version(2).stores({
      garments:
        'id, category, primaryColor, lifecycleStatus, condition, isFavorite, createdAt, updatedAt, *seasons, *scenarios',
      outfits: 'id, isFavorite, updatedAt, *scenarios, *seasons',
      wearLogs: 'id, &signatureKey, date, scenario, outfitId, *garmentIds',
      profile: 'id',
      feedback: 'id, garmentIdsSignature, scenario, vote',
      needs: 'id, category, createdAt',
      blobs: 'id, mimeType, sizeBytes, createdAt',
      meta: 'key',
    });
  }
}

export function createDolabimDb(name = 'DolabimAIDB'): DolabimAIDB {
  return new DolabimAIDB(name);
}
