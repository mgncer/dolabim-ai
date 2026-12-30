import { create } from 'zustand';
import type { NeedItem, StorageSummary } from '../../core/domain/analytics.ts';
import type { BackupImportMode, BackupManifest } from '../../core/domain/backup.ts';
import {
  createGarment,
  type ArchiveReason,
  type CreateGarmentInput,
  type CropBox,
  type Garment,
  type GarmentColorKey,
  type LifecycleStatus,
  type ScenarioTag,
  type SeasonTag,
} from '../../core/domain/garment.ts';
import type { Outfit } from '../../core/domain/outfit.ts';
import {
  createDefaultUserProfile,
  type RecommendationFeedback,
  type UserStyleProfile,
} from '../../core/domain/profile.ts';
import type { WearLog } from '../../core/domain/wearLog.ts';
import type { BackupExportResult, BackupImportSummary } from '../../core/ports/backupPort.ts';
import type { BlobRecord } from '../../core/ports/repositories.ts';
import {
  applyCullingDecision as applyCullingDecisionToGarment,
  type CullingDecision,
} from '../../core/services/cullingEngine.ts';
import { createNeedItem, type SaveNeedInput } from '../../core/services/gapAnalyzer.ts';
import {
  INITIAL_WARDROBE_FILTER,
  type WardrobeFilterState,
} from '../../core/services/wardrobeFilter.ts';
import {
  checkWearLogDuplicate,
  createWearLogEntry,
  getLocalDateString,
} from '../../core/services/wearLogRules.ts';
import {
  isWetWeather,
  TURKEY_CITY_PRESETS,
  type DailyWeatherHistoryEntry,
  type DailyWeatherSnapshot,
} from '../../core/services/weatherRules.ts';
import {
  createManualWeatherSnapshot,
  fetchOpenMeteoDailyWeather,
  requestBrowserCoordinates,
  resolveNearestCityLabel,
  type WeatherLocationSelection,
} from '../../adapters/weather/openMeteoAdapter.ts';
import { BlobUrlCache } from '../../adapters/storage/blobUrlCache.ts';
import {
  removeSeedCatalog,
  reseedCatalog,
  SEED_CATALOG_DISMISSED_KEY,
  seedCatalogIfNeeded,
} from '../../adapters/storage/catalogSeeder.ts';
import { createDolabimDb } from '../../adapters/storage/db.ts';
import { createIndexedDbRepositories } from '../../adapters/storage/indexedDbRepos.ts';
import type { BackupPort } from '../../core/ports/backupPort.ts';

const META_WEATHER_SNAPSHOT = 'weather.snapshot.v1';
const META_WEATHER_LOCATION = 'weather.location.v1';
const META_WEATHER_HISTORY = 'weather.history.v1';
const META_LAUNDRY_LAST_WASHED = 'laundry.lastWashed.v1';
const META_ONBOARDING_DISMISSED = 'onboarding.dismissed.v1';
const META_LAST_BACKUP_AT = 'backup.lastExportedAt.v1';

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const db = createDolabimDb();
export const uow = createIndexedDbRepositories(db);
export const blobUrlCache = new BlobUrlCache(uow.blobs);

let backupAdapterPromise: Promise<BackupPort> | null = null;
async function getBackupAdapter(): Promise<BackupPort> {
  if (!backupAdapterPromise) {
    backupAdapterPromise = import('../../adapters/storage/zipBackupAdapter.ts').then((m) =>
      m.createZipBackupAdapter(uow),
    );
  }
  return backupAdapterPromise;
}

export interface AddGarmentBundle {
  input: Omit<CreateGarmentInput, 'originalImageBlobId' | 'processedImageBlobId'>;
  originalBlob: Blob;
  processedBlob: Blob;
  alphaMaskBlob?: Blob;
}

export interface SaveGarmentCutoutInput {
  processedBlob: Blob;
  alphaMaskBlob: Blob;
  rotationDeg: number;
  cropBox: CropBox;
  aspectRatio: number;
  primaryColor?: GarmentColorKey;
  primaryColorHex?: string;
}

export interface SaveOutfitInput {
  outfit: Omit<Outfit, 'createdAt' | 'updatedAt'> & { createdAt?: string };
  previewBlob?: Blob;
}

export interface LogWearInput {
  id?: string;
  date: string;
  scenario: ScenarioTag;
  outfitId?: string;
  garmentIds: readonly string[];
  notes?: string;
}

export interface LogWearResult {
  ok: boolean;
  duplicate?: boolean;
  conflictingLog?: WearLog;
  savedLog?: WearLog;
  message?: string;
}

export interface StudioDraftPayload {
  garmentIds: string[];
  scenario: ScenarioTag;
  season: SeasonTag;
  explanation?: string;
}

export interface RecordFeedbackInput {
  garmentIdsSignature: string;
  scenario: ScenarioTag;
  vote: 'like' | 'dislike';
  reasonTag?: 'color' | 'fit' | 'formality' | 'season';
}

const EMPTY_SUMMARY: StorageSummary = {
  garmentCount: 0,
  activeCount: 0,
  archivedCount: 0,
  outfitCount: 0,
  wearLogCount: 0,
  blobCount: 0,
  totalBlobBytes: 0,
};

interface WardrobeStoreState {
  initialized: boolean;
  loading: boolean;
  error: string | null;
  garments: Garment[];
  outfits: Outfit[];
  wearLogs: WearLog[];
  profile: UserStyleProfile;
  feedback: RecommendationFeedback[];
  needs: NeedItem[];
  studioDraft: StudioDraftPayload | null;
  storageSummary: StorageSummary;
  filter: WardrobeFilterState;
  notice: string | null;

  weatherSnapshot: DailyWeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  weatherHistoryByDate: Record<string, DailyWeatherHistoryEntry>;
  lastWashedByGarmentId: Record<string, string>;
  onboardingDismissed: boolean;
  lastBackupAt: string | null;

  initialize: () => Promise<void>;
  refresh: () => Promise<void>;
  setFilter: (partial: Partial<WardrobeFilterState>) => void;
  resetFilters: () => void;
  clearNotice: () => void;
  clearError: () => void;

  fetchWeatherForCity: (cityId: string) => Promise<void>;
  fetchWeatherFromGps: () => Promise<void>;
  setManualWeather: (input: {
    locationLabel: string;
    temperatureC: number;
    isRainy: boolean;
  }) => Promise<void>;
  clearWeather: () => Promise<void>;

  markGarmentWashed: (garmentId: string) => Promise<void>;
  moveGarmentToLaundry: (garmentId: string) => Promise<void>;
  setOnboardingDismissed: (dismissed: boolean) => Promise<void>;

  addGarmentBundles: (bundles: AddGarmentBundle[]) => Promise<Garment[]>;
  updateGarment: (garment: Garment) => Promise<void>;
  saveGarmentCutout: (id: string, payload: SaveGarmentCutoutInput) => Promise<void>;
  setLifecycleStatus: (id: string, status: LifecycleStatus, archiveReason?: ArchiveReason) => Promise<void>;
  applyCullingDecision: (id: string, decision: CullingDecision) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  deleteGarment: (id: string) => Promise<void>;

  saveOutfit: (input: SaveOutfitInput) => Promise<Outfit>;
  deleteOutfit: (id: string) => Promise<void>;
  toggleOutfitFavorite: (id: string) => Promise<void>;
  setStudioDraft: (draft: StudioDraftPayload | null) => void;

  logWear: (input: LogWearInput) => Promise<LogWearResult>;
  deleteWearLog: (id: string) => Promise<void>;
  updateCullingThresholds: (minWeeksInSeason: number, maxWearsToFlag: number) => Promise<void>;

  updateProfile: (profile: UserStyleProfile) => Promise<void>;
  recordFeedback: (input: RecordFeedbackInput) => Promise<void>;
  removeFeedback: (id: string) => Promise<void>;
  saveNeed: (input: SaveNeedInput) => Promise<NeedItem>;
  deleteNeed: (id: string) => Promise<void>;

  exportBackup: () => Promise<BackupExportResult>;
  inspectBackup: (file: File) => Promise<{ valid: boolean; errors: string[]; manifest?: BackupManifest }>;
  importBackup: (file: File, mode: BackupImportMode) => Promise<BackupImportSummary>;
  removeSeedItems: () => Promise<number>;
  reloadSeedItems: () => Promise<number>;
  resetAllData: () => Promise<void>;
}

function makeBlobId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const useWardrobeStore = create<WardrobeStoreState>((set, get) => ({
  initialized: false,
  loading: false,
  error: null,
  garments: [],
  outfits: [],
  wearLogs: [],
  profile: createDefaultUserProfile(),
  feedback: [],
  needs: [],
  studioDraft: null,
  storageSummary: EMPTY_SUMMARY,
  filter: { ...INITIAL_WARDROBE_FILTER },
  notice: null,

  weatherSnapshot: null,
  weatherLoading: false,
  weatherError: null,
  weatherHistoryByDate: {},
  lastWashedByGarmentId: {},
  onboardingDismissed: true, // initialized from DB to avoid flash before DB loads
  lastBackupAt: null,

  async initialize() {
    if (get().initialized || get().loading) return;
    set({ loading: true, error: null });
    try {
      const seeded = await seedCatalogIfNeeded(uow);
      const [
        garments,
        outfits,
        wearLogs,
        loadedProfile,
        feedback,
        needs,
        storageSummary,
        rawWeatherSnap,
        rawWeatherLoc,
        rawWeatherHistory,
        rawLastWashed,
        rawOnboarding,
        rawLastBackup,
      ] = await Promise.all([
        uow.garments.getAll(),
        uow.outfits.getAll(),
        uow.wearLogs.getAll(),
        uow.profile.get(),
        uow.feedback.getAll(),
        uow.needs.getAll(),
        uow.getStorageSummary(),
        uow.meta.get(META_WEATHER_SNAPSHOT),
        uow.meta.get(META_WEATHER_LOCATION),
        uow.meta.get(META_WEATHER_HISTORY),
        uow.meta.get(META_LAUNDRY_LAST_WASHED),
        uow.meta.get(META_ONBOARDING_DISMISSED),
        uow.meta.get(META_LAST_BACKUP_AT),
      ]);
      const profile = loadedProfile ?? createDefaultUserProfile();
      const cachedWeather = safeParseJson<DailyWeatherSnapshot | null>(rawWeatherSnap, null);
      const savedLocation = safeParseJson<WeatherLocationSelection | null>(rawWeatherLoc, null);
      const weatherHistoryByDate = safeParseJson<Record<string, DailyWeatherHistoryEntry>>(
        rawWeatherHistory,
        {},
      );
      const lastWashedByGarmentId = safeParseJson<Record<string, string>>(rawLastWashed, {});

      set({
        initialized: true,
        loading: false,
        garments,
        outfits: outfits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        wearLogs: wearLogs.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
        profile,
        feedback: feedback.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        needs: needs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        storageSummary,
        weatherSnapshot: cachedWeather,
        weatherHistoryByDate,
        lastWashedByGarmentId,
        onboardingDismissed: rawOnboarding === 'true',
        lastBackupAt: rawLastBackup ?? null,
        notice: seeded ? '12 parçalık başlangıç erkek gardırop kataloğu yüklendi.' : null,
      });

      // Refresh today's weather silently in background (uses saved location or İstanbul preset — never auto-prompts GPS!)
      const todayStr = getLocalDateString();
      const isFreshToday = cachedWeather && cachedWeather.date === todayStr;
      if (!isFreshToday && typeof navigator !== 'undefined' && navigator.onLine !== false) {
        if (savedLocation && savedLocation.source !== 'manual') {
          void fetchOpenMeteoDailyWeather(savedLocation)
            .then(async (snap) => {
              const nextHistory = {
                ...get().weatherHistoryByDate,
                [snap.date]: {
                  tempC: snap.apparentTemperatureC,
                  isRainy: isWetWeather(snap),
                },
              };
              await Promise.all([
                uow.meta.set(META_WEATHER_SNAPSHOT, JSON.stringify(snap)),
                uow.meta.set(META_WEATHER_HISTORY, JSON.stringify(nextHistory)),
              ]);
              set({ weatherSnapshot: snap, weatherHistoryByDate: nextHistory, weatherError: null });
            })
            .catch(() => {
              // Offline or blocked; keep cached snapshot silently
            });
        } else if (!cachedWeather) {
          void get().fetchWeatherForCity('istanbul');
        }
      }
    } catch (err) {
      set({
        initialized: true,
        loading: false,
        error: err instanceof Error ? err.message : 'Gardırop verileri yüklenemedi.',
      });
    }
  },

  async refresh() {
    const [garments, outfits, wearLogs, loadedProfile, feedback, needs, storageSummary] = await Promise.all([
      uow.garments.getAll(),
      uow.outfits.getAll(),
      uow.wearLogs.getAll(),
      uow.profile.get(),
      uow.feedback.getAll(),
      uow.needs.getAll(),
      uow.getStorageSummary(),
    ]);
    set({
      garments,
      outfits: outfits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      wearLogs: wearLogs.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      profile: loadedProfile ?? createDefaultUserProfile(),
      feedback: feedback.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      needs: needs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      storageSummary,
    });
  },

  setFilter(partial) {
    set((state) => ({ filter: { ...state.filter, ...partial } }));
  },

  resetFilters() {
    set({ filter: { ...INITIAL_WARDROBE_FILTER } });
  },

  clearNotice() {
    set({ notice: null });
  },

  clearError() {
    set({ error: null });
  },

  async addGarmentBundles(bundles) {
    if (bundles.length === 0) return [];
    const now = new Date();
    const blobRecords: BlobRecord[] = [];
    const garmentsToSave: Garment[] = [];

    for (let i = 0; i < bundles.length; i += 1) {
      const bundle = bundles[i];
      const createdAt = new Date(now.getTime() + i).toISOString();
      const origBlobId = makeBlobId('orig');
      const procBlobId = makeBlobId('proc');

      blobRecords.push({
        id: origBlobId,
        mimeType: bundle.originalBlob.type || 'image/jpeg',
        sizeBytes: bundle.originalBlob.size,
        data: bundle.originalBlob,
        createdAt,
      });
      blobRecords.push({
        id: procBlobId,
        mimeType: bundle.processedBlob.type || 'image/png',
        sizeBytes: bundle.processedBlob.size,
        data: bundle.processedBlob,
        createdAt,
      });

      let alphaMaskBlobId: string | undefined;
      if (bundle.alphaMaskBlob) {
        alphaMaskBlobId = makeBlobId('mask');
        blobRecords.push({
          id: alphaMaskBlobId,
          mimeType: bundle.alphaMaskBlob.type || 'image/png',
          sizeBytes: bundle.alphaMaskBlob.size,
          data: bundle.alphaMaskBlob,
          createdAt,
        });
      }

      garmentsToSave.push(
        createGarment(
          {
            ...bundle.input,
            originalImageBlobId: origBlobId,
            processedImageBlobId: procBlobId,
            alphaMaskBlobId,
            createdAt,
          },
          createdAt,
        ),
      );
    }

    await uow.blobs.putMany(blobRecords);
    await uow.garments.putMany(garmentsToSave);
    await get().refresh();
    set({
      notice:
        garmentsToSave.length === 1
          ? `"${garmentsToSave[0].name}" dolabına eklendi.`
          : `${garmentsToSave.length} yeni parça dolabına eklendi.`,
    });
    return garmentsToSave;
  },

  async updateGarment(garment) {
    const updated: Garment = {
      ...garment,
      updatedAt: new Date().toISOString(),
    };
    await uow.garments.put(updated);
    await get().refresh();
    set({ notice: `"${updated.name}" güncellendi.` });
  },

  async saveGarmentCutout(id, payload) {
    const current = get().garments.find((g) => g.id === id);
    if (!current) return;

    const nowIso = new Date().toISOString();
    const newProcId = makeBlobId('proc');
    const newMaskId = makeBlobId('mask');

    await uow.blobs.putMany([
      {
        id: newProcId,
        mimeType: payload.processedBlob.type || 'image/png',
        sizeBytes: payload.processedBlob.size,
        data: payload.processedBlob,
        createdAt: nowIso,
      },
      {
        id: newMaskId,
        mimeType: payload.alphaMaskBlob.type || 'image/png',
        sizeBytes: payload.alphaMaskBlob.size,
        data: payload.alphaMaskBlob,
        createdAt: nowIso,
      },
    ]);

    const updated: Garment = {
      ...current,
      // originalImageBlobId is NEVER overwritten
      processedImageBlobId: newProcId,
      alphaMaskBlobId: newMaskId,
      rotationDeg: payload.rotationDeg,
      cropBox: payload.cropBox,
      aspectRatio: payload.aspectRatio,
      primaryColor: payload.primaryColor ?? current.primaryColor,
      primaryColorHex: payload.primaryColorHex ?? current.primaryColorHex,
      updatedAt: nowIso,
    };

    await uow.garments.put(updated);

    // Clean up obsolete processed/mask blobs that are no longer referenced anywhere
    const all = await uow.garments.getAll();
    const stillUsed = new Set<string>();
    for (const g of all) {
      stillUsed.add(g.originalImageBlobId);
      stillUsed.add(g.processedImageBlobId);
      if (g.alphaMaskBlobId) stillUsed.add(g.alphaMaskBlobId);
    }
    const staleIds: string[] = [];
    for (const candidate of [current.processedImageBlobId, current.alphaMaskBlobId]) {
      if (candidate && !stillUsed.has(candidate)) {
        staleIds.push(candidate);
      }
    }
    if (staleIds.length > 0) {
      await uow.blobs.deleteMany(staleIds);
    }

    await get().refresh();
    for (const staleId of staleIds) {
      blobUrlCache.invalidate(staleId);
    }
    set({ notice: `"${updated.name}" şeffaf kesimi kaydedildi (orijinal korundu).` });
  },

  async setLifecycleStatus(id, status, archiveReason) {
    const current = get().garments.find((g) => g.id === id);
    if (!current) return;
    const nowIso = new Date().toISOString();
    const updated: Garment = {
      ...current,
      lifecycleStatus: status,
      archiveReason: status === 'archived' ? archiveReason ?? 'seasonal_store' : undefined,
      cullTrialStartedAt: status === 'try_30_days' ? nowIso : current.cullTrialStartedAt,
      updatedAt: nowIso,
    };
    await uow.garments.put(updated);
    await get().refresh();
    const msg =
      status === 'archived'
        ? `"${updated.name}" arşive taşındı (geri alınabilir).`
        : status === 'active'
          ? `"${updated.name}" aktif dolaba geri alındı.`
          : `"${updated.name}" durumu güncellendi.`;
    set({ notice: msg });
  },

  async toggleFavorite(id) {
    const current = get().garments.find((g) => g.id === id);
    if (!current) return;
    const updated: Garment = {
      ...current,
      isFavorite: !current.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    await uow.garments.put(updated);
    await get().refresh();
  },

  async deleteGarment(id) {
    const current = get().garments.find((g) => g.id === id);
    if (!current) return;

    const all = get().garments;
    const otherBlobIds = new Set<string>();
    for (const g of all) {
      if (g.id === id) continue;
      otherBlobIds.add(g.originalImageBlobId);
      otherBlobIds.add(g.processedImageBlobId);
      if (g.alphaMaskBlobId) otherBlobIds.add(g.alphaMaskBlobId);
    }

    const blobIdsToDelete: string[] = [];
    for (const blobId of [current.originalImageBlobId, current.processedImageBlobId, current.alphaMaskBlobId]) {
      if (blobId && !otherBlobIds.has(blobId)) {
        blobIdsToDelete.push(blobId);
        blobUrlCache.invalidate(blobId);
      }
    }

    await uow.garments.delete(id);
    await uow.blobs.deleteMany(blobIdsToDelete);
    await get().refresh();
    set({ notice: `"${current.name}" kalıcı olarak silindi.` });
  },

  async applyCullingDecision(id, decision) {
    const current = get().garments.find((g) => g.id === id);
    if (!current) return;
    const updated = applyCullingDecisionToGarment(current, decision);
    await uow.garments.put(updated);
    await get().refresh();
    const msg =
      decision === 'keep'
        ? `"${updated.name}" aktif dolapta tutuldu.`
        : decision === 'try_30_days'
          ? `"${updated.name}" 30 gün denemeye alındı.`
          : decision === 'donate'
            ? `"${updated.name}" Bağışla notuyla arşive taşındı (geri alınabilir).`
            : `"${updated.name}" Sat notuyla arşive taşındı (geri alınabilir).`;
    set({ notice: msg });
  },

  async saveOutfit({ outfit, previewBlob }) {
    const nowIso = new Date().toISOString();
    const initialExisting = get().outfits.find((o) => o.id === outfit.id);
    let previewBlobId = outfit.previewBlobId ?? initialExisting?.previewBlobId;
    let oldPreviewToRemove: string | undefined;

    if (previewBlob) {
      const nextPreviewId = makeBlobId('outfit_prev');
      await uow.blobs.put({
        id: nextPreviewId,
        mimeType: previewBlob.type || 'image/png',
        sizeBytes: previewBlob.size,
        data: previewBlob,
        createdAt: nowIso,
      });
      const latestExisting = await uow.outfits.getById(outfit.id);
      const prevId = latestExisting?.previewBlobId ?? previewBlobId;
      if (prevId && prevId !== nextPreviewId) {
        oldPreviewToRemove = prevId;
      }
      previewBlobId = nextPreviewId;
    }

    const latestForMeta = await uow.outfits.getById(outfit.id);
    const saved: Outfit = {
      ...outfit,
      previewBlobId,
      createdAt: outfit.createdAt ?? latestForMeta?.createdAt ?? initialExisting?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    await uow.outfits.put(saved);
    if (oldPreviewToRemove) {
      await uow.blobs.delete(oldPreviewToRemove);
    }
    await get().refresh();
    if (oldPreviewToRemove) {
      blobUrlCache.invalidate(oldPreviewToRemove);
    }
    set({
      notice: latestForMeta
        ? `"${saved.name}" kombini güncellendi.`
        : `"${saved.name}" kombini kaydedildi.`,
    });
    return saved;
  },

  async deleteOutfit(id) {
    const current = get().outfits.find((o) => o.id === id);
    if (!current) return;
    await uow.outfits.delete(id);
    if (current.previewBlobId) {
      await uow.blobs.delete(current.previewBlobId);
    }
    await get().refresh();
    if (current.previewBlobId) {
      blobUrlCache.invalidate(current.previewBlobId);
    }
    set({ notice: `"${current.name}" kombini silindi.` });
  },

  async toggleOutfitFavorite(id) {
    const current = get().outfits.find((o) => o.id === id);
    if (!current) return;
    const updated: Outfit = {
      ...current,
      isFavorite: !current.isFavorite,
      updatedAt: new Date().toISOString(),
    };
    await uow.outfits.put(updated);
    await get().refresh();
  },

  setStudioDraft(draft) {
    set({ studioDraft: draft });
  },

  async logWear(input) {
    try {
      const existingLogs = await uow.wearLogs.getAll();
      const existingEntry = input.id ? existingLogs.find((l) => l.id === input.id) : undefined;
      const dup = checkWearLogDuplicate(
        existingLogs,
        input.date,
        input.scenario,
        input.garmentIds,
        input.id,
      );
      if (dup.isDuplicate) {
        return {
          ok: false,
          duplicate: true,
          conflictingLog: dup.conflictingLog,
          message: dup.message,
        };
      }

      const entry = createWearLogEntry({
        id: input.id,
        date: input.date,
        scenario: input.scenario,
        outfitId: input.outfitId,
        garmentIds: input.garmentIds,
        notes: input.notes,
        nowIso: existingEntry?.createdAt,
      });
      await uow.wearLogs.put(entry);

      const snap = get().weatherSnapshot;
      if (snap && snap.date === input.date) {
        const nextHistory = {
          ...get().weatherHistoryByDate,
          [input.date]: {
            tempC: snap.apparentTemperatureC,
            isRainy: isWetWeather(snap),
          },
        };
        await uow.meta.set(META_WEATHER_HISTORY, JSON.stringify(nextHistory));
        set({ weatherHistoryByDate: nextHistory });
      }

      await get().refresh();
      set({
        notice: input.id
          ? 'Giyim kaydı güncellendi.'
          : 'Giyim kaydı eklendi.',
      });
      return { ok: true, savedLog: entry };
    } catch (err) {
      if (err instanceof Error && err.name === 'ConstraintError') {
        const latestLogs = await uow.wearLogs.getAll();
        const dup = checkWearLogDuplicate(
          latestLogs,
          input.date,
          input.scenario,
          input.garmentIds,
          input.id,
        );
        return {
          ok: false,
          duplicate: true,
          conflictingLog: dup.conflictingLog,
          message:
            dup.message ??
            'Bu kombini bu tarihte ve senaryoda zaten kaydettiniz. Mevcut kaydı düzenleyebilirsiniz.',
        };
      }
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Giyim kaydı kaydedilemedi.',
      };
    }
  },

  async deleteWearLog(id) {
    await uow.wearLogs.delete(id);
    await get().refresh();
    set({ notice: 'Giyim kaydı silindi.' });
  },

  async fetchWeatherForCity(cityId) {
    const preset = TURKEY_CITY_PRESETS.find((c) => c.id === cityId) ?? TURKEY_CITY_PRESETS[0];
    const selection: WeatherLocationSelection = {
      label: preset.label,
      latitude: preset.latitude,
      longitude: preset.longitude,
      source: 'city',
    };
    set({ weatherLoading: true, weatherError: null });
    try {
      const snap = await fetchOpenMeteoDailyWeather(selection);
      const nextHistory = {
        ...get().weatherHistoryByDate,
        [snap.date]: {
          tempC: snap.apparentTemperatureC,
          isRainy: isWetWeather(snap),
        },
      };
      await Promise.all([
        uow.meta.set(META_WEATHER_LOCATION, JSON.stringify(selection)),
        uow.meta.set(META_WEATHER_SNAPSHOT, JSON.stringify(snap)),
        uow.meta.set(META_WEATHER_HISTORY, JSON.stringify(nextHistory)),
      ]);
      set({
        weatherSnapshot: snap,
        weatherHistoryByDate: nextHistory,
        weatherLoading: false,
        weatherError: null,
      });
    } catch (err) {
      set({
        weatherLoading: false,
        weatherError:
          err instanceof Error
            ? err.message
            : 'Hava durumu alınamadı. Çevrimdışıysanız manuel sıcaklık girebilirsiniz.',
      });
    }
  },

  async fetchWeatherFromGps() {
    set({ weatherLoading: true, weatherError: null });
    try {
      const coords = await requestBrowserCoordinates();
      const label = resolveNearestCityLabel(coords.latitude, coords.longitude);
      const selection: WeatherLocationSelection = {
        label,
        latitude: coords.latitude,
        longitude: coords.longitude,
        source: 'gps',
      };
      const snap = await fetchOpenMeteoDailyWeather(selection);
      const nextHistory = {
        ...get().weatherHistoryByDate,
        [snap.date]: {
          tempC: snap.apparentTemperatureC,
          isRainy: isWetWeather(snap),
        },
      };
      await Promise.all([
        uow.meta.set(META_WEATHER_LOCATION, JSON.stringify(selection)),
        uow.meta.set(META_WEATHER_SNAPSHOT, JSON.stringify(snap)),
        uow.meta.set(META_WEATHER_HISTORY, JSON.stringify(nextHistory)),
      ]);
      set({
        weatherSnapshot: snap,
        weatherHistoryByDate: nextHistory,
        weatherLoading: false,
        weatherError: null,
        notice: `${snap.locationLabel} hava durumu güncellendi (${Math.round(snap.temperatureC)}°C).`,
      });
    } catch (err) {
      set({
        weatherLoading: false,
        weatherError:
          err instanceof Error ? err.message : 'Konum üzerinden hava durumu alınamadı.',
      });
    }
  },

  async setManualWeather(input) {
    const snap = createManualWeatherSnapshot(input);
    const nextHistory = {
      ...get().weatherHistoryByDate,
      [snap.date]: {
        tempC: snap.apparentTemperatureC,
        isRainy: isWetWeather(snap),
      },
    };
    await Promise.all([
      uow.meta.set(
        META_WEATHER_LOCATION,
        JSON.stringify({
          label: snap.locationLabel,
          latitude: snap.latitude,
          longitude: snap.longitude,
          source: 'manual',
        } satisfies WeatherLocationSelection),
      ),
      uow.meta.set(META_WEATHER_SNAPSHOT, JSON.stringify(snap)),
      uow.meta.set(META_WEATHER_HISTORY, JSON.stringify(nextHistory)),
    ]);
    set({
      weatherSnapshot: snap,
      weatherHistoryByDate: nextHistory,
      weatherError: null,
      notice: `Hava durumu ${snap.locationLabel} (${snap.temperatureC}°C) olarak ayarlandı.`,
    });
  },

  async clearWeather() {
    await Promise.all([
      uow.meta.delete(META_WEATHER_SNAPSHOT),
      uow.meta.delete(META_WEATHER_LOCATION),
    ]);
    set({ weatherSnapshot: null, weatherError: null });
  },

  async markGarmentWashed(garmentId) {
    const current = get().garments.find((g) => g.id === garmentId);
    const nowIso = new Date().toISOString();
    const nextWashed = { ...get().lastWashedByGarmentId, [garmentId]: nowIso };
    await uow.meta.set(META_LAUNDRY_LAST_WASHED, JSON.stringify(nextWashed));
    if (current && current.condition === 'laundry') {
      await uow.garments.put({
        ...current,
        condition: 'good',
        updatedAt: nowIso,
      });
      await get().refresh();
    }
    set({
      lastWashedByGarmentId: nextWashed,
      notice: current
        ? `"${current.name}" temizlendi olarak işaretlendi.`
        : 'Parça temizlendi olarak işaretlendi.',
    });
  },

  async moveGarmentToLaundry(garmentId) {
    const current = get().garments.find((g) => g.id === garmentId);
    if (!current) return;
    await uow.garments.put({
      ...current,
      condition: 'laundry',
      updatedAt: new Date().toISOString(),
    });
    await get().refresh();
    set({
      notice: `"${current.name}" kirli sepetine alındı; temizlenene kadar önerilerde kullanılmaz.`,
    });
  },

  async setOnboardingDismissed(dismissed) {
    if (dismissed) {
      await uow.meta.set(META_ONBOARDING_DISMISSED, 'true');
    } else {
      await uow.meta.delete(META_ONBOARDING_DISMISSED);
    }
    set({ onboardingDismissed: dismissed });
  },

  async updateCullingThresholds(minWeeksInSeason, maxWearsToFlag) {
    const nextProfile: UserStyleProfile = {
      ...get().profile,
      cullingThresholds: {
        minWeeksInSeason: Math.max(1, Math.min(52, Math.round(minWeeksInSeason))),
        maxWearsToFlag: Math.max(0, Math.min(20, Math.round(maxWearsToFlag))),
      },
      updatedAt: new Date().toISOString(),
    };
    await uow.profile.put(nextProfile);
    await get().refresh();
    set({ notice: 'Sadeleştirme eşikleri güncellendi.' });
  },

  async updateProfile(profile) {
    const nextProfile: UserStyleProfile = {
      ...profile,
      id: 'default',
      updatedAt: new Date().toISOString(),
    };
    await uow.profile.put(nextProfile);
    await get().refresh();
    set({ notice: 'Kişisel stil ve vücut profiliniz kaydedildi.' });
  },

  async recordFeedback(input) {
    const existing = get().feedback.find(
      (f) =>
        f.garmentIdsSignature === input.garmentIdsSignature &&
        f.scenario === input.scenario,
    );
    const record: RecommendationFeedback = {
      id: existing?.id ?? makeBlobId('fb'),
      garmentIdsSignature: input.garmentIdsSignature,
      scenario: input.scenario,
      vote: input.vote,
      reasonTag: input.vote === 'dislike' ? input.reasonTag : undefined,
      createdAt: new Date().toISOString(),
    };
    await uow.feedback.put(record);
    await get().refresh();
    set({
      notice:
        input.vote === 'like'
          ? 'Geri bildiriminiz kaydedildi; benzer kombinlere öncelik verilecek.'
          : 'Geri bildiriminiz kaydedildi; bu kombinin ağırlığı düşürüldü.',
    });
  },

  async removeFeedback(id) {
    await uow.feedback.delete(id);
    await get().refresh();
  },

  async saveNeed(input) {
    const existing = input.id ? get().needs.find((n) => n.id === input.id) : undefined;
    const item = createNeedItem({
      ...input,
      createdAt: existing?.createdAt ?? input.createdAt,
    });
    await uow.needs.put(item);
    await get().refresh();
    set({
      notice: existing
        ? `"${item.title}" ihtiyaç kaydı güncellendi.`
        : `"${item.title}" ihtiyaç listenize eklendi.`,
    });
    return item;
  },

  async deleteNeed(id) {
    const existing = get().needs.find((n) => n.id === id);
    await uow.needs.delete(id);
    await get().refresh();
    if (existing) {
      set({ notice: `"${existing.title}" ihtiyaç listesinden kaldırıldı.` });
    }
  },

  async exportBackup() {
    const adapter = await getBackupAdapter();
    const result = await adapter.exportBackup();
    const nowIso = new Date().toISOString();
    await uow.meta.set(META_LAST_BACKUP_AT, nowIso);
    set({ lastBackupAt: nowIso, notice: `Tam yedek hazırlandı: ${result.filename}` });
    return result;
  },

  async inspectBackup(file) {
    const adapter = await getBackupAdapter();
    return adapter.inspectBackup(file);
  },

  async importBackup(file, mode) {
    const adapter = await getBackupAdapter();
    const summary = await adapter.importBackup(file, mode);
    blobUrlCache.clear();
    await get().refresh();
    set({
      notice:
        mode === 'replace'
          ? `Yedek geri yüklendi: ${summary.garmentsImported} parça, ${summary.blobsImported} görsel.`
          : `Yedek birleştirildi: ${summary.garmentsImported} parça işlendi.`,
    });
    return summary;
  },

  async removeSeedItems() {
    const removed = await removeSeedCatalog(uow);
    blobUrlCache.clear();
    await get().refresh();
    set({ notice: `${removed} örnek katalog parçası kaldırıldı.` });
    return removed;
  },

  async reloadSeedItems() {
    const added = await reseedCatalog(uow);
    await get().refresh();
    set({ notice: `${added.length} parçalık örnek katalog yeniden yüklendi.` });
    return added.length;
  },

  async resetAllData() {
    blobUrlCache.clear();
    await uow.clearAll({ preserveMeta: false });
    await uow.meta.set(SEED_CATALOG_DISMISSED_KEY, 'true');
    await get().refresh();
    set({
      lastWashedByGarmentId: {},
      weatherHistoryByDate: {},
      lastBackupAt: null,
      notice: 'Tüm yerel veriler ve fotoğraflar temizlendi.',
    });
  },
}));
