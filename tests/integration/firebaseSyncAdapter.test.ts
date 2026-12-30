// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  createLocalFirstFirebaseUnitOfWork,
  stripUndefinedFields,
  type FirestoreTransport,
  type StorageBlobTransport,
} from '../../src/adapters/firebase/firebaseSyncAdapter.ts';
import { readFirebaseConfigFromEnv } from '../../src/adapters/firebase/firebaseConfig.ts';
import { createDolabimDb } from '../../src/adapters/storage/db.ts';
import { createIndexedDbRepositories } from '../../src/adapters/storage/indexedDbRepos.ts';
import { createGarment } from '../../src/core/domain/garment.ts';
import { createDefaultUserProfile } from '../../src/core/domain/profile.ts';
import type { BlobRecord } from '../../src/core/ports/repositories.ts';

function createInMemoryFirebaseTransports(): {
  docs: Map<string, Record<string, unknown>>;
  blobs: Map<string, BlobRecord>;
  firestore: FirestoreTransport;
  storage: StorageBlobTransport;
  failWrites: boolean;
} {
  const docs = new Map<string, Record<string, unknown>>();
  const blobs = new Map<string, BlobRecord>();
  const state = {
    docs,
    blobs,
    failWrites: false,
    firestore: {
      async setDocument(path: string, data: Record<string, unknown>) {
        if (state.failWrites) throw new Error('Simulated offline network error');
        docs.set(path, structuredClone(data));
      },
      async deleteDocument(path: string) {
        if (state.failWrites) throw new Error('Simulated offline network error');
        docs.delete(path);
      },
      async listCollection<T>(collectionPath: string): Promise<T[]> {
        const prefix = `${collectionPath}/`;
        const results: T[] = [];
        for (const [key, value] of docs.entries()) {
          if (key.startsWith(prefix) && !key.slice(prefix.length).includes('/')) {
            results.push(structuredClone(value) as T);
          }
        }
        return results;
      },
      async getDocument<T>(path: string): Promise<T | null> {
        const val = docs.get(path);
        return val ? (structuredClone(val) as T) : null;
      },
    } satisfies FirestoreTransport,
    storage: {
      async uploadBlob(path: string, record: BlobRecord) {
        if (state.failWrites) throw new Error('Simulated offline storage error');
        blobs.set(path, record);
      },
      async downloadBlob(path: string) {
        return blobs.get(path) ?? null;
      },
      async deleteBlob(path: string) {
        if (state.failWrites) throw new Error('Simulated offline storage error');
        blobs.delete(path);
      },
    } satisfies StorageBlobTransport,
  };
  return state;
}

describe('firebaseSyncAdapter (optional local-first skeleton)', () => {
  it('stays inactive when VITE_FIREBASE_* env vars are absent and parses complete config', () => {
    expect(readFirebaseConfigFromEnv({})).toBeNull();
    expect(
      readFirebaseConfigFromEnv({
        VITE_FIREBASE_API_KEY: 'test-key',
        VITE_FIREBASE_AUTH_DOMAIN: 'dolabim.firebaseapp.com',
        VITE_FIREBASE_PROJECT_ID: 'dolabim-test',
        VITE_FIREBASE_STORAGE_BUCKET: 'dolabim-test.appspot.com',
        VITE_FIREBASE_APP_ID: '1:123:web:abc',
      }),
    ).toEqual({
      apiKey: 'test-key',
      authDomain: 'dolabim.firebaseapp.com',
      projectId: 'dolabim-test',
      storageBucket: 'dolabim-test.appspot.com',
      appId: '1:123:web:abc',
    });
  });

  it('persists locally first even when offline/failing and mirrors strictly under users/{uid}/... when online', async () => {
    const localA = createIndexedDbRepositories(createDolabimDb(`fb-sync-a-${Date.now()}`));
    const localB = createIndexedDbRepositories(createDolabimDb(`fb-sync-b-${Date.now()}`));
    const remote = createInMemoryFirebaseTransports();
    const syncErrors: string[] = [];

    let activeUid: string | null = 'user-42';
    const uowA = createLocalFirstFirebaseUnitOfWork({
      local: localA,
      getUserId: () => activeUid,
      firestore: remote.firestore,
      storage: remote.storage,
      onSyncError: ({ path }) => syncErrors.push(path),
    });

    const blobRecord: BlobRecord = {
      id: 'blob-shirt-1',
      mimeType: 'image/png',
      sizeBytes: 4,
      data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }),
      createdAt: '2026-12-30T10:00:00.000Z',
    };
    const shirt = createGarment({
      id: 'garment-1',
      name: 'Beyaz Oxford Gömlek',
      category: 'top_shirt',
      primaryColor: 'white',
      originalImageBlobId: blobRecord.id,
      processedImageBlobId: blobRecord.id,
      brand: undefined,
    });

    // Simulate offline failure: local IndexedDB write must still succeed without throwing
    remote.failWrites = true;
    await uowA.blobs.put(blobRecord);
    await uowA.garments.put(shirt);
    expect(await localA.garments.getById('garment-1')).toBeDefined();
    expect(remote.docs.size).toBe(0);
    expect(syncErrors).toContain('users/user-42/garments/garment-1');

    // Reconnect and sync all local state to remote
    remote.failWrites = false;
    const profile = { ...createDefaultUserProfile(), heightCm: 180, weightKg: 78 };
    await uowA.profile.put(profile);
    const pushReport = await uowA.syncAllToRemote();

    expect(pushReport.errors).toEqual([]);
    expect(pushReport.pushedGarments).toBe(1);
    expect(pushReport.pushedProfile).toBe(true);
    expect(pushReport.pushedBlobs).toBe(1);
    expect(remote.docs.has('users/user-42/garments/garment-1')).toBe(true);
    expect(remote.docs.has('users/user-42/profile/default')).toBe(true);
    expect(remote.blobs.has('users/user-42/blobs/blob-shirt-1')).toBe(true);
    // Undefined optional fields stripped cleanly for Firestore rules compliance
    expect('brand' in (remote.docs.get('users/user-42/garments/garment-1') ?? {})).toBe(false);

    // Pull into a second device's local IndexedDB for the same user
    const uowB = createLocalFirstFirebaseUnitOfWork({
      local: localB,
      getUserId: () => 'user-42',
      firestore: remote.firestore,
      storage: remote.storage,
    });
    const pullReport = await uowB.pullFromRemote();
    expect(pullReport.pulledGarments).toBe(1);
    expect(pullReport.pulledProfile).toBe(true);
    expect(pullReport.pulledBlobs).toBe(1);
    expect((await localB.garments.getById('garment-1'))?.name).toBe('Beyaz Oxford Gömlek');
    expect((await localB.profile.get())?.heightCm).toBe(180);

    // Unauthenticated user cannot pull or sync
    activeUid = null;
    await expect(uowA.syncAllToRemote()).rejects.toThrow();

    expect(stripUndefinedFields({ a: 1, b: undefined, nested: { c: undefined, d: 'ok' } })).toEqual({
      a: 1,
      nested: { d: 'ok' },
    });

    uowA.close();
    uowB.close();
  });
});
