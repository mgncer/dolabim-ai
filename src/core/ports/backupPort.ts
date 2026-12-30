import type { BackupImportMode, BackupManifest } from '../domain/backup.ts';

export interface BackupExportResult {
  blob: Blob;
  filename: string;
  manifest: BackupManifest;
}

export interface BackupInspectionResult {
  valid: boolean;
  errors: string[];
  manifest?: BackupManifest;
}

export interface BackupImportSummary {
  mode: BackupImportMode;
  garmentsImported: number;
  outfitsImported: number;
  wearLogsImported: number;
  blobsImported: number;
  feedbackImported: number;
  needsImported: number;
  profileRestored: boolean;
}

export interface BackupPort {
  exportBackup(now?: Date): Promise<BackupExportResult>;
  inspectBackup(source: Blob | Uint8Array): Promise<BackupInspectionResult>;
  importBackup(source: Blob | Uint8Array, mode: BackupImportMode): Promise<BackupImportSummary>;
}
