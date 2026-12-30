import {
  COLOR_PALETTE,
  createGarment,
  type FabricWeight,
  type FitType,
  type FormalityLevel,
  type Garment,
  type GarmentCategory,
  type GarmentColorKey,
  type GarmentPattern,
  type ScenarioTag,
  type SeasonTag,
} from '../../core/domain/garment.ts';
import type { BlobRecord, WardrobeUnitOfWork } from '../../core/ports/repositories.ts';

export interface SeedCatalogItemSpec {
  id: string;
  filename: string;
  name: string;
  category: GarmentCategory;
  primaryColor: GarmentColorKey;
  secondaryColor?: GarmentColorKey;
  pattern: GarmentPattern;
  seasons: SeasonTag[];
  fabricWeight: FabricWeight;
  fit: FitType;
  formality: FormalityLevel;
  scenarios: ScenarioTag[];
  brand?: string;
  sizeLabel?: string;
  purchasePrice?: number;
  notes?: string;
}

export const SEED_CATALOG_DISMISSED_KEY = 'seedCatalogDismissed';

export const SEED_CATALOG_ITEMS: readonly SeedCatalogItemSpec[] = [
  {
    id: 'seed_01_beyaz_tisort',
    filename: 'cat_01_beyaz_tisort.png',
    name: 'Beyaz Ağır Gramaj Tişört',
    category: 'top_tshirt',
    primaryColor: 'white',
    pattern: 'solid',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 2,
    scenarios: ['weekend', 'work'],
    sizeLabel: 'M',
    purchasePrice: 950,
    notes: 'Kalın pamuklu bisiklet yaka temel parça; katmanlama için ideal.',
  },
  {
    id: 'seed_02_desenli_triko',
    filename: 'cat_02_desenli_triko.png',
    name: 'Lacivert Jakar Desenli Triko',
    category: 'top_knit',
    primaryColor: 'navy',
    secondaryColor: 'cream',
    pattern: 'jacquard_knit',
    seasons: ['autumn', 'winter'],
    fabricWeight: 'heavy',
    fit: 'regular',
    formality: 3,
    scenarios: ['weekend', 'theater'],
    sizeLabel: 'M',
    purchasePrice: 2800,
    notes: 'İskandinav desenli merinos yün triko; düz altlarla dengelenir.',
  },
  {
    id: 'seed_03_acik_mavi_oxford',
    filename: 'cat_03_acik_mavi_oxford.png',
    name: 'Açık Mavi Oxford Gömlek',
    category: 'top_shirt',
    primaryColor: 'light_blue',
    pattern: 'textured',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'light',
    fit: 'regular',
    formality: 4,
    scenarios: ['work', 'theater', 'weekend', 'special'],
    sizeLabel: 'M',
    purchasePrice: 1850,
    notes: 'Düğmeli yakalı klasik Oxford dokuma; blazer ve triko altına uyumlu.',
  },
  {
    id: 'seed_04_lacivert_blazer',
    filename: 'cat_04_lacivert_blazer.png',
    name: 'Gece Laciverti Yün Blazer',
    category: 'outerwear_jacket',
    primaryColor: 'navy',
    pattern: 'solid',
    seasons: ['spring', 'autumn', 'winter'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 4,
    scenarios: ['work', 'theater', 'special'],
    sizeLabel: '48',
    purchasePrice: 6500,
    notes: 'Astarsız tek düğmeli hopsack yün ceket.',
  },
  {
    id: 'seed_05_camel_kaban',
    filename: 'cat_05_camel_kaban.png',
    name: 'Devetüyü Klasik Yün Kaban',
    category: 'outerwear_coat',
    primaryColor: 'camel',
    pattern: 'solid',
    seasons: ['autumn', 'winter'],
    fabricWeight: 'heavy',
    fit: 'regular',
    formality: 4,
    scenarios: ['work', 'theater', 'special', 'weekend'],
    sizeLabel: '48',
    purchasePrice: 8900,
    notes: 'Diz üstü klasik palto; tüm kışlık kombinlerin 5. dış katmanı.',
  },
  {
    id: 'seed_06_zeytin_overshirt',
    filename: 'cat_06_zeytin_overshirt.png',
    name: 'Zeytin Yeşili Twill Overshirt',
    category: 'outerwear_jacket',
    primaryColor: 'olive',
    pattern: 'solid',
    seasons: ['spring', 'autumn'],
    fabricWeight: 'medium',
    fit: 'relaxed',
    formality: 2,
    scenarios: ['weekend', 'work'],
    sizeLabel: 'M',
    purchasePrice: 2400,
    notes: 'Çift göğüs cepli pamuklu twill ceket-gömlek.',
  },
  {
    id: 'seed_07_tas_chino',
    filename: 'cat_07_tas_chino.png',
    name: 'Taş Bej Chino Pantolon',
    category: 'bottom_trousers',
    primaryColor: 'beige',
    pattern: 'solid',
    seasons: ['spring', 'summer', 'autumn'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 3,
    scenarios: ['work', 'weekend', 'theater'],
    sizeLabel: '32/32',
    purchasePrice: 1900,
    notes: 'Koyu üst ve kahve süet ayakkabılarla yüksek uyum sağlar.',
  },
  {
    id: 'seed_08_indigo_jean',
    filename: 'cat_08_indigo_jean.png',
    name: 'Koyu İndigo Selvedge Jean',
    category: 'bottom_denim',
    primaryColor: 'indigo',
    pattern: 'solid',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 2,
    scenarios: ['weekend', 'theater'],
    sizeLabel: '32/32',
    purchasePrice: 2600,
    notes: 'Temiz koyu yıkama düz kesim denim.',
  },
  {
    id: 'seed_09_antrasit_pantolon',
    filename: 'cat_09_antrasit_pantolon.png',
    name: 'Antrasit Yün Kumaş Pantolon',
    category: 'bottom_trousers',
    primaryColor: 'charcoal',
    pattern: 'solid',
    seasons: ['spring', 'autumn', 'winter'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 5,
    scenarios: ['work', 'theater', 'special'],
    sizeLabel: '48',
    purchasePrice: 3200,
    notes: 'Ütü çizgili klasik kesim yün pantolon.',
  },
  {
    id: 'seed_10_kahve_loafer',
    filename: 'cat_10_kahve_loafer.png',
    name: 'Kahve Süet Penny Loafer',
    category: 'footwear',
    primaryColor: 'brown',
    pattern: 'solid',
    seasons: ['spring', 'summer', 'autumn'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 4,
    scenarios: ['work', 'theater', 'special', 'weekend'],
    sizeLabel: '42',
    purchasePrice: 4200,
    notes: 'Koyu çikolata süet; chino ve kumaş pantolonla çok yönlü.',
  },
  {
    id: 'seed_11_beyaz_sneaker',
    filename: 'cat_11_beyaz_sneaker.png',
    name: 'Beyaz Minimalist Deri Sneaker',
    category: 'footwear',
    primaryColor: 'white',
    pattern: 'solid',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 2,
    scenarios: ['weekend', 'work'],
    sizeLabel: '42',
    purchasePrice: 3400,
    notes: 'Logosuz sade deri sneaker; smart-casual ve hafta sonu uyumlu.',
  },
  {
    id: 'seed_12_kahve_kemer',
    filename: 'cat_12_kahve_kemer.png',
    name: 'Kahve Deri Kemer',
    category: 'accessory',
    primaryColor: 'brown',
    pattern: 'solid',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    fabricWeight: 'medium',
    fit: 'regular',
    formality: 4,
    scenarios: ['work', 'theater', 'special', 'weekend'],
    sizeLabel: '95 cm',
    purchasePrice: 1200,
    notes: 'Fırçalanmış gümüş tokalı düz dana derisi kemer.',
  },
];

function measureBlobAspectRatio(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(0.75);
      return;
    }
    let url: string;
    try {
      url = URL.createObjectURL(blob);
    } catch {
      resolve(0.75);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.75;
      URL.revokeObjectURL(url);
      resolve(ratio);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0.75);
    };
    img.src = url;
  });
}

async function fetchCatalogBlob(filename: string): Promise<Blob> {
  const baseUrl = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '');
  const response = await fetch(`${baseUrl}/catalog/${filename}`);
  if (!response.ok) {
    throw new Error(`Örnek katalog görseli yüklenemedi: ${filename} (${response.status})`);
  }
  return response.blob();
}

export async function reseedCatalog(
  uow: WardrobeUnitOfWork,
  fetchBlob: (filename: string) => Promise<Blob> = fetchCatalogBlob,
): Promise<Garment[]> {
  const baseTime = Date.now() - SEED_CATALOG_ITEMS.length * 60_000;
  const blobsToSave: BlobRecord[] = [];
  const garmentsToSave: Garment[] = [];

  for (let i = 0; i < SEED_CATALOG_ITEMS.length; i += 1) {
    const spec = SEED_CATALOG_ITEMS[i];
    const blob = await fetchBlob(spec.filename);
    const aspectRatio = await measureBlobAspectRatio(blob);
    const blobId = `blob_${spec.id}`;
    const createdAt = new Date(baseTime + i * 60_000).toISOString();

    blobsToSave.push({
      id: blobId,
      mimeType: blob.type || 'image/png',
      sizeBytes: blob.size,
      data: blob,
      createdAt,
    });

    garmentsToSave.push(
      createGarment(
        {
          id: spec.id,
          name: spec.name,
          category: spec.category,
          primaryColor: spec.primaryColor,
          primaryColorHex: COLOR_PALETTE[spec.primaryColor].hex,
          secondaryColor: spec.secondaryColor,
          pattern: spec.pattern,
          seasons: spec.seasons,
          fabricWeight: spec.fabricWeight,
          fit: spec.fit,
          formality: spec.formality,
          scenarios: spec.scenarios,
          brand: spec.brand,
          sizeLabel: spec.sizeLabel,
          purchasePrice: spec.purchasePrice,
          notes: spec.notes,
          originalImageBlobId: blobId,
          processedImageBlobId: blobId,
          aspectRatio,
          isSeedCatalog: true,
          createdAt,
        },
        createdAt,
      ),
    );
  }

  await uow.blobs.putMany(blobsToSave);
  await uow.garments.putMany(garmentsToSave);
  await uow.meta.delete(SEED_CATALOG_DISMISSED_KEY);
  return garmentsToSave;
}

export async function seedCatalogIfNeeded(
  uow: WardrobeUnitOfWork,
  fetchBlob: (filename: string) => Promise<Blob> = fetchCatalogBlob,
): Promise<boolean> {
  const dismissed = await uow.meta.get(SEED_CATALOG_DISMISSED_KEY);
  if (dismissed === 'true') return false;

  const existing = await uow.garments.getAll();
  if (existing.length > 0) return false;

  await reseedCatalog(uow, fetchBlob);
  return true;
}

export async function removeSeedCatalog(uow: WardrobeUnitOfWork): Promise<number> {
  const all = await uow.garments.getAll();
  const seedItems = all.filter((g) => g.isSeedCatalog);
  const seedIds = seedItems.map((g) => g.id);

  // Collect blob IDs referenced only by seed items
  const retainedBlobIds = new Set<string>();
  for (const g of all) {
    if (!g.isSeedCatalog) {
      retainedBlobIds.add(g.originalImageBlobId);
      retainedBlobIds.add(g.processedImageBlobId);
      if (g.alphaMaskBlobId) retainedBlobIds.add(g.alphaMaskBlobId);
    }
  }

  const blobIdsToDelete = new Set<string>();
  for (const g of seedItems) {
    if (!retainedBlobIds.has(g.originalImageBlobId)) blobIdsToDelete.add(g.originalImageBlobId);
    if (!retainedBlobIds.has(g.processedImageBlobId)) blobIdsToDelete.add(g.processedImageBlobId);
    if (g.alphaMaskBlobId && !retainedBlobIds.has(g.alphaMaskBlobId)) {
      blobIdsToDelete.add(g.alphaMaskBlobId);
    }
  }

  await uow.garments.deleteMany(seedIds);
  await uow.blobs.deleteMany(Array.from(blobIdsToDelete));
  await uow.meta.set(SEED_CATALOG_DISMISSED_KEY, 'true');
  return seedIds.length;
}
