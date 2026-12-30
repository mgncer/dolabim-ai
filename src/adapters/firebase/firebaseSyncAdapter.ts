import type { NeedItem, StorageSummary } from '../../core/domain/analytics.ts';
import type { Garment } from '../../core/domain/garment.ts';
import type { Outfit } from '../../core/domain/outfit.ts';
import type { RecommendationFeedback, UserStyleProfile } from '../../core/domain/profile.ts';
import type { WearLog } from '../../core/domain/wearLog.ts';
import type {
  BlobRecord,
  BlobStorePort,
  FeedbackRepository,
  GarmentRepository,
  MetaRepository,
  NeedRepository,
  OutfitRepository,
  ProfileRepository,
  WardrobeUnitOfWork,
  WearLogRepository,
} from '../../core/ports/repositories.ts';

/**
 * `firebase/firestore.rules` içindeki kullanıcı-izole alt koleksiyon adlarıyla birebir eşleşir:
 * `users/{uid}/{collection}/{docId}`
 */
export type UserFirestoreCollection =
  | 'garments'
  | 'outfits'
  | 'wearLogs'
  | 'profile'
  | 'feedback'
  | 'needs';

/**
 * Firebase Web SDK (`firebase/firestore`) eklendiğinde yalnızca bu ince taşıyıcı arayüzü
 * gerçek `setDoc` / `deleteDoc` / `getDocs` çağrılarına bağlanır; `src/core/` hiç değişmez.
 */
export interface FirestoreTransport {
  setDocument(path: string, data: Record<string, unknown>): Promise<void>;
  deleteDocument(path: string): Promise<void>;
  listCollection<T>(collectionPath: string): Promise<T[]>;
  getDocument<T>(path: string): Promise<T | null>;
}

/**
 * Fotoğraf/maske Blob'ları Firestore 1 MiB belge sınırını aşabileceği için
 * Cloud Storage (`users/{uid}/blobs/{blobId}`) taşıyıcısı ayrı tutulur.
 */
export interface StorageBlobTransport {
  uploadBlob(path: string, record: BlobRecord): Promise<void>;
  downloadBlob(path: string, id: string): Promise<BlobRecord | null>;
  deleteBlob(path: string): Promise<void>;
}

export interface LocalFirstFirebaseAdapterOptions {
  /** Yerel birincil depo (Dexie / IndexedDB) */
  local: WardrobeUnitOfWork;
  /** Oturum açmış kullanıcının Firebase Auth UID'sini döndürür; oturum yoksa null */
  getUserId: () => string | null;
  /** Firestore taşıyıcısı (Firebase SDK kurulduğunda enjekte edilir) */
  firestore: FirestoreTransport;
  /** Opsiyonel Cloud Storage blob taşıyıcısı */
  storage?: StorageBlobTransport;
  /** Çevrimdışı veya yetkilendirme hatasında yerel akışı durdurmadan bildirim verir */
  onSyncError?: (context: { operation: string; path: string; error: unknown }) => void;
}

export interface SyncReport {
  pushedGarments: number;
  pushedOutfits: number;
  pushedWearLogs: number;
  pushedFeedback: number;
  pushedNeeds: number;
  pushedProfile: boolean;
  pushedBlobs: number;
  errors: string[];
}

export interface PullReport {
  pulledGarments: number;
  pulledOutfits: number;
  pulledWearLogs: number;
  pulledFeedback: number;
  pulledNeeds: number;
  pulledProfile: boolean;
  pulledBlobs: number;
}

export interface LocalFirstFirebaseUnitOfWork extends WardrobeUnitOfWork {
  /** Tüm yerel IndexedDB kayıtlarını oturum açmış kullanıcının `users/{uid}/...` alanına gönderir */
  syncAllToRemote(): Promise<SyncReport>;
  /** Kullanıcının `users/{uid}/...` altındaki uzak kayıtlarını yerel IndexedDB ile birleştirir */
  pullFromRemote(): Promise<PullReport>;
}

export function buildUserCollectionPath(uid: string, collection: UserFirestoreCollection): string {
  return `users/${uid}/${collection}`;
}

export function buildUserDocumentPath(
  uid: string,
  collection: UserFirestoreCollection,
  docId: string,
): string {
  return `users/${uid}/${collection}/${docId}`;
}

export function buildUserBlobPath(uid: string, blobId: string): string {
  return `users/${uid}/blobs/${blobId}`;
}

/**
 * Firestore `undefined` alanları reddettiği ve `firestore.rules` opsiyonel alanların
 * `null` yerine tamamen yok olmasını beklediği için nesneyi özyinelemeli temizler.
 */
export function stripUndefinedFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedFields(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedFields(val);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Local-First Firebase Unit of Work iskeleti:
 * - Okumalar daima yerel IndexedDB'den 0 ms gecikmeyle gelir.
 * - Yazmalar önce yerel IndexedDB'ye kaydedilir, ardından aktif UID varsa Firestore/Storage'a yansıtılır.
 * - Ağ kopuksa veya oturum kapalıysa yerel uygulama kesintisiz çalışmaya devam eder.
 */
export function createLocalFirstFirebaseUnitOfWork(
  options: LocalFirstFirebaseAdapterOptions,
): LocalFirstFirebaseUnitOfWork {
  const { local, getUserId, firestore, storage, onSyncError } = options;

  async function mirrorSet(
    collection: UserFirestoreCollection,
    docId: string,
    payload: unknown,
  ): Promise<void> {
    const uid = getUserId();
    if (!uid) return;
    const path = buildUserDocumentPath(uid, collection, docId);
    try {
      const sanitized = stripUndefinedFields(payload) as Record<string, unknown>;
      await firestore.setDocument(path, sanitized);
    } catch (error) {
      onSyncError?.({ operation: 'setDocument', path, error });
    }
  }

  async function mirrorDelete(collection: UserFirestoreCollection, docId: string): Promise<void> {
    const uid = getUserId();
    if (!uid) return;
    const path = buildUserDocumentPath(uid, collection, docId);
    try {
      await firestore.deleteDocument(path);
    } catch (error) {
      onSyncError?.({ operation: 'deleteDocument', path, error });
    }
  }

  const garments: GarmentRepository = {
    getAll: () => local.garments.getAll(),
    getById: (id) => local.garments.getById(id),
    async put(garment: Garment): Promise<void> {
      await local.garments.put(garment);
      await mirrorSet('garments', garment.id, garment);
    },
    async putMany(items: Garment[]): Promise<void> {
      await local.garments.putMany(items);
      for (const item of items) {
        await mirrorSet('garments', item.id, item);
      }
    },
    async delete(id: string): Promise<void> {
      await local.garments.delete(id);
      await mirrorDelete('garments', id);
    },
    async deleteMany(ids: string[]): Promise<void> {
      await local.garments.deleteMany(ids);
      for (const id of ids) {
        await mirrorDelete('garments', id);
      }
    },
  };

  const outfits: OutfitRepository = {
    getAll: () => local.outfits.getAll(),
    getById: (id) => local.outfits.getById(id),
    async put(outfit: Outfit): Promise<void> {
      await local.outfits.put(outfit);
      await mirrorSet('outfits', outfit.id, outfit);
    },
    async putMany(items: Outfit[]): Promise<void> {
      await local.outfits.putMany(items);
      for (const item of items) {
        await mirrorSet('outfits', item.id, item);
      }
    },
    async delete(id: string): Promise<void> {
      await local.outfits.delete(id);
      await mirrorDelete('outfits', id);
    },
  };

  const wearLogs: WearLogRepository = {
    getAll: () => local.wearLogs.getAll(),
    getBySignature: (sig) => local.wearLogs.getBySignature(sig),
    async put(log: WearLog): Promise<void> {
      await local.wearLogs.put(log);
      await mirrorSet('wearLogs', log.id, log);
    },
    async putMany(logs: WearLog[]): Promise<void> {
      await local.wearLogs.putMany(logs);
      for (const log of logs) {
        await mirrorSet('wearLogs', log.id, log);
      }
    },
    async delete(id: string): Promise<void> {
      await local.wearLogs.delete(id);
      await mirrorDelete('wearLogs', id);
    },
  };

  const profile: ProfileRepository = {
    get: () => local.profile.get(),
    async put(nextProfile: UserStyleProfile): Promise<void> {
      await local.profile.put(nextProfile);
      await mirrorSet('profile', 'default', { ...nextProfile, id: 'default' });
    },
  };

  const feedback: FeedbackRepository = {
    getAll: () => local.feedback.getAll(),
    async put(item: RecommendationFeedback): Promise<void> {
      await local.feedback.put(item);
      await mirrorSet('feedback', item.id, item);
    },
    async putMany(items: RecommendationFeedback[]): Promise<void> {
      await local.feedback.putMany(items);
      for (const item of items) {
        await mirrorSet('feedback', item.id, item);
      }
    },
    async delete(id: string): Promise<void> {
      await local.feedback.delete(id);
      await mirrorDelete('feedback', id);
    },
  };

  const needs: NeedRepository = {
    getAll: () => local.needs.getAll(),
    async put(item: NeedItem): Promise<void> {
      await local.needs.put(item);
      await mirrorSet('needs', item.id, item);
    },
    async putMany(items: NeedItem[]): Promise<void> {
      await local.needs.putMany(items);
      for (const item of items) {
        await mirrorSet('needs', item.id, item);
      }
    },
    async delete(id: string): Promise<void> {
      await local.needs.delete(id);
      await mirrorDelete('needs', id);
    },
  };

  const blobs: BlobStorePort = {
    get: (id) => local.blobs.get(id),
    getAll: () => local.blobs.getAll(),
    async put(record: BlobRecord): Promise<void> {
      await local.blobs.put(record);
      const uid = getUserId();
      if (!uid || !storage) return;
      const path = buildUserBlobPath(uid, record.id);
      try {
        await storage.uploadBlob(path, record);
      } catch (error) {
        onSyncError?.({ operation: 'uploadBlob', path, error });
      }
    },
    async putMany(records: BlobRecord[]): Promise<void> {
      await local.blobs.putMany(records);
      const uid = getUserId();
      if (!uid || !storage) return;
      for (const record of records) {
        const path = buildUserBlobPath(uid, record.id);
        try {
          await storage.uploadBlob(path, record);
        } catch (error) {
          onSyncError?.({ operation: 'uploadBlob', path, error });
        }
      }
    },
    async delete(id: string): Promise<void> {
      await local.blobs.delete(id);
      const uid = getUserId();
      if (!uid || !storage) return;
      const path = buildUserBlobPath(uid, id);
      try {
        await storage.deleteBlob(path);
      } catch (error) {
        onSyncError?.({ operation: 'deleteBlob', path, error });
      }
    },
    async deleteMany(ids: string[]): Promise<void> {
      await local.blobs.deleteMany(ids);
      const uid = getUserId();
      if (!uid || !storage) return;
      for (const id of ids) {
        const path = buildUserBlobPath(uid, id);
        try {
          await storage.deleteBlob(path);
        } catch (error) {
          onSyncError?.({ operation: 'deleteBlob', path, error });
        }
      }
    },
  };

  const meta: MetaRepository = {
    get: (key) => local.meta.get(key),
    set: (key, value) => local.meta.set(key, value),
    delete: (key) => local.meta.delete(key),
  };

  return {
    garments,
    outfits,
    wearLogs,
    profile,
    feedback,
    needs,
    blobs,
    meta,
    getStorageSummary: (): Promise<StorageSummary> => local.getStorageSummary(),
    runInTransaction: <T>(fn: () => Promise<T>): Promise<T> => local.runInTransaction(fn),
    clearAll: (opts) => local.clearAll(opts),
    close: () => local.close(),

    async syncAllToRemote(): Promise<SyncReport> {
      const uid = getUserId();
      if (!uid) {
        throw new Error('Bulut senkronizasyonu için önce kullanıcı oturumu açılmalıdır.');
      }

      const report: SyncReport = {
        pushedGarments: 0,
        pushedOutfits: 0,
        pushedWearLogs: 0,
        pushedFeedback: 0,
        pushedNeeds: 0,
        pushedProfile: false,
        pushedBlobs: 0,
        errors: [],
      };

      const [allGarments, allOutfits, allLogs, allFeedback, allNeeds, currentProfile, allBlobs] =
        await Promise.all([
          local.garments.getAll(),
          local.outfits.getAll(),
          local.wearLogs.getAll(),
          local.feedback.getAll(),
          local.needs.getAll(),
          local.profile.get(),
          storage ? local.blobs.getAll() : Promise.resolve([] as BlobRecord[]),
        ]);

      for (const g of allGarments) {
        try {
          await firestore.setDocument(
            buildUserDocumentPath(uid, 'garments', g.id),
            stripUndefinedFields(g) as unknown as Record<string, unknown>,
          );
          report.pushedGarments += 1;
        } catch (err) {
          report.errors.push(`garment:${g.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      for (const o of allOutfits) {
        try {
          await firestore.setDocument(
            buildUserDocumentPath(uid, 'outfits', o.id),
            stripUndefinedFields(o) as unknown as Record<string, unknown>,
          );
          report.pushedOutfits += 1;
        } catch (err) {
          report.errors.push(`outfit:${o.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      for (const l of allLogs) {
        try {
          await firestore.setDocument(
            buildUserDocumentPath(uid, 'wearLogs', l.id),
            stripUndefinedFields(l) as unknown as Record<string, unknown>,
          );
          report.pushedWearLogs += 1;
        } catch (err) {
          report.errors.push(`wearLog:${l.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      for (const f of allFeedback) {
        try {
          await firestore.setDocument(
            buildUserDocumentPath(uid, 'feedback', f.id),
            stripUndefinedFields(f) as unknown as Record<string, unknown>,
          );
          report.pushedFeedback += 1;
        } catch (err) {
          report.errors.push(`feedback:${f.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      for (const n of allNeeds) {
        try {
          await firestore.setDocument(
            buildUserDocumentPath(uid, 'needs', n.id),
            stripUndefinedFields(n) as unknown as Record<string, unknown>,
          );
          report.pushedNeeds += 1;
        } catch (err) {
          report.errors.push(`need:${n.id}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      if (currentProfile) {
        try {
          await firestore.setDocument(
            buildUserDocumentPath(uid, 'profile', 'default'),
            stripUndefinedFields({ ...currentProfile, id: 'default' }) as unknown as Record<
              string,
              unknown
            >,
          );
          report.pushedProfile = true;
        } catch (err) {
          report.errors.push(`profile:default: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      if (storage) {
        for (const blob of allBlobs) {
          try {
            await storage.uploadBlob(buildUserBlobPath(uid, blob.id), blob);
            report.pushedBlobs += 1;
          } catch (err) {
            report.errors.push(`blob:${blob.id}: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      }

      return report;
    },

    async pullFromRemote(): Promise<PullReport> {
      const uid = getUserId();
      if (!uid) {
        throw new Error('Buluttan veri çekmek için önce kullanıcı oturumu açılmalıdır.');
      }

      const [remoteGarments, remoteOutfits, remoteLogs, remoteFeedback, remoteNeeds, remoteProfile] =
        await Promise.all([
          firestore.listCollection<Garment>(buildUserCollectionPath(uid, 'garments')),
          firestore.listCollection<Outfit>(buildUserCollectionPath(uid, 'outfits')),
          firestore.listCollection<WearLog>(buildUserCollectionPath(uid, 'wearLogs')),
          firestore.listCollection<RecommendationFeedback>(
            buildUserCollectionPath(uid, 'feedback'),
          ),
          firestore.listCollection<NeedItem>(buildUserCollectionPath(uid, 'needs')),
          firestore.getDocument<UserStyleProfile>(
            buildUserDocumentPath(uid, 'profile', 'default'),
          ),
        ]);

      let pulledBlobs = 0;
      const downloadedBlobs: BlobRecord[] = [];
      if (storage) {
        const neededBlobIds = new Set<string>();
        for (const g of remoteGarments) {
          neededBlobIds.add(g.originalImageBlobId);
          neededBlobIds.add(g.processedImageBlobId);
          if (g.alphaMaskBlobId) neededBlobIds.add(g.alphaMaskBlobId);
        }
        for (const o of remoteOutfits) {
          if (o.previewBlobId) neededBlobIds.add(o.previewBlobId);
        }
        for (const blobId of neededBlobIds) {
          const existsLocally = await local.blobs.get(blobId);
          if (existsLocally) continue;
          const fetched = await storage.downloadBlob(buildUserBlobPath(uid, blobId), blobId);
          if (fetched) {
            downloadedBlobs.push(fetched);
            pulledBlobs += 1;
          }
        }
      }

      await local.runInTransaction(async () => {
        if (downloadedBlobs.length > 0) await local.blobs.putMany(downloadedBlobs);
        if (remoteGarments.length > 0) await local.garments.putMany(remoteGarments);
        if (remoteOutfits.length > 0) await local.outfits.putMany(remoteOutfits);
        for (const log of remoteLogs) {
          const existing = await local.wearLogs.getBySignature(log.signatureKey);
          if (!existing || existing.id === log.id) {
            await local.wearLogs.put(log);
          }
        }
        if (remoteFeedback.length > 0) await local.feedback.putMany(remoteFeedback);
        if (remoteNeeds.length > 0) await local.needs.putMany(remoteNeeds);
        if (remoteProfile) await local.profile.put({ ...remoteProfile, id: 'default' });
      });

      return {
        pulledGarments: remoteGarments.length,
        pulledOutfits: remoteOutfits.length,
        pulledWearLogs: remoteLogs.length,
        pulledFeedback: remoteFeedback.length,
        pulledNeeds: remoteNeeds.length,
        pulledProfile: remoteProfile !== null,
        pulledBlobs,
      };
    },
  };
}
