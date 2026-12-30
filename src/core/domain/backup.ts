import type { NeedItem } from './analytics.ts';
import type { Garment } from './garment.ts';
import type { Outfit } from './outfit.ts';
import type { RecommendationFeedback, UserStyleProfile } from './profile.ts';
import type { WearLog } from './wearLog.ts';

export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_ID = 'dolabim-ai';

export interface BackupBlobMeta {
  id: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  archivePath: string;
}

export interface BackupManifest {
  appId: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  counts: {
    garments: number;
    outfits: number;
    wearLogs: number;
    feedback: number;
    needs?: number;
    blobs: number;
  };
  totalBlobBytes: number;
  blobs: BackupBlobMeta[];
}

export interface BackupDataPayload {
  garments: Garment[];
  outfits: Outfit[];
  wearLogs: WearLog[];
  profile: UserStyleProfile | null;
  feedback: RecommendationFeedback[];
  needs?: NeedItem[];
}

export type BackupImportMode = 'replace' | 'merge';

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  manifest?: BackupManifest;
  data?: BackupDataPayload;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateBackupPayload(
  manifestRaw: unknown,
  dataRaw: unknown,
  availableBlobIds: ReadonlySet<string>,
): BackupValidationResult {
  const errors: string[] = [];

  if (!isObject(manifestRaw)) {
    return { valid: false, errors: ['Yedek manifest.json geçerli bir nesne değil.'] };
  }
  if (manifestRaw.appId !== BACKUP_APP_ID) {
    errors.push('Bu dosya bir Dolabım AI yedeği değil.');
  }
  if (typeof manifestRaw.schemaVersion !== 'number' || manifestRaw.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    errors.push(
      `Desteklenmeyen yedek şema sürümü: ${String(manifestRaw.schemaVersion)} (beklenen: ${BACKUP_SCHEMA_VERSION}).`,
    );
  }
  if (typeof manifestRaw.exportedAt !== 'string') {
    errors.push('Yedek dışa aktarma tarihi (exportedAt) eksik.');
  }
  if (!Array.isArray(manifestRaw.blobs)) {
    errors.push('Yedek manifestindeki blobs listesi eksik veya bozuk.');
  }

  if (!isObject(dataRaw)) {
    return { valid: false, errors: [...errors, 'Yedek data.json geçerli bir nesne değil.'] };
  }

  for (const key of ['garments', 'outfits', 'wearLogs', 'feedback'] as const) {
    if (!Array.isArray(dataRaw[key])) {
      errors.push(`data.json içinde '${key}' dizisi eksik veya bozuk.`);
    }
  }

  if (dataRaw.needs !== undefined) {
    if (!Array.isArray(dataRaw.needs)) {
      errors.push("data.json içinde 'needs' alanı geçerli bir dizi değil.");
    } else {
      for (const item of dataRaw.needs) {
        if (!isObject(item) || typeof item.id !== 'string' || typeof item.title !== 'string') {
          errors.push('Yedekteki ihtiyaç kayıtlarından biri bozuk (id veya title eksik).');
          break;
        }
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const garments = dataRaw.garments as Garment[];
  const missingBlobs = new Set<string>();

  for (const garment of garments) {
    if (!isObject(garment) || typeof garment.id !== 'string' || typeof garment.name !== 'string') {
      errors.push('Kıyafet kayıtlarından biri bozuk (id veya name eksik).');
      break;
    }
    if (!garment.originalImageBlobId || !availableBlobIds.has(garment.originalImageBlobId)) {
      missingBlobs.add(garment.originalImageBlobId ?? '(boş)');
    }
    if (!garment.processedImageBlobId || !availableBlobIds.has(garment.processedImageBlobId)) {
      missingBlobs.add(garment.processedImageBlobId ?? '(boş)');
    }
    if (garment.alphaMaskBlobId && !availableBlobIds.has(garment.alphaMaskBlobId)) {
      missingBlobs.add(garment.alphaMaskBlobId);
    }
  }

  if (missingBlobs.size > 0) {
    const sample = Array.from(missingBlobs).slice(0, 4).join(', ');
    errors.push(`Yedekte eksik görsel dosyaları bulundu (${missingBlobs.size} adet): ${sample}`);
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    manifest: manifestRaw as unknown as BackupManifest,
    data: dataRaw as unknown as BackupDataPayload,
  };
}
