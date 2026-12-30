import type {
  ModelCacheStatus,
  SegmentationBackend,
  SegmentationInput,
  SegmentationModelId,
  SegmentationPort,
  SegmentationProgress,
  SegmentationResult,
} from '../../core/ports/segmentationPort.ts';
import { clearModelCache, getModelCacheStatuses } from './modelCache.ts';

interface PendingRequest {
  resolve: (result: SegmentationResult) => void;
  reject: (error: Error) => void;
  onProgress?: (progress: SegmentationProgress) => void;
}

type WorkerInMessage =
  | { type: 'progress'; requestId: number; progress: SegmentationProgress }
  | {
      type: 'result';
      requestId: number;
      modelId: SegmentationModelId;
      backend: SegmentationBackend;
      width: number;
      height: number;
      durationMs: number;
      maskBuffer: ArrayBuffer;
    }
  | { type: 'error'; requestId: number; message: string };

export function getRecommendedModelId(): SegmentationModelId {
  // Default to fast 4.4 MB U-2-Netp across devices so first run is quick and low-memory.
  // Users can opt into high-detail IS-Net (~170 MB) inside CutoutStudioDialog.
  return 'u2netp';
}

export class OnnxSegmenterAdapter implements SegmentationPort {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, PendingRequest>();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;

    const worker = new Worker(new URL('./segmentation.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerInMessage>) => {
      const msg = event.data;
      const entry = this.pending.get(msg.requestId);
      if (!entry) return;

      if (msg.type === 'progress') {
        entry.onProgress?.(msg.progress);
        return;
      }

      this.pending.delete(msg.requestId);
      if (msg.type === 'result') {
        entry.resolve({
          rawMask: new Uint8ClampedArray(msg.maskBuffer),
          width: msg.width,
          height: msg.height,
          modelId: msg.modelId,
          backend: msg.backend,
          durationMs: msg.durationMs,
        });
      } else {
        entry.reject(new Error(msg.message));
      }
    });

    worker.addEventListener('error', (event) => {
      const err = new Error(event.message || 'Segmentasyon worker başlatılamadı.');
      for (const entry of this.pending.values()) {
        entry.reject(err);
      }
      this.pending.clear();
      this.dispose();
    });

    this.worker = worker;
    return worker;
  }

  segment(
    input: SegmentationInput,
    onProgress?: (progress: SegmentationProgress) => void,
  ): Promise<SegmentationResult> {
    const worker = this.ensureWorker();
    const requestId = this.nextId++;

    // Copy input RGBA buffer before transfer so caller's array remains intact
    const rgbaCopy = new Uint8ClampedArray(input.rgba);
    const transferBuffer = rgbaCopy.buffer;

    return new Promise<SegmentationResult>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject, onProgress });
      worker.postMessage(
        {
          type: 'segment',
          requestId,
          modelId: input.modelId,
          width: input.width,
          height: input.height,
          rgbaBuffer: transferBuffer,
        },
        [transferBuffer],
      );
    });
  }

  getCacheStatuses(): Promise<ModelCacheStatus[]> {
    return getModelCacheStatuses();
  }

  async clearCache(modelId?: SegmentationModelId): Promise<void> {
    this.dispose();
    return clearModelCache(modelId);
  }

  dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const entry of this.pending.values()) {
      entry.reject(new Error('Segmentasyon işlemi iptal edildi.'));
    }
    this.pending.clear();
  }
}

export const sharedSegmenter = new OnnxSegmenterAdapter();
