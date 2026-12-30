import type { ScenarioTag, SeasonTag } from './garment.ts';

export interface OutfitLayer {
  layerId: string;
  garmentId: string;
  /** 1200x1600 sanal tuval üzerinde normalize merkez koordinat (0..1) */
  x: number;
  y: number;
  /** Kategori bazlı gerçekçi baz boyuta çarpan (varsayılan 1.0, aralık 0.4..2.2) */
  scale: number;
  rotationDeg: number;
  zIndex: number;
}

export interface Outfit {
  id: string;
  name: string;
  layers: OutfitLayer[];
  scenarios: ScenarioTag[];
  seasons: SeasonTag[];
  isFavorite: boolean;
  showSilhouetteGuide: boolean;
  previewBlobId?: string;
  sourceAdvisorExplanation?: string;
  createdAt: string;
  updatedAt: string;
}
