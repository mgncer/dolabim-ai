import type { NeedItem, StorageSummary } from '../../core/domain/analytics.ts';
import type { Garment } from '../../core/domain/garment.ts';
import type { Outfit } from '../../core/domain/outfit.ts';
import type { RecommendationFeedback, UserStyleProfile } from '../../core/domain/profile.ts';
import type { WearLog } from '../../core/domain/wearLog.ts';
import type { BlobRecord, WardrobeUnitOfWork } from '../../core/ports/repositories.ts';
import type { DolabimAIDB } from './db.ts';

export function createIndexedDbRepositories(database: DolabimAIDB): WardrobeUnitOfWork {
  return {
    garments: {
      async getAll(): Promise<Garment[]> {
        return database.garments.toArray();
      },
      async getById(id: string): Promise<Garment | undefined> {
        return database.garments.get(id);
      },
      async put(garment: Garment): Promise<void> {
        await database.garments.put(garment);
      },
      async putMany(garments: Garment[]): Promise<void> {
        if (garments.length === 0) return;
        await database.garments.bulkPut(garments);
      },
      async delete(id: string): Promise<void> {
        await database.garments.delete(id);
      },
      async deleteMany(ids: string[]): Promise<void> {
        if (ids.length === 0) return;
        await database.garments.bulkDelete(ids);
      },
    },

    outfits: {
      async getAll(): Promise<Outfit[]> {
        return database.outfits.toArray();
      },
      async getById(id: string): Promise<Outfit | undefined> {
        return database.outfits.get(id);
      },
      async put(outfit: Outfit): Promise<void> {
        await database.outfits.put(outfit);
      },
      async putMany(outfits: Outfit[]): Promise<void> {
        if (outfits.length === 0) return;
        await database.outfits.bulkPut(outfits);
      },
      async delete(id: string): Promise<void> {
        await database.outfits.delete(id);
      },
    },

    wearLogs: {
      async getAll(): Promise<WearLog[]> {
        return database.wearLogs.toArray();
      },
      async getBySignature(signatureKey: string): Promise<WearLog | undefined> {
        return database.wearLogs.where('signatureKey').equals(signatureKey).first();
      },
      async put(log: WearLog): Promise<void> {
        await database.wearLogs.put(log);
      },
      async putMany(logs: WearLog[]): Promise<void> {
        if (logs.length === 0) return;
        await database.wearLogs.bulkPut(logs);
      },
      async delete(id: string): Promise<void> {
        await database.wearLogs.delete(id);
      },
    },

    profile: {
      async get(): Promise<UserStyleProfile | null> {
        return (await database.profile.get('default')) ?? null;
      },
      async put(profile: UserStyleProfile): Promise<void> {
        await database.profile.put(profile);
      },
    },

    feedback: {
      async getAll(): Promise<RecommendationFeedback[]> {
        return database.feedback.toArray();
      },
      async put(feedback: RecommendationFeedback): Promise<void> {
        await database.feedback.put(feedback);
      },
      async putMany(feedback: RecommendationFeedback[]): Promise<void> {
        if (feedback.length === 0) return;
        await database.feedback.bulkPut(feedback);
      },
      async delete(id: string): Promise<void> {
        await database.feedback.delete(id);
      },
    },

    needs: {
      async getAll(): Promise<NeedItem[]> {
        return database.needs.toArray();
      },
      async put(item: NeedItem): Promise<void> {
        await database.needs.put(item);
      },
      async putMany(items: NeedItem[]): Promise<void> {
        if (items.length === 0) return;
        await database.needs.bulkPut(items);
      },
      async delete(id: string): Promise<void> {
        await database.needs.delete(id);
      },
    },

    blobs: {
      async put(record: BlobRecord): Promise<void> {
        await database.blobs.put(record);
      },
      async putMany(records: BlobRecord[]): Promise<void> {
        if (records.length === 0) return;
        await database.blobs.bulkPut(records);
      },
      async get(id: string): Promise<BlobRecord | undefined> {
        return database.blobs.get(id);
      },
      async getAll(): Promise<BlobRecord[]> {
        return database.blobs.toArray();
      },
      async delete(id: string): Promise<void> {
        await database.blobs.delete(id);
      },
      async deleteMany(ids: string[]): Promise<void> {
        if (ids.length === 0) return;
        await database.blobs.bulkDelete(ids);
      },
    },

    meta: {
      async get(key: string): Promise<string | undefined> {
        return (await database.meta.get(key))?.value;
      },
      async set(key: string, value: string): Promise<void> {
        await database.meta.put({ key, value });
      },
      async delete(key: string): Promise<void> {
        await database.meta.delete(key);
      },
    },

    async getStorageSummary(): Promise<StorageSummary> {
      const [garments, outfitCount, wearLogCount, blobs] = await Promise.all([
        database.garments.toArray(),
        database.outfits.count(),
        database.wearLogs.count(),
        database.blobs.toArray(),
      ]);

      let activeCount = 0;
      let archivedCount = 0;
      for (const g of garments) {
        if (g.lifecycleStatus === 'archived') archivedCount += 1;
        else activeCount += 1;
      }

      let totalBlobBytes = 0;
      for (const b of blobs) {
        totalBlobBytes += b.sizeBytes;
      }

      return {
        garmentCount: garments.length,
        activeCount,
        archivedCount,
        outfitCount,
        wearLogCount,
        blobCount: blobs.length,
        totalBlobBytes,
      };
    },

    async runInTransaction<T>(fn: () => Promise<T>): Promise<T> {
      const allTables = [
        database.garments,
        database.outfits,
        database.wearLogs,
        database.profile,
        database.feedback,
        database.needs,
        database.blobs,
        database.meta,
      ];
      return database.transaction('rw', allTables, fn);
    },

    async clearAll(options?: { preserveMeta?: boolean }): Promise<void> {
      const tables = options?.preserveMeta
        ? [
            database.garments,
            database.outfits,
            database.wearLogs,
            database.profile,
            database.feedback,
            database.needs,
            database.blobs,
          ]
        : [
            database.garments,
            database.outfits,
            database.wearLogs,
            database.profile,
            database.feedback,
            database.needs,
            database.blobs,
            database.meta,
          ];

      await database.transaction('rw', tables, async () => {
        await Promise.all(tables.map((t) => t.clear()));
      });
    },

    close(): void {
      database.close();
    },
  };
}
