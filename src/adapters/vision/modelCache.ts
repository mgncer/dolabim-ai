import {
  SEGMENTATION_MODEL_ORDER,
  SEGMENTATION_MODELS,
  type ModelCacheStatus,
  type SegmentationModelId,
  type SegmentationModelSpec,
  type SegmentationProgress,
} from '../../core/ports/segmentationPort.ts';

export const MODEL_CACHE_NAME = 'dolabim-ai-onnx-models-v1';

async function openModelCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(MODEL_CACHE_NAME);
  } catch {
    return null;
  }
}

export async function fetchModelBytesWithProgress(
  spec: SegmentationModelSpec,
  onProgress?: (progress: SegmentationProgress) => void,
): Promise<ArrayBuffer> {
  onProgress?.({
    modelId: spec.id,
    phase: 'checking_cache',
    percent: 2,
    message: `${spec.label} yerel önbellekte aranıyor...`,
  });

  const cache = await openModelCache();
  if (cache) {
    try {
      const cachedRes = await cache.match(spec.onnxUrl);
      if (cachedRes && cachedRes.ok) {
        const buffer = await cachedRes.arrayBuffer();
        onProgress?.({
          modelId: spec.id,
          phase: 'initializing',
          percent: 82,
          loadedBytes: buffer.byteLength,
          totalBytes: buffer.byteLength,
          message: `${spec.label} önbellekten yüklendi, oturum hazırlanıyor...`,
        });
        return buffer;
      }
    } catch {
      // Cache read failed — fall through to network fetch
    }
  }

  onProgress?.({
    modelId: spec.id,
    phase: 'downloading',
    percent: 5,
    loadedBytes: 0,
    totalBytes: Math.round(spec.approxSizeMB * 1024 * 1024),
    message: `${spec.label} modeli indiriliyor (~${spec.approxSizeMB} MB, yalnızca ilk kullanımda)...`,
  });

  const response = await fetch(spec.onnxUrl, { mode: 'cors' });
  if (!response.ok) {
    throw new Error(
      `Model indirilemedi (${response.status}). İnternet bağlantınızı kontrol edip tekrar deneyin.`,
    );
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader
    ? Number(contentLengthHeader)
    : Math.round(spec.approxSizeMB * 1024 * 1024);

  let buffer: ArrayBuffer;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;
    let lastEmitAt = 0;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        const now = Date.now();
        if (now - lastEmitAt >= 90 || loadedBytes >= totalBytes) {
          lastEmitAt = now;
          const ratio = totalBytes > 0 ? Math.min(1, loadedBytes / totalBytes) : 0;
          const percent = Math.round(5 + ratio * 75);
          const loadedMb = (loadedBytes / (1024 * 1024)).toFixed(1);
          const totalMb = (totalBytes / (1024 * 1024)).toFixed(1);
          onProgress?.({
            modelId: spec.id,
            phase: 'downloading',
            percent,
            loadedBytes,
            totalBytes,
            message: `${spec.label} indiriliyor: ${loadedMb} / ${totalMb} MB`,
          });
        }
      }
    }

    const merged = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    buffer = await response.arrayBuffer();
  }

  // Persist in Cache API so future visits and offline sessions load instantly
  if (cache) {
    try {
      await cache.put(
        spec.onnxUrl,
        new Response(buffer.slice(0), {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(buffer.byteLength),
          },
        }),
      );
    } catch {
      // Storage quota full or unavailable — continue with in-memory buffer
    }
  }

  onProgress?.({
    modelId: spec.id,
    phase: 'initializing',
    percent: 82,
    loadedBytes: buffer.byteLength,
    totalBytes: buffer.byteLength,
    message: `${spec.label} oturumu hazırlanıyor...`,
  });

  return buffer;
}

export async function getModelCacheStatuses(): Promise<ModelCacheStatus[]> {
  const cache = await openModelCache();
  const statuses: ModelCacheStatus[] = [];

  for (const modelId of SEGMENTATION_MODEL_ORDER) {
    const spec = SEGMENTATION_MODELS[modelId];
    let cached = false;
    let sizeBytes = 0;

    if (cache) {
      try {
        const res = await cache.match(spec.onnxUrl);
        if (res && res.ok) {
          cached = true;
          const lenHeader = res.headers.get('content-length');
          if (lenHeader) {
            sizeBytes = Number(lenHeader);
          } else {
            const buf = await res.clone().arrayBuffer();
            sizeBytes = buf.byteLength;
          }
        }
      } catch {
        cached = false;
      }
    }

    statuses.push({
      modelId: spec.id,
      label: spec.label,
      cached,
      sizeBytes,
      approxSizeMB: spec.approxSizeMB,
      license: spec.license,
    });
  }

  return statuses;
}

export async function clearModelCache(modelId?: SegmentationModelId): Promise<void> {
  const cache = await openModelCache();
  if (!cache) return;
  if (modelId) {
    await cache.delete(SEGMENTATION_MODELS[modelId].onnxUrl);
    return;
  }
  await caches.delete(MODEL_CACHE_NAME);
}
