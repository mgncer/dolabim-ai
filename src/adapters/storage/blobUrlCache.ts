import type { BlobStorePort } from '../../core/ports/repositories.ts';

export class BlobUrlCache {
  private readonly store: BlobStorePort;
  private readonly urls = new Map<string, string>();
  private readonly pending = new Map<string, Promise<string | null>>();
  private readonly versions = new Map<string, number>();
  private globalVersion = 0;

  constructor(store: BlobStorePort) {
    this.store = store;
  }

  getCached(blobId: string): string | undefined {
    return this.urls.get(blobId);
  }

  async getUrl(blobId: string): Promise<string | null> {
    const existing = this.urls.get(blobId);
    if (existing) return existing;

    const inflight = this.pending.get(blobId);
    if (inflight) return inflight;

    const startedGlobalVersion = this.globalVersion;
    const startedKeyVersion = this.versions.get(blobId) ?? 0;

    const promise = this.store
      .get(blobId)
      .then((record) => {
        if (!record) return null;
        if (
          this.globalVersion !== startedGlobalVersion ||
          (this.versions.get(blobId) ?? 0) !== startedKeyVersion
        ) {
          return null;
        }
        const url = URL.createObjectURL(record.data);
        this.urls.set(blobId, url);
        return url;
      })
      .finally(() => {
        if (this.pending.get(blobId) === promise) {
          this.pending.delete(blobId);
        }
      });

    this.pending.set(blobId, promise);
    return promise;
  }

  invalidate(blobId: string): void {
    this.versions.set(blobId, (this.versions.get(blobId) ?? 0) + 1);
    this.pending.delete(blobId);
    const existing = this.urls.get(blobId);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.urls.delete(blobId);
    }
  }

  clear(): void {
    this.globalVersion += 1;
    this.pending.clear();
    for (const url of this.urls.values()) {
      URL.revokeObjectURL(url);
    }
    this.urls.clear();
  }
}
