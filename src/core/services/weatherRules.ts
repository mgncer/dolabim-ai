import type { Garment, SeasonTag } from '../domain/garment.ts';

export type WeatherThermalBand =
  | 'freezing' // <= 4°C
  | 'cold'     // 5..11°C
  | 'cool'     // 12..17°C
  | 'mild'     // 18..22°C
  | 'warm'     // 23..27°C
  | 'hot';     // >= 28°C

export type WeatherLocationSource = 'gps' | 'city' | 'manual';

export interface DailyWeatherSnapshot {
  /** Yerel tarih "YYYY-MM-DD" */
  date: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  apparentTemperatureC: number;
  minTempC: number;
  maxTempC: number;
  precipitationMm: number;
  precipitationProbability: number;
  windSpeedKmh: number;
  /** WMO hava durumu kodu (0 açık, 1-3 bulutlu, 51-67/80-82 yağmurlu, 71-77 karlı, 95-99 fırtına) */
  weatherCode: number;
  source: WeatherLocationSource;
  fetchedAt: string;
}

export interface DailyWeatherHistoryEntry {
  tempC: number;
  isRainy: boolean;
}

export interface CityWeatherPreset {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
}

export const TURKEY_CITY_PRESETS: readonly CityWeatherPreset[] = [
  { id: 'istanbul', label: 'İstanbul', latitude: 41.0082, longitude: 28.9784 },
  { id: 'ankara', label: 'Ankara', latitude: 39.9334, longitude: 32.8597 },
  { id: 'izmir', label: 'İzmir', latitude: 38.4237, longitude: 27.1428 },
  { id: 'bursa', label: 'Bursa', latitude: 40.1885, longitude: 29.061 },
  { id: 'antalya', label: 'Antalya', latitude: 36.8969, longitude: 30.7133 },
  { id: 'adana', label: 'Adana', latitude: 37.0, longitude: 35.3213 },
  { id: 'konya', label: 'Konya', latitude: 37.8746, longitude: 32.4932 },
  { id: 'gaziantep', label: 'Gaziantep', latitude: 37.0662, longitude: 37.3833 },
  { id: 'kayseri', label: 'Kayseri', latitude: 38.7312, longitude: 35.4787 },
  { id: 'eskisehir', label: 'Eskişehir', latitude: 39.7767, longitude: 30.5206 },
  { id: 'samsun', label: 'Samsun', latitude: 41.2867, longitude: 36.33 },
  { id: 'trabzon', label: 'Trabzon', latitude: 41.0027, longitude: 39.7168 },
  { id: 'diyarbakir', label: 'Diyarbakır', latitude: 37.9144, longitude: 40.2306 },
  { id: 'erzurum', label: 'Erzurum', latitude: 39.9055, longitude: 41.2658 },
];

export const THERMAL_BAND_LABELS: Record<WeatherThermalBand, string> = {
  freezing: 'Dondurucu Soğuk',
  cold: 'Soğuk',
  cool: 'Serin',
  mild: 'Ilıman',
  warm: 'Sıcak',
  hot: 'Çok Sıcak',
};

export function isRainyWeatherCode(code: number): boolean {
  return (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  );
}

export function isSnowyWeatherCode(code: number): boolean {
  return (code >= 71 && code <= 77) || code === 85 || code === 86;
}

export function isWetWeather(
  snapshot: Pick<
    DailyWeatherSnapshot,
    'weatherCode' | 'precipitationMm' | 'precipitationProbability'
  >,
): boolean {
  return (
    isRainyWeatherCode(snapshot.weatherCode) ||
    isSnowyWeatherCode(snapshot.weatherCode) ||
    snapshot.precipitationMm >= 0.8 ||
    snapshot.precipitationProbability >= 50
  );
}

export function deriveThermalBand(effectiveTempC: number): WeatherThermalBand {
  if (effectiveTempC <= 4) return 'freezing';
  if (effectiveTempC <= 11) return 'cold';
  if (effectiveTempC <= 17) return 'cool';
  if (effectiveTempC <= 22) return 'mild';
  if (effectiveTempC <= 27) return 'warm';
  return 'hot';
}

export function inferSeasonFromWeather(snapshot: DailyWeatherSnapshot): SeasonTag {
  const band = deriveThermalBand(snapshot.apparentTemperatureC);
  if (band === 'freezing' || band === 'cold') return 'winter';
  if (band === 'warm' || band === 'hot') return 'summer';
  // Serin / ılıman havalarda yağış yüksekse sonbahar, değilse ilkbahar karakteri
  return isWetWeather(snapshot) ? 'autumn' : 'spring';
}

export function formatWeatherConditionLabel(weatherCode: number): string {
  if (weatherCode === 0) return 'Açık';
  if (weatherCode === 1) return 'Çoğunlukla Açık';
  if (weatherCode === 2) return 'Parçalı Bulutlu';
  if (weatherCode === 3) return 'Kapalı';
  if (weatherCode >= 45 && weatherCode <= 48) return 'Sisli';
  if (weatherCode >= 51 && weatherCode <= 57) return 'Çiseleyen Yağmur';
  if (weatherCode >= 61 && weatherCode <= 67) return 'Yağmurlu';
  if (weatherCode >= 71 && weatherCode <= 77) return 'Karlı';
  if (weatherCode >= 80 && weatherCode <= 82) return 'Sağanak Yağışlı';
  if (weatherCode === 85 || weatherCode === 86) return 'Kar Sağanağı';
  if (weatherCode >= 95) return 'Gök Gürültülü Sağanak';
  return 'Değişken';
}

export function buildWeatherStylingTip(snapshot: DailyWeatherSnapshot): string {
  const band = deriveThermalBand(snapshot.apparentTemperatureC);
  const wet = isWetWeather(snapshot);
  const swing = Math.round(snapshot.maxTempC - snapshot.minTempC);
  const tips: string[] = [];

  if (band === 'freezing' || band === 'cold') {
    tips.push('Kalın kaban veya triko destekli çoklu katman tercih edin');
  } else if (band === 'cool') {
    tips.push('Ceket, overshirt veya orta kalınlıkta triko ile dengeli katman kurun');
  } else if (band === 'mild') {
    tips.push('Nefes alan gömlek/tişört üzerine gerektiğinde çıkarılabilir hafif dış katman ideal');
  } else {
    tips.push('Nefes alan hafif pamuk/keten parçalar seçin; ağır katmanlardan kaçının');
  }

  if (wet) {
    tips.push('yağış riskine karşı beyaz ve açık renk ayakkabılar yerine koyu deri tabanları öne alın');
  } else if (swing >= 9 && band !== 'hot') {
    tips.push(`gün içi ${swing}°C sıcaklık farkı için çıkarılabilir katman kullanın`);
  } else if (snapshot.windSpeedKmh >= 25 && (band === 'cool' || band === 'cold' || band === 'freezing')) {
    tips.push('rüzgâra karşı önü kapanabilen dış katman ekleyin');
  }

  return `${ tips.join('; ') }.`;
}

export interface WeatherOutfitEvaluation {
  /** Toplam puana eklenecek fark (-20..+14) */
  delta: number;
  /** Açıklama cümlesine eklenebilecek kısa hava uyumu notu */
  note: string | null;
  /** Varsa kullanıcıya gösterilecek uyarı */
  warning: string | null;
}

/**
 * Bir kombin adayını günlük hava durumuna (hissedilen sıcaklık, yağış, rüzgâr, gece-gündüz farkı) göre puanlar.
 */
export function scoreOutfitForWeather(
  items: readonly Garment[],
  snapshot: DailyWeatherSnapshot,
): WeatherOutfitEvaluation {
  const band = deriveThermalBand(snapshot.apparentTemperatureC);
  const wet = isWetWeather(snapshot);
  const swing = snapshot.maxTempC - snapshot.minTempC;

  const hasCoat = items.some((g) => g.category === 'outerwear_coat');
  const hasJacket = items.some((g) => g.category === 'outerwear_jacket');
  const hasOuter = hasCoat || hasJacket;
  const hasKnit = items.some((g) => g.category === 'top_knit');
  const hasTshirtOnlyTop =
    items.some((g) => g.category === 'top_tshirt') && !hasKnit && !hasOuter;
  const heavyCount = items.filter((g) => g.fabricWeight === 'heavy').length;
  const lightTop = items.some(
    (g) =>
      (g.category === 'top_tshirt' || g.category === 'top_shirt') &&
      g.fabricWeight === 'light',
  );
  const shoes = items.find((g) => g.category === 'footwear');
  const lightColoredShoe =
    shoes !== undefined &&
    (shoes.primaryColor === 'white' || shoes.primaryColor === 'cream' || shoes.primaryColor === 'beige');

  let delta = 0;
  let note: string | null = null;
  let warning: string | null = null;

  const tempLabel = `${Math.round(snapshot.apparentTemperatureC)}°C`;

  if (band === 'freezing' || band === 'cold') {
    if (hasCoat) {
      delta += 10;
      note = `${snapshot.locationLabel} (${tempLabel}) soğuğuna uygun koruyucu kaban katmanı sunuyor`;
    } else if (hasJacket && (hasKnit || heavyCount > 0)) {
      delta += 7;
      note = `${tempLabel} serinliğine uygun ceket ve tok iç katman dengesi kuruyor`;
    } else if (hasKnit) {
      delta += 2;
    } else {
      delta -= band === 'freezing' ? 16 : 12;
      warning = `${tempLabel} hava için dış katman eksik olabilir`;
    }
    if (hasTshirtOnlyTop) {
      delta -= 8;
    }
  } else if (band === 'cool') {
    if (hasJacket || hasKnit) {
      delta += 8;
      note = `${tempLabel} serin havaya uygun ceket/triko katmanlaması sağlıyor`;
    } else if (hasCoat && heavyCount >= 2) {
      delta -= 4;
    } else if (hasTshirtOnlyTop) {
      delta -= 7;
      warning = `${tempLabel} serinliğinde tek kat tişört ince kalabilir`;
    }
  } else if (band === 'mild') {
    if (hasCoat || heavyCount >= 2) {
      delta -= 12;
      warning = `${tempLabel} ılıman havada ağır kışlık katman bunaltabilir`;
    } else if (hasJacket) {
      delta += 7;
      note = `${tempLabel} ılıman havada çıkarılabilir hafif dış katman esnekliği veriyor`;
    } else {
      delta += 6;
      note = `${tempLabel} ılıman sıcaklığa uygun nefes alan bir doku sunuyor`;
    }
  } else {
    // warm or hot (>= 23°C)
    if (hasCoat || heavyCount >= 1) {
      delta -= 18;
      warning = `${tempLabel} sıcak havada kalın kumaş terletebilir`;
    } else if (hasJacket && band === 'hot') {
      delta -= 12;
      warning = `${tempLabel} sıcakta dış ceket fazla gelebilir`;
    } else if (hasKnit && band === 'hot') {
      delta -= 10;
    } else if (lightTop && !hasOuter) {
      delta += 10;
      note = `${tempLabel} sıcak havada ferah ve nefes alan hafif dokular kullanıyor`;
    } else {
      delta += 4;
    }
  }

  if (wet) {
    if (lightColoredShoe) {
      delta -= 8;
      warning = 'Yağışlı havada açık renk ayakkabı çabuk kirlenebilir';
    } else if (shoes) {
      delta += 3;
    }
    if (hasOuter && band !== 'hot') {
      delta += 3;
      if (!note) {
        note = 'yağışlı havaya karşı koruyucu dış katman ve koyu ayakkabı içeriyor';
      }
    }
  } else if (swing >= 9 && hasOuter && band !== 'hot') {
    delta += 3;
  }

  if (snapshot.windSpeedKmh >= 25 && hasOuter && (band === 'cool' || band === 'cold' || band === 'freezing')) {
    delta += 2;
  }

  return {
    delta: Math.max(-20, Math.min(14, Math.round(delta))),
    note,
    warning,
  };
}
