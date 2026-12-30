export type SegmentationModelId = 'u2netp' | 'isnet';
export type SegmentationBackend = 'webgpu' | 'wasm';

export interface SegmentationModelSpec {
  id: SegmentationModelId;
  label: string;
  shortLabel: string;
  hfRepo: string;
  onnxUrl: string;
  license: 'Apache-2.0';
  approxSizeMB: number;
  inputSize: number;
  mean: readonly [number, number, number];
  std: readonly [number, number, number];
  inputName: string;
  outputName: string;
  description: string;
}

export const SEGMENTATION_MODELS: Record<SegmentationModelId, SegmentationModelSpec> = {
  u2netp: {
    id: 'u2netp',
    label: 'Hızlı (U-2-Netp)',
    shortLabel: 'Hızlı · ~4.4 MB',
    hfRepo: 'BritishWerewolf/U-2-Netp',
    onnxUrl: 'https://huggingface.co/BritishWerewolf/U-2-Netp/resolve/main/onnx/model.onnx',
    license: 'Apache-2.0',
    approxSizeMB: 4.4,
    inputSize: 320,
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    inputName: 'input.1',
    outputName: '1959',
    description: 'Düşük bellekli cihazlarda ve mobilde hızlı yerel arka plan silme.',
  },
  isnet: {
    id: 'isnet',
    label: 'Yüksek Kalite (IS-Net)',
    shortLabel: 'Yüksek · ~170 MB',
    hfRepo: 'BritishWerewolf/IS-Net',
    onnxUrl: 'https://huggingface.co/BritishWerewolf/IS-Net/resolve/main/onnx/model.onnx',
    license: 'Apache-2.0',
    approxSizeMB: 170,
    inputSize: 1024,
    mean: [0.485, 0.456, 0.406],
    std: [1.0, 1.0, 1.0],
    inputName: 'input_image',
    outputName: 'output_image',
    description: 'Yaka, düğme, ince triko ve beyaz kıyafet kenarlarında yüksek detay.',
  },
};

export const SEGMENTATION_MODEL_ORDER: readonly SegmentationModelId[] = ['u2netp', 'isnet'];

export type SegmentationPhase =
  | 'checking_cache'
  | 'downloading'
  | 'initializing'
  | 'inferring'
  | 'done';

export interface SegmentationProgress {
  modelId: SegmentationModelId;
  phase: SegmentationPhase;
  percent: number;
  loadedBytes?: number;
  totalBytes?: number;
  backend?: SegmentationBackend;
  message: string;
}

export interface SegmentationInput {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  modelId: SegmentationModelId;
}

export interface SegmentationResult {
  rawMask: Uint8ClampedArray;
  width: number;
  height: number;
  modelId: SegmentationModelId;
  backend: SegmentationBackend;
  durationMs: number;
}

export interface ModelCacheStatus {
  modelId: SegmentationModelId;
  label: string;
  cached: boolean;
  sizeBytes: number;
  approxSizeMB: number;
  license: string;
}

export interface SegmentationPort {
  segment(
    input: SegmentationInput,
    onProgress?: (progress: SegmentationProgress) => void,
  ): Promise<SegmentationResult>;
  getCacheStatuses(): Promise<ModelCacheStatus[]>;
  clearCache(modelId?: SegmentationModelId): Promise<void>;
  dispose(): void;
}
