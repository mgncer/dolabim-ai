import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  validateBackupPayload,
  type BackupBlobMeta,
  type BackupDataPayload,
  type BackupImportMode,
  type BackupManifest,
} from '../../core/domain/backup.ts';
import type {
  BackupExportResult,
  BackupImportSummary,
  BackupInspectionResult,
  BackupPort,
} from '../../core/ports/backupPort.ts';
import type { BlobRecord, WardrobeUnitOfWork } from '../../core/ports/repositories.ts';

function extensionFromMime(mimeType: string): string {
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  return 'bin';
}

async function readBlobAsBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof Response !== 'undefined') {
    return new Uint8Array(await new Response(blob).arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Dosya okunamadı.'));
    reader.readAsArrayBuffer(blob);
  });
}

function toZipBytes(source: Blob | Uint8Array): Promise<Uint8Array> {
  if (source instanceof Uint8Array) return Promise.resolve(source);
  return readBlobAsBytes(source);
}

function formatDateTag(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createZipBackupAdapter(uow: WardrobeUnitOfWork): BackupPort {
  async function parseArchive(source: Blob | Uint8Array) {
    let entries: Record<string, Uint8Array>;
    try {
      const rawBytes = await toZipBytes(source);
      entries = unzipSync(rawBytes);
    } catch {
      return {
        valid: false as const,
        errors: ['Seçilen dosya geçerli bir .dolabim.zip arşivi olarak açılamadı.'],
      };
    }

    const manifestBytes = entries['manifest.json'];
    const dataBytes = entries['data.json'];
    if (!manifestBytes || !dataBytes) {
      return {
        valid: false as const,
        errors: ['Yedek arşivinde manifest.json veya data.json dosyası eksik.'],
      };
    }

    let manifestRaw: unknown;
    let dataRaw: unknown;
    try {
      manifestRaw = JSON.parse(strFromU8(manifestBytes));
      dataRaw = JSON.parse(strFromU8(dataBytes));
    } catch {
      return {
        valid: false as const,
        errors: ['Yedek arşivindeki JSON dosyaları bozuk.'],
      };
    }

    const blobMetaById = new Map<string, BackupBlobMeta>();
    const availableBlobIds = new Set<string>();
    const manifestObj = manifestRaw as { blobs?: unknown };
    if (Array.isArray(manifestObj?.blobs)) {
      for (const meta of manifestObj.blobs as BackupBlobMeta[]) {
        if (meta?.id && meta?.archivePath && entries[meta.archivePath]) {
          availableBlobIds.add(meta.id);
          blobMetaById.set(meta.id, meta);
        }
      }
    }

    const validation = validateBackupPayload(manifestRaw, dataRaw, availableBlobIds);
    if (!validation.valid || !validation.manifest || !validation.data) {
      return {
        valid: false as const,
        errors: validation.errors,
      };
    }

    return {
      valid: true as const,
      errors: [] as string[],
      manifest: validation.manifest,
      data: validation.data,
      entries,
      blobMetaById,
    };
  }

  return {
    async exportBackup(now = new Date()): Promise<BackupExportResult> {
      const [garments, outfits, wearLogs, profile, feedback, needs, blobs] = await Promise.all([
        uow.garments.getAll(),
        uow.outfits.getAll(),
        uow.wearLogs.getAll(),
        uow.profile.get(),
        uow.feedback.getAll(),
        uow.needs.getAll(),
        uow.blobs.getAll(),
      ]);

      const archiveFiles: Zippable = {};
      const blobMetas: BackupBlobMeta[] = [];
      let totalBlobBytes = 0;

      for (const record of blobs) {
        const ext = extensionFromMime(record.mimeType);
        const archivePath = `blobs/${record.id}.${ext}`;
        const bytes = await readBlobAsBytes(record.data);
        // Binary images are already compressed: level 0 keeps export fast & low-memory
        archiveFiles[archivePath] = [bytes, { level: 0 }];
        blobMetas.push({
          id: record.id,
          mimeType: record.mimeType,
          sizeBytes: bytes.byteLength,
          createdAt: record.createdAt,
          archivePath,
        });
        totalBlobBytes += bytes.byteLength;
      }

      const dataPayload: BackupDataPayload = {
        garments,
        outfits,
        wearLogs,
        profile,
        feedback,
        needs,
      };

      const manifest: BackupManifest = {
        appId: BACKUP_APP_ID,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: now.toISOString(),
        counts: {
          garments: garments.length,
          outfits: outfits.length,
          wearLogs: wearLogs.length,
          feedback: feedback.length,
          needs: needs.length,
          blobs: blobMetas.length,
        },
        totalBlobBytes,
        blobs: blobMetas,
      };

      archiveFiles['manifest.json'] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];
      archiveFiles['data.json'] = [strToU8(JSON.stringify(dataPayload)), { level: 6 }];

      const zipped = zipSync(archiveFiles);
      const bufferCopy = new Uint8Array(zipped.byteLength);
      bufferCopy.set(zipped);
      const blob = new Blob([bufferCopy], { type: 'application/zip' });
      const filename = `dolabim-yedek-${formatDateTag(now)}.dolabim.zip`;

      return { blob, filename, manifest };
    },

    async inspectBackup(source: Blob | Uint8Array): Promise<BackupInspectionResult> {
      const parsed = await parseArchive(source);
      if (!parsed.valid) {
        return { valid: false, errors: parsed.errors };
      }
      return { valid: true, errors: [], manifest: parsed.manifest };
    },

    async importBackup(
      source: Blob | Uint8Array,
      mode: BackupImportMode,
    ): Promise<BackupImportSummary> {
      const parsed = await parseArchive(source);
      if (!parsed.valid) {
        throw new Error(parsed.errors.join(' '));
      }

      const blobRecords: BlobRecord[] = [];
      for (const meta of parsed.manifest.blobs) {
        const bytes = parsed.entries[meta.archivePath];
        if (!bytes) continue;
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        blobRecords.push({
          id: meta.id,
          mimeType: meta.mimeType,
          sizeBytes: copy.byteLength,
          data: new Blob([copy], { type: meta.mimeType }),
          createdAt: meta.createdAt,
        });
      }

      const needsToImport = Array.isArray(parsed.data.needs) ? parsed.data.needs : [];
      let profileRestored = false;

      await uow.runInTransaction(async () => {
        if (mode === 'replace') {
          await uow.clearAll({ preserveMeta: false });
        }

        await uow.blobs.putMany(blobRecords);
        await uow.garments.putMany(parsed.data.garments);
        await uow.outfits.putMany(parsed.data.outfits);

        if (mode === 'merge') {
          const existingLogs = await uow.wearLogs.getAll();
          const existingBySig = new Map(existingLogs.map((l) => [l.signatureKey, l]));
          const reconciledLogs = parsed.data.wearLogs.map((incoming) => {
            const match = existingBySig.get(incoming.signatureKey);
            return match ? { ...incoming, id: match.id } : incoming;
          });
          await uow.wearLogs.putMany(reconciledLogs);
        } else {
          await uow.wearLogs.putMany(parsed.data.wearLogs);
        }

        await uow.feedback.putMany(parsed.data.feedback);
        await uow.needs.putMany(needsToImport);

        if (parsed.data.profile) {
          await uow.profile.put(parsed.data.profile);
          profileRestored = true;
        }

        // Prevent starter catalog from overwriting an intentionally restored backup
        if (mode === 'replace') {
          await uow.meta.set('seedCatalogDismissed', 'true');
        }
      });

      return {
        mode,
        garmentsImported: parsed.data.garments.length,
        outfitsImported: parsed.data.outfits.length,
        wearLogsImported: parsed.data.wearLogs.length,
        blobsImported: blobRecords.length,
        feedbackImported: parsed.data.feedback.length,
        needsImported: needsToImport.length,
        profileRestored,
      };
    },
  };
}
