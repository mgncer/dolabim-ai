import type { Garment, GarmentCategory } from '../domain/garment.ts';
import type { WearLog } from '../domain/wearLog.ts';
import type { DailyWeatherHistoryEntry, DailyWeatherSnapshot } from './weatherRules.ts';
import { isWetWeather } from './weatherRules.ts';

export type CleanlinessLevel =
  | 'fresh'       // 0..24%
  | 'good'        // 25..59%
  | 'air_out'     // 60..84%
  | 'wash_soon'   // 85..99%
  | 'needs_wash'  // >= 100%
  | 'in_laundry'; // condition === 'laundry'

export type GarmentCareMode = 'wash' | 'care';

export interface GarmentCleanlinessEstimate {
  garmentId: string;
  careMode: GarmentCareMode;
  level: CleanlinessLevel;
  /** Kısa rozet etiketi (ör. "Temiz", "1 giyim kaldı", "Yıkama Önerilir", "Sepette") */
  badgeLabel: string;
  /** 0..100 arası kirlilik / yıkama doluluk yüzdesi */
  soilPercent: number;
  /** Son yıkama/temizlikten bu yana giyilme sayısı */
  wearsSinceWash: number;
  /** Tahmini kalan temiz giyim sayısı */
  estimatedRemainingWears: number;
  /** Sıcak/soğuk/yağış ve giyim sıklığını açıklayan Türkçe neden cümlesi */
  reason: string;
  /** Son giyildiği tarih ("YYYY-MM-DD" veya null) */
  lastWornDate: string | null;
}

/**
 * Erkek giyim bakım standartlarına göre kategori bazlı ortalama giyim kapasitesi
 * (1.0 birim = ılıman 18°C yağışsız günde 1 standart giyim).
 */
export const CATEGORY_WEAR_CAPACITY: Record<GarmentCategory, number> = {
  top_tshirt: 1.4,        // Tenle doğrudan temas: sıcak günde 1 giyim, serin günde ~2 giyim
  top_shirt: 2.0,         // Gömlek: sıcak günde 1-2, serin günde 2 giyim
  top_knit: 4.5,          // Triko/kazak: iç katmanla giyilir, havalandırma önerilir
  bottom_trousers: 5.0,   // Chino / kumaş pantolon
  bottom_denim: 8.0,      // Jean: sık yıkama formu bozar
  outerwear_jacket: 10.0, // Blazer / overshirt: fırçalama & havalandırma
  outerwear_coat: 16.0,   // Kaban / mont: mevsimlik kuru temizleme & havalandırma
  footwear: 6.0,          // Ayakkabı: nem dinlendirme & yüzey silme döngüsü
  accessory: 20.0,        // Kemer vb.
};

export function getGarmentCareMode(category: GarmentCategory): GarmentCareMode {
  if (
    category === 'outerwear_coat' ||
    category === 'outerwear_jacket' ||
    category === 'footwear' ||
    category === 'accessory'
  ) {
    return 'care';
  }
  return 'wash';
}

/**
 * Giyim tarihinde kaydedilmiş gerçek sıcaklık yoksa tarihin ayından Türkiye mevsimsel ortalama sıcaklığını tahmin eder.
 */
export function estimateTypicalTempForDate(dateStr: string): number {
  const month = Number(dateStr.split('-')[1] ?? 1);
  if (month === 12 || month === 1 || month === 2) return 7;
  if (month >= 6 && month <= 8) return 28;
  if (month === 5 || month === 9) return 21;
  return 15;
}

/**
 * Hava sıcaklığı, yağış ve parça kategorisine göre tek bir giyimin kirlilik/ter yükü çarpanını hesaplar.
 */
export function computeSingleWearSoilUnits(
  garment: Pick<Garment, 'category' | 'primaryColor' | 'fabricWeight'>,
  weatherEntry: DailyWeatherHistoryEntry,
): { units: number; isHotWear: boolean; isColdWear: boolean; isWetWear: boolean } {
  const { tempC, isRainy } = weatherEntry;
  const isSkinContactTop =
    garment.category === 'top_tshirt' || garment.category === 'top_shirt';
  const isKnit = garment.category === 'top_knit';
  const isLightColor =
    garment.primaryColor === 'white' ||
    garment.primaryColor === 'cream' ||
    garment.primaryColor === 'beige';

  let thermalMultiplier = 1.0;
  if (isSkinContactTop) {
    if (tempC >= 28) thermalMultiplier = 1.6;
    else if (tempC >= 23) thermalMultiplier = 1.35;
    else if (tempC >= 15) thermalMultiplier = 1.0;
    else if (tempC >= 8) thermalMultiplier = 0.82;
    else thermalMultiplier = 0.72;
  } else if (isKnit) {
    if (tempC >= 23) thermalMultiplier = 1.45;
    else if (tempC >= 15) thermalMultiplier = 1.05;
    else thermalMultiplier = 0.88;
  } else if (garment.category === 'bottom_trousers' || garment.category === 'bottom_denim') {
    if (tempC >= 27) thermalMultiplier = 1.3;
    else if (tempC <= 10) thermalMultiplier = 0.88;
    else thermalMultiplier = 1.0;
  } else {
    // outerwear, footwear, accessory
    if (tempC >= 26) thermalMultiplier = 1.2;
    else thermalMultiplier = 0.95;
  }

  // Kalın kumaş sıcak havada giyildiyse terleme yükü artar
  if (garment.fabricWeight === 'heavy' && tempC >= 21) {
    thermalMultiplier += 0.25;
  }

  // Açık renkler lekelenmeye daha duyarlıdır
  if (isLightColor) {
    thermalMultiplier *= 1.12;
  }

  // Yağışlı / ıslak havada paça, ayakkabı ve dış giyim çamur/nem yükü alır
  let wetBonus = 0;
  if (isRainy) {
    if (garment.category === 'footwear') {
      wetBonus = isLightColor ? 0.85 : 0.55;
    } else if (
      garment.category === 'bottom_trousers' ||
      garment.category === 'bottom_denim' ||
      garment.category === 'outerwear_coat' ||
      garment.category === 'outerwear_jacket'
    ) {
      wetBonus = isLightColor ? 0.55 : 0.35;
    } else {
      wetBonus = 0.15;
    }
  }

  return {
    units: Math.max(0.4, thermalMultiplier + wetBonus),
    isHotWear: tempC >= 23,
    isColdWear: tempC <= 11,
    isWetWear: isRainy,
  };
}

export interface LaundryEstimationContext {
  wearLogs: readonly WearLog[];
  /** Parça başına son yıkama/temizleme ISO zaman damgası veya "YYYY-MM-DD" */
  lastWashedByGarmentId?: Readonly<Record<string, string>>;
  /** Tarihe ("YYYY-MM-DD") göre kaydedilmiş sıcaklık ve yağış geçmişi */
  weatherHistoryByDate?: Readonly<Record<string, DailyWeatherHistoryEntry>>;
  /** Bugünün canlı hava durumu (varsa bugünkü kayıtlarda kullanılır) */
  todayWeather?: DailyWeatherSnapshot | null;
  /** Bugünün yerel tarihi "YYYY-MM-DD" */
  todayDate?: string;
}

function isLogAfterLastWash(log: WearLog, lastWashedIsoOrDate: string | undefined): boolean {
  if (!lastWashedIsoOrDate) return true;
  const washedDatePart = lastWashedIsoOrDate.slice(0, 10);
  // Geçmiş bir güne sonradan eklenen kayıt yıkama tarihinden önceyse sayılmaz
  if (log.date < washedDatePart) return false;
  if (log.date > washedDatePart) return true;
  // Aynı gün içinde: tam ISO zaman damgası varsa yıkamadan sonraki giyimleri say
  if (lastWashedIsoOrDate.length > 10 && log.createdAt) {
    return log.createdAt > lastWashedIsoOrDate;
  }
  return false;
}

function areConsecutiveDates(dateA: string, dateB: string): boolean {
  const [ay, am, ad] = dateA.split('-').map(Number);
  const [by, bm, bd] = dateB.split('-').map(Number);
  const utcA = Date.UTC(ay, (am || 1) - 1, ad || 1);
  const utcB = Date.UTC(by, (bm || 1) - 1, bd || 1);
  const diffDays = Math.abs(Math.round((utcA - utcB) / 86_400_000));
  return diffDays === 1;
}

export function estimateGarmentCleanliness(
  garment: Garment,
  ctx: LaundryEstimationContext,
): GarmentCleanlinessEstimate {
  const careMode = getGarmentCareMode(garment.category);
  const capacity = CATEGORY_WEAR_CAPACITY[garment.category];

  if (garment.condition === 'laundry') {
    return {
      garmentId: garment.id,
      careMode,
      level: 'in_laundry',
      badgeLabel: careMode === 'wash' ? 'Kirli Sepetinde' : 'Bakımda',
      soilPercent: 100,
      wearsSinceWash: 0,
      estimatedRemainingWears: 0,
      reason:
        careMode === 'wash'
          ? 'Şu an yıkamada/sepette işaretli; kombin önerilerine dahil edilmez.'
          : 'Şu an bakımda/temizlikte işaretli; kombin önerilerine dahil edilmez.',
      lastWornDate: null,
    };
  }

  const lastWashed = ctx.lastWashedByGarmentId?.[garment.id];
  const relevantLogs = ctx.wearLogs
    .filter((l) => l.garmentIds.includes(garment.id) && isLogAfterLastWash(l, lastWashed))
    .sort((a, b) => b.date.localeCompare(a.date));

  const lastWornDate = relevantLogs[0]?.date ?? null;

  if (relevantLogs.length === 0) {
    return {
      garmentId: garment.id,
      careMode,
      level: 'fresh',
      badgeLabel: 'Temiz',
      soilPercent: 0,
      wearsSinceWash: 0,
      estimatedRemainingWears: Math.max(1, Math.round(capacity)),
      reason: lastWashed
        ? 'Son yıkama/bakımdan bu yana henüz giyilmedi.'
        : 'Henüz giyim kaydı yok; temiz kabul ediliyor.',
      lastWornDate: null,
    };
  }

  let totalUnits = 0;
  let hotWearCount = 0;
  let coldWearCount = 0;
  let wetWearCount = 0;

  for (const log of relevantLogs) {
    let weatherEntry = ctx.weatherHistoryByDate?.[log.date];
    if (!weatherEntry && ctx.todayWeather && log.date === ctx.todayWeather.date) {
      weatherEntry = {
        tempC: ctx.todayWeather.apparentTemperatureC,
        isRainy: isWetWeather(ctx.todayWeather),
      };
    }
    if (!weatherEntry) {
      weatherEntry = {
        tempC: estimateTypicalTempForDate(log.date),
        isRainy: false,
      };
    }

    const single = computeSingleWearSoilUnits(garment, weatherEntry);
    totalUnits += single.units;
    if (single.isHotWear) hotWearCount += 1;
    if (single.isColdWear) coldWearCount += 1;
    if (single.isWetWear) wetWearCount += 1;
  }

  // Ayakkabı üst üste iki gün giyildiyse nem dinlendirme uyarısı
  const distinctDates = Array.from(new Set(relevantLogs.map((l) => l.date))).sort((a, b) =>
    b.localeCompare(a),
  );
  const wornConsecutivelyRecently =
    garment.category === 'footwear' &&
    distinctDates.length >= 2 &&
    (!ctx.todayDate || distinctDates[0] === ctx.todayDate) &&
    areConsecutiveDates(distinctDates[0], distinctDates[1]);

  const rawRatio = totalUnits / capacity;
  const soilPercent = Math.max(0, Math.min(100, Math.round(rawRatio * 100)));
  const remainingUnits = Math.max(0, capacity - totalUnits);
  const estimatedRemainingWears = Math.max(0, Math.floor(remainingUnits + 0.25));

  let level: CleanlinessLevel;
  if (soilPercent >= 100) level = 'needs_wash';
  else if (soilPercent >= 85 || wornConsecutivelyRecently) level = 'wash_soon';
  else if (soilPercent >= 60) level = 'air_out';
  else if (soilPercent >= 25) level = 'good';
  else level = 'fresh';

  let badgeLabel: string;
  if (level === 'needs_wash') {
    badgeLabel = careMode === 'wash' ? 'Yıkama Önerilir' : 'Bakım Önerilir';
  } else if (level === 'wash_soon') {
    badgeLabel = wornConsecutivelyRecently
      ? 'Dinlendir'
      : careMode === 'wash'
        ? 'Son 1 Giyim'
        : 'Bakım Yakın';
  } else if (level === 'air_out') {
    badgeLabel = 'Havalandır';
  } else if (level === 'good') {
    badgeLabel = 'İyi Durumda';
  } else {
    badgeLabel = 'Temiz';
  }

  const weatherContextNotes: string[] = [];
  if (hotWearCount > 0) weatherContextNotes.push(`${hotWearCount} sıcak gün`);
  if (wetWearCount > 0) weatherContextNotes.push(`${wetWearCount} yağışlı gün`);
  else if (coldWearCount === relevantLogs.length) weatherContextNotes.push('serin/soğuk havada');

  const contextSuffix =
    weatherContextNotes.length > 0 ? ` (${weatherContextNotes.join(', ')})` : '';

  let reason: string;
  if (wornConsecutivelyRecently) {
    reason = `Üst üste 2 gün giyildi${contextSuffix} — iç nemin kuruması için 1 gün dinlendirmeniz önerilir.`;
  } else if (level === 'needs_wash') {
    reason =
      careMode === 'wash'
        ? `${relevantLogs.length} kez${contextSuffix} giyildi — kumaş hijyeni için yıkama önerilir.`
        : `${relevantLogs.length} kez${contextSuffix} kullanıldı — fırçalama/silme ve havalandırma önerilir.`;
  } else if (level === 'wash_soon') {
    reason = `${relevantLogs.length} kez${contextSuffix} giyildi — yıkama öncesi tahmini 1 giyim hakkı kaldı.`;
  } else if (level === 'air_out') {
    reason = `${relevantLogs.length} kez${contextSuffix} giyildi — askıda havalandırıp ~${Math.max(1, estimatedRemainingWears)} kez daha giyebilirsiniz.`;
  } else {
    reason = `${relevantLogs.length} kez${contextSuffix} giyildi — temiz (~${Math.max(1, estimatedRemainingWears)} giyim daha uygun).`;
  }

  return {
    garmentId: garment.id,
    careMode,
    level,
    badgeLabel,
    soilPercent,
    wearsSinceWash: relevantLogs.length,
    estimatedRemainingWears,
    reason,
    lastWornDate,
  };
}

export function estimateAllGarmentsCleanliness(
  garments: readonly Garment[],
  ctx: LaundryEstimationContext,
): Record<string, GarmentCleanlinessEstimate> {
  const map: Record<string, GarmentCleanlinessEstimate> = {};
  for (const g of garments) {
    if (g.lifecycleStatus === 'archived') continue;
    map[g.id] = estimateGarmentCleanliness(g, ctx);
  }
  return map;
}
