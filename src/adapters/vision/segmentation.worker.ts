/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web';
import {
  SEGMENTATION_MODELS,
  type SegmentationBackend,
  type SegmentationModelId,
  type SegmentationModelSpec,
  type SegmentationProgress,
} from '../../core/ports/segmentationPort.ts';
import { fetchModelBytesWithProgress } from './modelCache.ts';

interface SegmentRequestMessage {
  type: 'segment';
  requestId: number;
  modelId: SegmentationModelId;
  width: number;
  height: number;
  rgbaBuffer: ArrayBuffer;
}

type WorkerOutMessage =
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

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

// Point ONLY the .wasm binary to /ort/; the .mjs glue is bundled inside ort.bundle.min.mjs
// (Setting a string directory path causes Vite dev to reject dynamic import('/ort/*.mjs?import') from /public)
const baseUrl = import.meta.env?.BASE_URL ?? '/';
ort.env.wasm.wasmPaths = {
  wasm: `${baseUrl.replace(/\/$/, '')}/ort/ort-wasm-simd-threaded.jsep.wasm`,
};
ort.env.wasm.numThreads =
  ctx.crossOriginIsolated && typeof navigator.hardwareConcurrency === 'number'
    ? Math.min(4, Math.max(1, navigator.hardwareConcurrency))
    : 1;

interface CachedSession {
  modelId: SegmentationModelId;
  backend: SegmentationBackend;
  session: ort.InferenceSession;
}

let activeSession: CachedSession | null = null;
let webGpuFailed = false;
let queue: Promise<void> = Promise.resolve();

async function detectWebGpuAvailable(): Promise<boolean> {
  if (webGpuFailed) return false;
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') return false;
    const adapter = await nav.gpu.requestAdapter();
    return adapter !== null;
  } catch {
    return false;
  }
}

async function createOrtSession(
  modelBytes: ArrayBuffer,
  preferredBackend: SegmentationBackend,
): Promise<{ session: ort.InferenceSession; backend: SegmentationBackend }> {
  if (preferredBackend === 'webgpu' && !webGpuFailed) {
    try {
      const session = await ort.InferenceSession.create(new Uint8Array(modelBytes.slice(0)), {
        executionProviders: ['webgpu', 'wasm'],
        graphOptimizationLevel: 'all',
      });
      return { session, backend: 'webgpu' };
    } catch {
      webGpuFailed = true;
    }
  }
  const session = await ort.InferenceSession.create(new Uint8Array(modelBytes), {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return { session, backend: 'wasm' };
}

async function ensureSession(
  modelId: SegmentationModelId,
  emitProgress: (progress: SegmentationProgress) => void,
): Promise<CachedSession> {
  if (activeSession && activeSession.modelId === modelId) {
    return activeSession;
  }

  const spec = SEGMENTATION_MODELS[modelId];
  if (activeSession) {
    try {
      await activeSession.session.release();
    } catch {
      // ignore release failure
    }
    activeSession = null;
  }

  const modelBytes = await fetchModelBytesWithProgress(spec, emitProgress);
  const canUseWebGpu = await detectWebGpuAvailable();
  const preferred: SegmentationBackend = canUseWebGpu ? 'webgpu' : 'wasm';

  emitProgress({
    modelId,
    phase: 'initializing',
    percent: 86,
    backend: preferred,
    message: `${spec.label} ${preferred === 'webgpu' ? 'WebGPU' : 'WASM'} motoru başlatılıyor...`,
  });

  const { session, backend } = await createOrtSession(modelBytes, preferred);
  activeSession = { modelId, backend, session };
  return activeSession;
}

interface PreprocessedInput {
  tensor: ort.Tensor;
  scaledW: number;
  scaledH: number;
  padX: number;
  padY: number;
}

function preprocessLetterbox(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  spec: SegmentationModelSpec,
): PreprocessedInput {
  const size = spec.inputSize;
  const scale = Math.min(size / srcW, size / srcH);
  const scaledW = Math.max(1, Math.round(srcW * scale));
  const scaledH = Math.max(1, Math.round(srcH * scale));
  const padX = Math.floor((size - scaledW) / 2);
  const padY = Math.floor((size - scaledH) / 2);

  const hw = size * size;
  const data = new Float32Array(3 * hw);
  const [mR, mG, mB] = spec.mean;
  const [sR, sG, sB] = spec.std;

  // Fill padding area with normalized zero (black)
  const padR = (0 - mR) / sR;
  const padG = (0 - mG) / sG;
  const padB = (0 - mB) / sB;
  data.fill(padR, 0, hw);
  data.fill(padG, hw, hw * 2);
  data.fill(padB, hw * 2, hw * 3);

  // Bilinear sample from src RGBA into centered letterbox region
  for (let dy = 0; dy < scaledH; dy += 1) {
    const sy = ((dy + 0.5) * srcH) / scaledH - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
    const y1 = Math.min(srcH - 1, y0 + 1);
    const wy = Math.max(0, Math.min(1, sy - y0));

    const dstRow = (dy + padY) * size + padX;
    for (let dx = 0; dx < scaledW; dx += 1) {
      const sx = ((dx + 0.5) * srcW) / scaledW - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
      const x1 = Math.min(srcW - 1, x0 + 1);
      const wx = Math.max(0, Math.min(1, sx - x0));

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - wx) * (1 - wy);
      const w10 = wx * (1 - wy);
      const w01 = (1 - wx) * wy;
      const w11 = wx * wy;

      const r = rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11;
      const g = rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11;
      const b = rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11;

      const outIdx = dstRow + dx;
      data[outIdx] = (r / 255 - mR) / sR;
      data[hw + outIdx] = (g / 255 - mG) / sG;
      data[hw * 2 + outIdx] = (b / 255 - mB) / sB;
    }
  }

  return {
    tensor: new ort.Tensor('float32', data, [1, 3, size, size]),
    scaledW,
    scaledH,
    padX,
    padY,
  };
}

function postprocessMaskUnpad(
  outputData: Float32Array,
  size: number,
  prep: PreprocessedInput,
  dstW: number,
  dstH: number,
): Uint8ClampedArray {
  let minVal = Infinity;
  let maxVal = -Infinity;
  const { scaledW, scaledH, padX, padY } = prep;

  for (let y = padY; y < padY + scaledH; y += 1) {
    const row = y * size;
    for (let x = padX; x < padX + scaledW; x += 1) {
      const v = outputData[row + x];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }

  const range = maxVal - minVal > 1e-6 ? maxVal - minVal : 1;
  const mask = new Uint8ClampedArray(dstW * dstH);

  for (let dy = 0; dy < dstH; dy += 1) {
    const sy = padY + ((dy + 0.5) * scaledH) / dstH - 0.5;
    const y0 = Math.max(padY, Math.min(padY + scaledH - 1, Math.floor(sy)));
    const y1 = Math.min(padY + scaledH - 1, y0 + 1);
    const wy = Math.max(0, Math.min(1, sy - y0));

    const dstRow = dy * dstW;
    for (let dx = 0; dx < dstW; dx += 1) {
      const sx = padX + ((dx + 0.5) * scaledW) / dstW - 0.5;
      const x0 = Math.max(padX, Math.min(padX + scaledW - 1, Math.floor(sx)));
      const x1 = Math.min(padX + scaledW - 1, x0 + 1);
      const wx = Math.max(0, Math.min(1, sx - x0));

      const v00 = outputData[y0 * size + x0];
      const v10 = outputData[y0 * size + x1];
      const v01 = outputData[y1 * size + x0];
      const v11 = outputData[y1 * size + x1];

      const rawVal =
        v00 * (1 - wx) * (1 - wy) +
        v10 * wx * (1 - wy) +
        v01 * (1 - wx) * wy +
        v11 * wx * wy;
      const norm = Math.max(0, Math.min(1, (rawVal - minVal) / range));
      mask[dstRow + dx] = Math.round(norm * 255);
    }
  }

  return mask;
}

async function handleSegment(msg: SegmentRequestMessage): Promise<void> {
  const { requestId, modelId, width, height, rgbaBuffer } = msg;
  const spec = SEGMENTATION_MODELS[modelId];
  const startedAt = performance.now();

  const emitProgress = (progress: SegmentationProgress) => {
    const out: WorkerOutMessage = { type: 'progress', requestId, progress };
    ctx.postMessage(out);
  };

  try {
    let cached = await ensureSession(modelId, emitProgress);

    emitProgress({
      modelId,
      phase: 'inferring',
      percent: 92,
      backend: cached.backend,
      message: `${spec.label} (${cached.backend === 'webgpu' ? 'WebGPU' : 'WASM'}) kıyafeti ayırıyor...`,
    });

    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const prep = preprocessLetterbox(rgba, width, height, spec);
    const inputName = cached.session.inputNames.includes(spec.inputName)
      ? spec.inputName
      : cached.session.inputNames[0];
    const feeds: Record<string, ort.Tensor> = { [inputName]: prep.tensor };

    let results: ort.InferenceSession.OnnxValueMapType | null = null;
    try {
      try {
        results = await cached.session.run(feeds);
      } catch (runErr) {
        // Automatic fallback from WebGPU to WASM on runtime/device-loss errors
        if (cached.backend === 'webgpu') {
          webGpuFailed = true;
          try {
            await cached.session.release();
          } catch {
            // ignore
          }
          activeSession = null;
          const bytes = await fetchModelBytesWithProgress(spec, emitProgress);
          const fallback = await createOrtSession(bytes, 'wasm');
          cached = {
            modelId,
            backend: fallback.backend,
            session: fallback.session,
          };
          activeSession = cached;
          emitProgress({
            modelId,
            phase: 'inferring',
            percent: 94,
            backend: 'wasm',
            message: 'WebGPU hatası alındı, otomatik WASM yedek motoruna geçildi...',
          });
          results = await cached.session.run(feeds);
        } else {
          throw runErr;
        }
      }

      const outName = cached.session.outputNames.includes(spec.outputName)
        ? spec.outputName
        : cached.session.outputNames[0];
      const outTensor = results[outName];
      const outData = outTensor.data as Float32Array;
      const rawMask = postprocessMaskUnpad(outData, spec.inputSize, prep, width, height);
      const durationMs = Math.round(performance.now() - startedAt);

      emitProgress({
        modelId,
        phase: 'done',
        percent: 100,
        backend: cached.backend,
        message: `Tamamlandı (${(durationMs / 1000).toFixed(1)} sn · ${cached.backend.toUpperCase()})`,
      });

      const maskBuffer = new ArrayBuffer(rawMask.byteLength);
      new Uint8ClampedArray(maskBuffer).set(rawMask);
      const doneMsg: WorkerOutMessage = {
        type: 'result',
        requestId,
        modelId,
        backend: cached.backend,
        width,
        height,
        durationMs,
        maskBuffer,
      };
      ctx.postMessage(doneMsg, [maskBuffer]);
    } finally {
      try {
        prep.tensor.dispose();
      } catch {
        // ignore
      }
      if (results) {
        for (const val of Object.values(results)) {
          try {
            val.dispose();
          } catch {
            // ignore
          }
        }
      }
    }
  } catch (err) {
    const errMsg: WorkerOutMessage = {
      type: 'error',
      requestId,
      message: err instanceof Error ? err.message : 'Arka plan silme sırasında beklenmeyen hata oluştu.',
    };
    ctx.postMessage(errMsg);
  }
}

ctx.addEventListener('message', (event: MessageEvent<SegmentRequestMessage>) => {
  if (event.data?.type !== 'segment') return;
  queue = queue.then(() => handleSegment(event.data));
});
