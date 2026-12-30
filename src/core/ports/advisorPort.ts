import type { Garment, ScenarioTag, SeasonTag } from '../domain/garment.ts';
import type { RecommendationFeedback, UserStyleProfile } from '../domain/profile.ts';
import type { WearLog } from '../domain/wearLog.ts';
import type { GarmentCleanlinessEstimate } from '../services/laundryEstimator.ts';
import type { DailyWeatherSnapshot } from '../services/weatherRules.ts';

export interface StyleRecommendationRequest {
  garments: readonly Garment[];
  profile: UserStyleProfile;
  wearLogs: readonly WearLog[];
  feedback: readonly RecommendationFeedback[];
  scenario: ScenarioTag;
  season: SeasonTag;
  /** Günlük canlı veya seçili konum hava durumu (varsa katman/ayakkabı/kumaş puanlamasına dahil edilir) */
  weather?: DailyWeatherSnapshot | null;
  /** Parça bazlı kirlilik/yıkama tahmin haritası (varsa yıkanması gereken parçalar geri plana alınır) */
  cleanlinessByGarmentId?: Readonly<Record<string, GarmentCleanlinessEstimate>>;
  /** Kullanıcının özellikle dahil etmek istediği odak parça ID'si (isteğe bağlı) */
  pinnedGarmentId?: string;
  /** Üretilecek azami kombin önerisi sayısı (varsayılan 4) */
  limit?: number;
  now?: Date;
}

export interface StyleScoreBreakdown {
  colorHarmony: number;      // 0..30
  patternBalance: number;    // 0..15
  seasonLayering: number;    // 0..20
  scenarioFormality: number; // 0..20
  bodyAndFit: number;        // 0..10
  rotationBonus: number;     // 0..15
  feedbackDelta: number;     // -20..15
  weatherDelta: number;      // -20..14 (canlı hava durumu aktifse)
  cleanlinessDelta: number;  // -18..4 (kirlilik tahmini aktifse)
}

export interface StyleRecommendation {
  id: string;
  signature: string;
  scenario: ScenarioTag;
  season: SeasonTag;
  garments: Garment[];
  garmentIds: string[];
  score: number; // 0..100
  breakdown: StyleScoreBreakdown;
  /** Tek cümlelik anlaşılır Türkçe uyum gerekçesi */
  explanation: string;
  /** Varsa öne çıkarılan unutulan veya 30 gün denemedeki parçalar */
  highlightedForgottenNames: string[];
  /** Hava durumu veya yıkama uyarısı (varsa kartta dikkat çekici gösterilir) */
  weatherWarning?: string;
  /** Kombindeki yıkanması yaklaşan parçalar */
  laundryWarningNames?: string[];
  /** Motorun kural tabanlı mı yoksa harici sağlayıcı mı olduğu */
  engineLabel: string;
}

export interface StyleRecommendationResult {
  recommendations: StyleRecommendation[];
  insufficientReason?: string;
  consideredGarmentCount: number;
}

/**
 * İleride harici bir AI sağlayıcı (ör. bulut LLM veya cihaz içi yerel LLM)
 * takılabilmesi için değiştirilebilir Stil Danışmanı portu.
 */
export interface AdvisorPort {
  readonly id: string;
  readonly label: string;
  readonly isLocal: boolean;
  recommend(request: StyleRecommendationRequest): Promise<StyleRecommendationResult>;
}
