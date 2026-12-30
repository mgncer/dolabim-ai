export type GarmentCategory =
  | 'outerwear_coat'
  | 'outerwear_jacket'
  | 'top_shirt'
  | 'top_knit'
  | 'top_tshirt'
  | 'bottom_trousers'
  | 'bottom_denim'
  | 'footwear'
  | 'accessory';

export type GarmentColorKey =
  | 'white'
  | 'cream'
  | 'beige'
  | 'camel'
  | 'brown'
  | 'navy'
  | 'light_blue'
  | 'indigo'
  | 'charcoal'
  | 'grey'
  | 'black'
  | 'olive'
  | 'burgundy'
  | 'terracotta'
  | 'multi';

export type GarmentPattern =
  | 'solid'
  | 'striped'
  | 'checked'
  | 'jacquard_knit'
  | 'textured'
  | 'graphic';

export type SeasonTag = 'spring' | 'summer' | 'autumn' | 'winter';
export type FabricWeight = 'light' | 'medium' | 'heavy';
export type FitType = 'slim' | 'regular' | 'relaxed';
export type FormalityLevel = 1 | 2 | 3 | 4 | 5;
export type ScenarioTag = 'work' | 'weekend' | 'theater' | 'special' | (string & {});

export type LifecycleStatus =
  | 'active'
  | 'cull_candidate'
  | 'try_30_days'
  | 'archived';

export type ArchiveReason = 'donate' | 'sell' | 'seasonal_store' | 'worn_out';
export type PhysicalCondition = 'good' | 'worn' | 'doesnt_fit' | 'laundry';

export interface CropBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  primaryColor: GarmentColorKey;
  primaryColorHex: string;
  secondaryColor?: GarmentColorKey;
  pattern: GarmentPattern;
  seasons: SeasonTag[];
  fabricWeight: FabricWeight;
  fit: FitType;
  formality: FormalityLevel;
  scenarios: ScenarioTag[];
  isFavorite: boolean;
  lifecycleStatus: LifecycleStatus;
  archiveReason?: ArchiveReason;
  cullTrialStartedAt?: string;
  condition: PhysicalCondition;
  brand?: string;
  sizeLabel?: string;
  purchasePrice?: number;
  notes?: string;
  originalImageBlobId: string;
  processedImageBlobId: string;
  alphaMaskBlobId?: string;
  rotationDeg: number;
  cropBox?: CropBox;
  aspectRatio: number;
  isSeedCatalog?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGarmentInput {
  id?: string;
  name: string;
  category: GarmentCategory;
  primaryColor: GarmentColorKey;
  primaryColorHex?: string;
  secondaryColor?: GarmentColorKey;
  pattern?: GarmentPattern;
  seasons?: SeasonTag[];
  fabricWeight?: FabricWeight;
  fit?: FitType;
  formality?: FormalityLevel;
  scenarios?: ScenarioTag[];
  isFavorite?: boolean;
  lifecycleStatus?: LifecycleStatus;
  archiveReason?: ArchiveReason;
  cullTrialStartedAt?: string;
  condition?: PhysicalCondition;
  brand?: string;
  sizeLabel?: string;
  purchasePrice?: number;
  notes?: string;
  originalImageBlobId: string;
  processedImageBlobId: string;
  alphaMaskBlobId?: string;
  rotationDeg?: number;
  cropBox?: CropBox;
  aspectRatio?: number;
  isSeedCatalog?: boolean;
  createdAt?: string;
}

export const CATEGORY_ORDER: readonly GarmentCategory[] = [
  'outerwear_coat',
  'outerwear_jacket',
  'top_shirt',
  'top_knit',
  'top_tshirt',
  'bottom_trousers',
  'bottom_denim',
  'footwear',
  'accessory',
];

export const CATEGORY_LABELS: Record<GarmentCategory, string> = {
  outerwear_coat: 'Kaban / Palto',
  outerwear_jacket: 'Ceket / Mont',
  top_shirt: 'Gömlek / Polo',
  top_knit: 'Triko / Kazak',
  top_tshirt: 'Tişört',
  bottom_trousers: 'Pantolon / Chino',
  bottom_denim: 'Jean / Denim',
  footwear: 'Ayakkabı',
  accessory: 'Aksesuar',
};

export interface ColorPaletteEntry {
  label: string;
  hex: string;
  rgb: readonly [number, number, number];
}

export const COLOR_PALETTE: Record<GarmentColorKey, ColorPaletteEntry> = {
  white: { label: 'Beyaz', hex: '#F6F6F3', rgb: [246, 246, 243] },
  cream: { label: 'Ekru / Krem', hex: '#EAE3D2', rgb: [234, 227, 210] },
  beige: { label: 'Taş / Bej', hex: '#CBBBA0', rgb: [203, 187, 160] },
  camel: { label: 'Devetüyü', hex: '#B48858', rgb: [180, 136, 88] },
  brown: { label: 'Kahve', hex: '#5E4130', rgb: [94, 65, 48] },
  navy: { label: 'Lacivert', hex: '#1F2A44', rgb: [31, 42, 68] },
  light_blue: { label: 'Açık Mavi', hex: '#A9C4DC', rgb: [169, 196, 220] },
  indigo: { label: 'İndigo', hex: '#2B3E5E', rgb: [43, 62, 94] },
  charcoal: { label: 'Antrasit', hex: '#3B3E44', rgb: [59, 62, 68] },
  grey: { label: 'Gri', hex: '#8A8D93', rgb: [138, 141, 147] },
  black: { label: 'Siyah', hex: '#1C1D20', rgb: [28, 29, 32] },
  olive: { label: 'Zeytin Yeşili', hex: '#5B6244', rgb: [91, 98, 68] },
  burgundy: { label: 'Bordo', hex: '#632630', rgb: [99, 38, 48] },
  terracotta: { label: 'Kiremit', hex: '#9E5338', rgb: [158, 83, 56] },
  multi: { label: 'Çok Renkli', hex: '#7C7A75', rgb: [124, 122, 117] },
};

export const COLOR_ORDER: readonly GarmentColorKey[] = [
  'white',
  'cream',
  'beige',
  'camel',
  'brown',
  'navy',
  'light_blue',
  'indigo',
  'charcoal',
  'grey',
  'black',
  'olive',
  'burgundy',
  'terracotta',
  'multi',
];

export const PATTERN_LABELS: Record<GarmentPattern, string> = {
  solid: 'Düz',
  striped: 'Çizgili',
  checked: 'Ekose',
  jacquard_knit: 'Desenli Triko',
  textured: 'Dokulu',
  graphic: 'Baskılı',
};

export const SEASON_ORDER: readonly SeasonTag[] = ['spring', 'summer', 'autumn', 'winter'];

export const SEASON_LABELS: Record<SeasonTag, string> = {
  spring: 'İlkbahar',
  summer: 'Yaz',
  autumn: 'Sonbahar',
  winter: 'Kış',
};

export const FABRIC_WEIGHT_LABELS: Record<FabricWeight, string> = {
  light: 'İnce',
  medium: 'Orta',
  heavy: 'Kalın',
};

export const FIT_LABELS: Record<FitType, string> = {
  slim: 'Slim',
  regular: 'Regular',
  relaxed: 'Relaxed',
};

export const FORMALITY_LABELS: Record<FormalityLevel, string> = {
  1: 'Ev / Spor',
  2: 'Hafta Sonu',
  3: 'Smart-Casual',
  4: 'İş / Tiyatro',
  5: 'Resmi / Özel Gün',
};

export const CORE_SCENARIOS: readonly string[] = ['work', 'weekend', 'theater', 'special'];

export const SCENARIO_LABELS: Record<string, string> = {
  work: 'İş',
  weekend: 'Hafta Sonu',
  theater: 'Tiyatro',
  special: 'Özel Gün',
};

export const LIFECYCLE_LABELS: Record<LifecycleStatus, string> = {
  active: 'Aktif',
  cull_candidate: 'Elenmeye Aday',
  try_30_days: '30 Gün Dene',
  archived: 'Arşiv',
};

export const ARCHIVE_REASON_LABELS: Record<ArchiveReason, string> = {
  donate: 'Bağışla',
  sell: 'Sat',
  seasonal_store: 'Mevsimlik Kaldır',
  worn_out: 'Yıprandı',
};

export const CONDITION_LABELS: Record<PhysicalCondition, string> = {
  good: 'İyi',
  worn: 'Yıpranmış',
  doesnt_fit: 'Olmuyor',
  laundry: 'Kirlide',
};

export function formatScenarioLabel(tag: ScenarioTag): string {
  return SCENARIO_LABELS[tag] ?? tag;
}

function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createGarment(input: CreateGarmentInput, nowIso = new Date().toISOString()): Garment {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Parça adı boş olamaz.');
  }
  if (!input.originalImageBlobId || !input.processedImageBlobId) {
    throw new Error('Parça görsel referansları eksik.');
  }

  const seasons: SeasonTag[] =
    input.seasons && input.seasons.length > 0
      ? Array.from(new Set(input.seasons))
      : ['spring', 'autumn'];

  const scenarios: ScenarioTag[] =
    input.scenarios && input.scenarios.length > 0
      ? Array.from(new Set(input.scenarios))
      : ['weekend'];

  const primaryColorHex =
    input.primaryColorHex?.trim() || COLOR_PALETTE[input.primaryColor].hex;

  const aspectRatio =
    typeof input.aspectRatio === 'number' && Number.isFinite(input.aspectRatio) && input.aspectRatio > 0
      ? input.aspectRatio
      : 0.8;

  const purchasePrice =
    typeof input.purchasePrice === 'number' && Number.isFinite(input.purchasePrice) && input.purchasePrice >= 0
      ? input.purchasePrice
      : undefined;

  return {
    id: input.id ?? generateId(),
    name: trimmedName,
    category: input.category,
    primaryColor: input.primaryColor,
    primaryColorHex,
    secondaryColor: input.secondaryColor,
    pattern: input.pattern ?? 'solid',
    seasons,
    fabricWeight: input.fabricWeight ?? 'medium',
    fit: input.fit ?? 'regular',
    formality: input.formality ?? 3,
    scenarios,
    isFavorite: input.isFavorite ?? false,
    lifecycleStatus: input.lifecycleStatus ?? 'active',
    archiveReason: input.lifecycleStatus === 'archived' ? input.archiveReason : undefined,
    cullTrialStartedAt:
      input.lifecycleStatus === 'try_30_days'
        ? input.cullTrialStartedAt ?? nowIso
        : input.cullTrialStartedAt,
    condition: input.condition ?? 'good',
    brand: input.brand?.trim() || undefined,
    sizeLabel: input.sizeLabel?.trim() || undefined,
    purchasePrice,
    notes: input.notes?.trim() || undefined,
    originalImageBlobId: input.originalImageBlobId,
    processedImageBlobId: input.processedImageBlobId,
    alphaMaskBlobId: input.alphaMaskBlobId,
    rotationDeg: input.rotationDeg ?? 0,
    cropBox: input.cropBox,
    aspectRatio,
    isSeedCatalog: input.isSeedCatalog,
    createdAt: input.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}
