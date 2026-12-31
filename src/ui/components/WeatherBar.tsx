import React, { useState } from 'react';
import {
  CloudRain,
  CloudSun,
  LocateFixed,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Wind,
} from 'lucide-react';
import {
  buildWeatherStylingTip,
  formatWeatherConditionLabel,
  isSnowyWeatherCode,
  isWetWeather,
  TURKEY_CITY_PRESETS,
} from '../../core/services/weatherRules.ts';
import { useWardrobeStore } from '../state/useWardrobeStore.ts';

interface WeatherBarProps {
  compact?: boolean;
}

export const WeatherBar: React.FC<WeatherBarProps> = ({ compact = false }) => {
  const weather = useWardrobeStore((s) => s.weatherSnapshot);
  const weatherLoading = useWardrobeStore((s) => s.weatherLoading);
  const weatherError = useWardrobeStore((s) => s.weatherError);
  const fetchWeatherForCity = useWardrobeStore((s) => s.fetchWeatherForCity);
  const fetchWeatherFromGps = useWardrobeStore((s) => s.fetchWeatherFromGps);
  const setManualWeather = useWardrobeStore((s) => s.setManualWeather);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualTemp, setManualTemp] = useState<number>(() =>
    weather ? Math.round(weather.temperatureC) : 16,
  );
  const [manualRain, setManualRain] = useState<boolean>(() =>
    weather ? isWetWeather(weather) : false,
  );

  const matchedCityId =
    TURKEY_CITY_PRESETS.find((c) => c.label === weather?.locationLabel)?.id ?? '';

  const WeatherIcon = !weather
    ? CloudSun
    : isSnowyWeatherCode(weather.weatherCode)
      ? Snowflake
      : isWetWeather(weather)
        ? CloudRain
        : weather.temperatureC >= 23
          ? Sun
          : CloudSun;

  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white border border-[var(--border-hairline)] text-[var(--accent-primary)]">
            <WeatherIcon className="h-5 w-5" />
          </div>
          {weather ? (
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-base font-semibold text-[var(--ink-primary)] tabular-nums">
                  {Math.round(weather.temperatureC)}°C
                </span>
                <span className="text-xs font-medium text-[var(--ink-primary)]">
                  {weather.locationLabel}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  · {formatWeatherConditionLabel(weather.weatherCode)}
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                Hissedilen {Math.round(weather.apparentTemperatureC)}°C · En düşük{' '}
                {Math.round(weather.minTempC)}° / En yüksek {Math.round(weather.maxTempC)}°
                {weather.precipitationProbability >= 25
                  ? ` · Yağış %${weather.precipitationProbability}`
                  : ''}
                {weather.windSpeedKmh >= 20 ? (
                  <span className="inline-flex items-center gap-0.5 ml-1">
                    · <Wind className="inline h-3 w-3" /> {weather.windSpeedKmh} km/sa
                  </span>
                ) : null}
              </p>
            </div>
          ) : (
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--ink-primary)]">
                {weatherLoading ? 'Hava durumu alınıyor…' : 'Günlük Hava Durumu Seçilmedi'}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Konumunuzu kullanın veya şehrinizi seçin; öneriler sıcaklığa ve yağışa göre uyarlansın.
              </p>
            </div>
          )}
        </div>

        {/* Konum, Şehir ve Manuel Hava Kontrolleri */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={weatherLoading}
            onClick={() => void fetchWeatherFromGps()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[#F3F1EC] disabled:opacity-50 cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[var(--accent-warm)]" />
            {weatherLoading ? 'Bekleyin…' : 'Konumum'}
          </button>

          <select
            name="weatherCity"
            aria-label="Hava durumu için şehir seçin"
            value={matchedCityId}
            disabled={weatherLoading}
            onChange={(e) => {
              if (e.target.value) void fetchWeatherForCity(e.target.value);
            }}
            className="min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--ink-primary)] cursor-pointer"
          >
            <option value="" disabled>
              Şehir seç…
            </option>
            {TURKEY_CITY_PRESETS.map((city) => (
              <option key={city.id} value={city.id}>
                {city.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-expanded={manualOpen}
            aria-label="Manuel hava durumu ayarla"
            onClick={() => {
              if (weather) {
                setManualTemp(Math.round(weather.temperatureC));
                setManualRain(isWetWeather(weather));
              }
              setManualOpen((v) => !v);
            }}
            className={`inline-flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium cursor-pointer ${
              manualOpen
                ? 'border-[var(--accent-primary)] bg-white text-[var(--ink-primary)]'
                : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Manuel</span>
          </button>
        </div>
      </div>

      {!compact && weather && (
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)] border-t border-[var(--border-hairline)] pt-2">
          <strong className="text-[var(--ink-primary)]">Hava Notu:</strong>{' '}
          {buildWeatherStylingTip(weather)}
        </p>
      )}

      {weatherError && (
        <p role="status" className="text-xs text-[#7A4B1E]">
          {weatherError}
        </p>
      )}

      {manualOpen && (
        <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
          <label className="flex items-center gap-2 flex-1 min-w-[170px]">
            <span className="text-[var(--ink-secondary)] shrink-0">Sıcaklık:</span>
            <input
              name="manualWeatherTemp"
              type="range"
              min={-10}
              max={42}
              value={manualTemp}
              onChange={(e) => setManualTemp(Number(e.target.value))}
              className="flex-1 accent-[var(--accent-primary)]"
            />
            <span className="w-11 text-right font-semibold tabular-nums text-[var(--ink-primary)]">
              {manualTemp}°C
            </span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink-primary)]">
            <input
              name="manualWeatherRain"
              type="checkbox"
              checked={manualRain}
              onChange={(e) => setManualRain(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>Yağışlı</span>
          </label>

          <button
            type="button"
            onClick={() => {
              void setManualWeather({
                locationLabel: weather?.locationLabel || 'Özel Hava',
                temperatureC: manualTemp,
                isRainy: manualRain,
              });
              setManualOpen(false);
            }}
            className="inline-flex min-h-9 items-center rounded-lg bg-[var(--accent-primary)] px-3 text-xs font-medium text-white cursor-pointer"
          >
            Uygula
          </button>
        </div>
      )}
    </div>
  );
};
