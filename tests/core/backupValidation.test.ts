import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  validateBackupPayload,
} from '../../src/core/domain/backup.ts';

describe('validateBackupPayload', () => {
  const validManifest = {
    appId: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-30T08:00:00.000Z',
    counts: { garments: 1, outfits: 0, wearLogs: 0, feedback: 0, blobs: 2 },
    totalBlobBytes: 120,
    blobs: [],
  };

  const validData = {
    garments: [
      {
        id: 'g1',
        name: 'Beyaz Tişört',
        originalImageBlobId: 'orig_1',
        processedImageBlobId: 'proc_1',
      },
    ],
    outfits: [],
    wearLogs: [],
    profile: null,
    feedback: [],
  };

  it('accepts a well-formed backup with all referenced blobs present', () => {
    const res = validateBackupPayload(validManifest, validData, new Set(['orig_1', 'proc_1']));
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
  });

  it('rejects incompatible schema versions and missing blob references', () => {
    const badVersion = validateBackupPayload(
      { ...validManifest, schemaVersion: 99 },
      validData,
      new Set(['orig_1', 'proc_1']),
    );
    expect(badVersion.valid).toBe(false);

    const missingBlob = validateBackupPayload(validManifest, validData, new Set(['orig_1']));
    expect(missingBlob.valid).toBe(false);
    expect(missingBlob.errors.join(' ')).toContain('proc_1');
  });

  it('rejects non-Dolabim AI manifests', () => {
    const res = validateBackupPayload(
      { ...validManifest, appId: 'other-app' },
      validData,
      new Set(['orig_1', 'proc_1']),
    );
    expect(res.valid).toBe(false);
  });
});
