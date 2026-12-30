import { getLocalDateString } from '../../core/services/wearLogRules.ts';
import {
  TURKEY_CITY_PRESETS,
  type DailyWeatherSnapshot,
  type WeatherLocationSource,
} from '../../core/services/weatherRules.ts';

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    precipitation?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_sum?: number[];
    precipitation_probability_max?: number[];
    weather_code?: number[];
  };
}

export interface WeatherLocationSelection {
  label: string;
  latitude: number;
  longitude: number;
  source: WeatherLocationSource;
}

/**
 * Koordinata en yakın Türkiye ilini bularak kullanıcıya anlamlı bir konum başlığı üretir.
 * Yakın bir il bulunamazsa "Mevcut Konum" döndürür.
 */
export function resolveNearestCityLabel(latitude: number, longitude: number): string {
  let bestLabel = 'Mevcut Konum';
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const city of TURKEY_CITY_PRESETS) {
    const dLat = city.latitude - latitude;
    const dLon = city.longitude - longitude;
    const distSq = dLat * dLat + dLon * dLon;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestLabel = city.label;
    }
  }

  // ~55 km yarıçap içindeyse il adını göster
  return bestDistSq <= 0.35 ? `${bestLabel} (Konum)` : 'Mevcut Konum';
}

export function requestBrowserCoordinates(
  timeoutMs = 8000,
): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('Tarayıcınız konum özelliğini desteklemiyor. Şehir seçerek devam edebilirsiniz.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        });
      },
      (err) => {
        if (err.code === 1) {
          reject(new Error('Konum izni verilmedi. Listeden şehrinizi seçebilirsiniz.'));
        } else {
          reject(new Error('Konum alınamadı. Listeden şehrinizi seçebilirsiniz.'));
        }
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 15 * 60 * 1000,
      },
    );
  });
}

/**
 * Ücretsiz ve API anahtarsız Open-Meteo servisinden günlük ve anlık hava durumu verisini çeker.
 */
export async function fetchOpenMeteoDailyWeather(
  selection: WeatherLocationSelection,
  fetchImpl: typeof fetch = fetch,
): Promise<DailyWeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: String(selection.latitude),
    longitude: String(selection.longitude),
    current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m',
    daily:
      'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code',
    timezone: 'auto',
    forecast_days: '1',
  });

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;

  let res: Response;
  try {
    res = await fetchImpl(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: controller?.signal,
    });
  } catch {
    throw new Error('Hava durumu servisine ulaşılamadı (çevrimdışı olabilirsiniz).');
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(`Hava durumu servisi yanıt vermedi (${res.status}).`);
  }

  const json = (await res.json()) as OpenMeteoResponse;
  const current = json.current ?? {};
  const daily = json.daily ?? {};

  const temp = Number(current.temperature_2m ?? daily.temperature_2m_max?.[0] ?? 18);
  const apparent = Number(current.apparent_temperature ?? temp);
  const maxTemp = Number(daily.temperature_2m_max?.[0] ?? Math.max(temp, apparent));
  const minTemp = Number(daily.temperature_2m_min?.[0] ?? Math.min(temp, apparent));
  const precipSum = Number(daily.precipitation_sum?.[0] ?? current.precipitation ?? 0);
  const precipProb = Number(daily.precipitation_probability_max?.[0] ?? (precipSum > 0 ? 70 : 0));
  const wind = Number(current.wind_speed_10m ?? 0);
  const code = Number(current.weather_code ?? daily.weather_code?.[0] ?? 0);
  const dateStr = daily.time?.[0] ?? getLocalDateString();

  return {
    date: dateStr,
    locationLabel: selection.label,
    latitude: selection.latitude,
    longitude: selection.longitude,
    temperatureC: Math.round(temp * 10) / 10,
    apparentTemperatureC: Math.round(apparent * 10) / 10,
    minTempC: Math.round(minTemp * 10) / 10,
    maxTempC: Math.round(maxTemp * 10) / 10,
    precipitationMm: Math.round(precipSum * 10) / 10,
    precipitationProbability: Math.max(0, Math.min(100, Math.round(precipProb))),
    windSpeedKmh: Math.round(wind),
    weatherCode: code,
    source: selection.source,
    fetchedAt: new Date().toISOString(),
  };
}

export function createManualWeatherSnapshot(input: {
  locationLabel: string;
  temperatureC: number;
  isRainy: boolean;
  date?: string;
}): DailyWeatherSnapshot {
  const temp = Math.max(-25, Math.min(48, Math.round(input.temperatureC)));
  return {
    date: input.date ?? getLocalDateString(),
    locationLabel: input.locationLabel || 'Manuel Hava',
    latitude: 41.0082,
    longitude: 28.9784,
    temperatureC: temp,
    apparentTemperatureC: temp,
    minTempC: temp - 4,
    maxTempC: temp + 3,
    precipitationMm: input.isRainy ? 4.2 : 0,
    precipitationProbability: input.isRainy ? 80 : 10,
    windSpeedKmh: input.isRainy ? 22 : 10,
    weatherCode: input.isRainy ? 61 : 1,
    source: 'manual',
    fetchedAt: new Date().toISOString(),
  };
}
