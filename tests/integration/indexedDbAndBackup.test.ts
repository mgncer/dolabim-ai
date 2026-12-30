// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import { SEED_CATALOG_ITEMS, seedCatalogIfNeeded } from '../../src/adapters/storage/catalogSeeder.ts';
import { createDolabimDb } from '../../src/adapters/storage/db.ts';
import { createIndexedDbRepositories } from '../../src/adapters/storage/indexedDbRepos.ts';
import { createZipBackupAdapter } from '../../src/adapters/storage/zipBackupAdapter.ts';

function makeDummyPngBlob(tag: number): Blob {
  // Minimal deterministic binary payload tagged per garment
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, tag & 0xff, (tag >> 8) & 0xff, 0x42, 0x77]);
  return new Blob([bytes], { type: 'image/png' });
}

async function readBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(blob);
  });
}

describe('IndexedDB persistence and .dolabim.zip full backup round-trip', () => {
  it('persists 12 seed + 20 new garments across reopen, exports ZIP, wipes DB, and restores byte-identically', async () => {
    const dbName = `DolabimTest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let db = createDolabimDb(dbName);
    let uow = createIndexedDbRepositories(db);

    // 1. Seed 12 starter garments with fake fetch
    const didSeed = await seedCatalogIfNeeded(uow, async () => makeDummyPngBlob(999));
    expect(didSeed).toBe(true);
    expect(await uow.garments.getAll()).toHaveLength(SEED_CATALOG_ITEMS.length);

    // 2. Add 20 new garments with distinct binary photo blobs
    const expectedFirstBlob = makeDummyPngBlob(1);
    for (let i = 1; i <= 20; i += 1) {
      const origId = `orig_user_${i}`;
      const procId = `proc_user_${i}`;
      const blob = makeDummyPngBlob(i);
      await uow.blobs.putMany([
        { id: origId, mimeType: 'image/png', sizeBytes: blob.size, data: blob, createdAt: '2026-12-30T00:00:00.000Z' },
        { id: procId, mimeType: 'image/png', sizeBytes: blob.size, data: blob, createdAt: '2026-12-30T00:00:00.000Z' },
      ]);
      await uow.garments.put(
        createGarment({
          id: `user_g_${i}`,
          name: `Test Kıyafet ${i}`,
          category: i % 2 === 0 ? 'top_shirt' : 'bottom_trousers',
          primaryColor: i % 3 === 0 ? 'navy' : 'white',
          originalImageBlobId: origId,
          processedImageBlobId: procId,
          purchasePrice: 1000 + i * 50,
        }),
      );
    }

    // 2b. Save custom style profile, advisor feedback, and a personal NeedItem
    await uow.profile.put({
      id: 'default',
      ageRange: '35-44',
      heightCm: 180,
      weightKg: 78,
      preferredFits: ['regular', 'relaxed'],
      styleArchetypes: ['minimalist', 'smart_casual'],
      likedColors: ['navy', 'beige'],
      avoidedColors: ['terracotta'],
      avoidedFits: ['slim'],
      weeklyLifeMix: {
        workDressCode: 'smart_casual',
        workDaysPerWeek: 4,
        weekendStyle: 'relaxed',
        specialOccasionFrequency: 'monthly',
      },
      cullingThresholds: {
        minWeeksInSeason: 10,
        maxWearsToFlag: 1,
      },
      updatedAt: '2026-12-30T07:00:00.000Z',
    });
    await uow.feedback.put({
      id: 'fb_test_1',
      garmentIdsSignature: 'user_g_1,user_g_2',
      scenario: 'work',
      vote: 'like',
      createdAt: '2026-12-30T07:05:00.000Z',
    });
    await uow.needs.put({
      id: 'need_test_1',
      title: 'Siyah Deri Derby',
      category: 'footwear',
      suggestedColor: 'black',
      reason: 'Özel gün eksiği',
      unlockedOutfitsEstimate: 6,
      targetScenarios: ['special', 'theater'],
      createdAt: '2026-12-30T07:10:00.000Z',
    });

    // 3. Close and reopen database (simulates page reload persistence)
    uow.close();
    db = createDolabimDb(dbName);
    uow = createIndexedDbRepositories(db);
    const afterReopen = await uow.garments.getAll();
    expect(afterReopen).toHaveLength(32);
    expect((await uow.profile.get())?.heightCm).toBe(180);
    expect(await uow.feedback.getAll()).toHaveLength(1);
    expect(await uow.needs.getAll()).toHaveLength(1);

    // 4. Export full .dolabim.zip backup
    const backup = createZipBackupAdapter(uow);
    const exported = await backup.exportBackup(new Date('2026-12-30T08:00:00.000Z'));
    expect(exported.filename).toBe('dolabim-yedek-2026-12-30.dolabim.zip');
    expect(exported.manifest.counts.garments).toBe(32);
    expect(exported.manifest.counts.feedback).toBe(1);
    expect(exported.manifest.counts.needs).toBe(1);
    expect(exported.manifest.counts.blobs).toBe(12 + 40);

    // 5. Inspect backup validity
    const inspection = await backup.inspectBackup(exported.blob);
    expect(inspection.valid).toBe(true);
    expect(inspection.manifest?.counts.garments).toBe(32);
    expect(inspection.manifest?.counts.needs).toBe(1);

    // 6. Wipe database completely and verify empty
    await uow.clearAll({ preserveMeta: false });
    expect(await uow.garments.getAll()).toHaveLength(0);
    expect(await uow.blobs.getAll()).toHaveLength(0);
    expect(await uow.needs.getAll()).toHaveLength(0);
    expect(await uow.profile.get()).toBeNull();

    // 7. Restore from ZIP with 'replace' mode
    const summary = await backup.importBackup(exported.blob, 'replace');
    expect(summary.garmentsImported).toBe(32);
    expect(summary.blobsImported).toBe(52);
    expect(summary.feedbackImported).toBe(1);
    expect(summary.needsImported).toBe(1);
    expect(summary.profileRestored).toBe(true);

    // Verify metadata, profile, needs, feedback, and exact binary blob equality
    const restoredGarments = await uow.garments.getAll();
    expect(restoredGarments).toHaveLength(32);
    expect((await uow.profile.get())?.avoidedColors).toEqual(['terracotta']);
    expect((await uow.needs.getAll())[0]?.title).toBe('Siyah Deri Derby');
    expect((await uow.feedback.getAll())[0]?.vote).toBe('like');
    const restoredBlob = await uow.blobs.get('orig_user_1');
    expect(restoredBlob).toBeDefined();
    expect(await readBytes(restoredBlob!.data)).toEqual(await readBytes(expectedFirstBlob));

    // Verify 'merge' mode preserves existing items and updates matching IDs
    await uow.garments.put(
      createGarment({
        id: 'extra_merge_item',
        name: 'Ekstra Merge Parça',
        category: 'accessory',
        primaryColor: 'brown',
        originalImageBlobId: 'orig_user_1',
        processedImageBlobId: 'proc_user_1',
      }),
    );
    await backup.importBackup(exported.blob, 'merge');
    expect(await uow.garments.getAll()).toHaveLength(33);

    uow.close();
  });
});
