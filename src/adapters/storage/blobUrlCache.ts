import type { BlobStorePort } from '../../core/ports/repositories.ts';

export class BlobUrlCache {
  private readonly store: BlobStorePort;
  private readonly urls = new Map<string, string>();
  private readonly pending = new Map<string, Promise<string | null>>();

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

    const promise = this.store
      .get(blobId)
      .then((record) => {
        if (!record) return null;
        const url = URL.createObjectURL(record.data);
        this.urls.set(blobId, url);
        return url;
      })
      .finally(() => {
        this.pending.delete(blobId);
      });

    this.pending.set(blobId, promise);
    return promise;
  }

  invalidate(blobId: string): void {
    const existing = this.urls.get(blobId);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.urls.delete(blobId);
    }
  }

  clear(): void {
    for (const url of this.urls.values()) {
      URL.revokeObjectURL(url);
    }
    this.urls.clear();
  }
}
