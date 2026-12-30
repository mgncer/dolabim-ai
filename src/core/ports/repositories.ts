import type { StorageSummary } from '../domain/analytics.ts';
import type { Garment } from '../domain/garment.ts';
import type { Outfit } from '../domain/outfit.ts';
import type { RecommendationFeedback, UserStyleProfile } from '../domain/profile.ts';
import type { WearLog } from '../domain/wearLog.ts';

export interface BlobRecord {
  id: string;
  mimeType: string;
  sizeBytes: number;
  data: Blob;
  createdAt: string;
}

export interface BlobStorePort {
  put(record: BlobRecord): Promise<void>;
  putMany(records: BlobRecord[]): Promise<void>;
  get(id: string): Promise<BlobRecord | undefined>;
  getAll(): Promise<BlobRecord[]>;
  delete(id: string): Promise<void>;
  deleteMany(ids: string[]): Promise<void>;
}

export interface GarmentRepository {
  getAll(): Promise<Garment[]>;
  getById(id: string): Promise<Garment | undefined>;
  put(garment: Garment): Promise<void>;
  putMany(garments: Garment[]): Promise<void>;
  delete(id: string): Promise<void>;
  deleteMany(ids: string[]): Promise<void>;
}

export interface OutfitRepository {
  getAll(): Promise<Outfit[]>;
  getById(id: string): Promise<Outfit | undefined>;
  put(outfit: Outfit): Promise<void>;
  putMany(outfits: Outfit[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface WearLogRepository {
  getAll(): Promise<WearLog[]>;
  getBySignature(signatureKey: string): Promise<WearLog | undefined>;
  put(log: WearLog): Promise<void>;
  putMany(logs: WearLog[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface ProfileRepository {
  get(): Promise<UserStyleProfile | null>;
  put(profile: UserStyleProfile): Promise<void>;
}

export interface FeedbackRepository {
  getAll(): Promise<RecommendationFeedback[]>;
  put(feedback: RecommendationFeedback): Promise<void>;
  putMany(feedback: RecommendationFeedback[]): Promise<void>;
}

export interface MetaRepository {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface WardrobeUnitOfWork {
  garments: GarmentRepository;
  outfits: OutfitRepository;
  wearLogs: WearLogRepository;
  profile: ProfileRepository;
  feedback: FeedbackRepository;
  blobs: BlobStorePort;
  meta: MetaRepository;
  getStorageSummary(): Promise<StorageSummary>;
  clearAll(options?: { preserveMeta?: boolean }): Promise<void>;
  close(): void;
}
