import { describe, expect, it } from 'vitest';
import { createGarment } from '../../src/core/domain/garment.ts';
import { createDefaultUserProfile } from '../../src/core/domain/profile.ts';
import {
  estimateAllGarmentsCleanliness,
  estimateGarmentCleanliness,
} from '../../src/core/services/laundryEstimator.ts';
import { recommendOutfits } from '../../src/core/services/styleEngine.ts';
import { createWearLogEntry } from '../../src/core/services/wearLogRules.ts';
import {
  deriveThermalBand,
  inferSeasonFromWeather,
  scoreOutfitForWeather,
  type DailyWeatherSnapshot,
} from '../../src/core/services/weatherRules.ts';

function makeWeather(overrides: Partial<DailyWeatherSnapshot>): DailyWeatherSnapshot {
  return {
    date: '2026-12-30',
    locationLabel: 'İstanbul',
    latitude: 41.0082,
    longitude: 28.9784,
    temperatureC: 18,
    apparentTemperatureC: 18,
    minTempC: 13,
    maxTempC: 20,
    precipitationMm: 0,
    precipitationProbability: 10,
    windSpeedKmh: 12,
    weatherCode: 1,
    source: 'city',
    fetchedAt: '2026-12-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('weatherRules & laundryEstimator', () => {
  const tee = createGarment({
    id: 'tee',
    name: 'Beyaz Pamuk Tişört',
    category: 'top_tshirt',
    primaryColor: 'white',
    fabricWeight: 'light',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    originalImageBlobId: 'b1',
    processedImageBlobId: 'b1',
  });
  const shirt = createGarment({
    id: 'shirt',
    name: 'Mavi Oxford Gömlek',
    category: 'top_shirt',
    primaryColor: 'light_blue',
    fabricWeight: 'light',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    originalImageBlobId: 'b2',
    processedImageBlobId: 'b2',
  });
  const coat = createGarment({
    id: 'coat',
    name: 'Devetüyü Yün Kaban',
    category: 'outerwear_coat',
    primaryColor: 'camel',
    fabricWeight: 'heavy',
    seasons: ['winter'],
    originalImageBlobId: 'b3',
    processedImageBlobId: 'b3',
  });
  const denim = createGarment({
    id: 'denim',
    name: 'Koyu İndigo Jean',
    category: 'bottom_denim',
    primaryColor: 'indigo',
    fabricWeight: 'medium',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    originalImageBlobId: 'b4',
    processedImageBlobId: 'b4',
  });
  const whiteSneaker = createGarment({
    id: 'sneaker_w',
    name: 'Beyaz Deri Sneaker',
    category: 'footwear',
    primaryColor: 'white',
    fabricWeight: 'medium',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    originalImageBlobId: 'b5',
    processedImageBlobId: 'b5',
  });
  const brownLoafer = createGarment({
    id: 'loafer_b',
    name: 'Kahve Deri Loafer',
    category: 'footwear',
    primaryColor: 'brown',
    fabricWeight: 'medium',
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    originalImageBlobId: 'b6',
    processedImageBlobId: 'b6',
  });

  it('adapts outfit scores to cold/rainy vs hot weather and avoids white shoes in rain', () => {
    const coldRainy = makeWeather({
      temperatureC: 6,
      apparentTemperatureC: 4,
      minTempC: 2,
      maxTempC: 8,
      precipitationMm: 6.5,
      precipitationProbability: 85,
      weatherCode: 63,
    });
    expect(deriveThermalBand(coldRainy.apparentTemperatureC)).toBe('freezing');
    expect(inferSeasonFromWeather(coldRainy)).toBe('winter');

    const coatedDarkShoe = scoreOutfitForWeather([shirt, denim, brownLoafer, coat], coldRainy);
    const teeWhiteShoe = scoreOutfitForWeather([tee, denim, whiteSneaker], coldRainy);
    expect(coatedDarkShoe.delta).toBeGreaterThan(10);
    expect(teeWhiteShoe.delta).toBeLessThan(-10);
    expect(teeWhiteShoe.warning).toContain('Yağışlı');

    const hotSunny = makeWeather({
      temperatureC: 31,
      apparentTemperatureC: 33,
      minTempC: 24,
      maxTempC: 32,
      weatherCode: 0,
    });
    expect(inferSeasonFromWeather(hotSunny)).toBe('summer');
    expect(scoreOutfitForWeather([tee, denim, whiteSneaker], hotSunny).delta).toBeGreaterThan(0);
    expect(scoreOutfitForWeather([shirt, denim, brownLoafer, coat], hotSunny).delta).toBeLessThan(-10);
  });

  it('estimates higher soil/laundry urgency in hot/rainy weather than cold dry weather and resets after wash', () => {
    const hotLog = createWearLogEntry({
      date: '2026-07-15',
      scenario: 'weekend',
      garmentIds: ['tee', 'denim'],
      nowIso: '2026-07-15T10:00:00.000Z',
    });

    // 1 wear of a white t-shirt in 32°C summer heat -> needs_wash immediately (100%)
    const hotTeeEst = estimateGarmentCleanliness(tee, {
      wearLogs: [hotLog],
      weatherHistoryByDate: { '2026-07-15': { tempC: 32, isRainy: false } },
    });
    expect(hotTeeEst.level).toBe('needs_wash');
    expect(hotTeeEst.soilPercent).toBe(100);
    expect(hotTeeEst.reason).toContain('sıcak gün');

    // Same 1 wear of a t-shirt in 5°C cold dry weather -> still wearable (~58%, good)
    const coldTeeEst = estimateGarmentCleanliness(tee, {
      wearLogs: [hotLog],
      weatherHistoryByDate: { '2026-07-15': { tempC: 5, isRainy: false } },
    });
    expect(coldTeeEst.soilPercent).toBeLessThan(70);
    expect(coldTeeEst.level).not.toBe('needs_wash');

    // Denim after 1 wear remains fresh/good
    const denimEst = estimateGarmentCleanliness(denim, {
      wearLogs: [hotLog],
      weatherHistoryByDate: { '2026-07-15': { tempC: 22, isRainy: false } },
    });
    expect(denimEst.soilPercent).toBeLessThan(25);
    expect(denimEst.estimatedRemainingWears).toBeGreaterThanOrEqual(5);

    // Marking washed later on the same day resets soilPercent back to 0%
    const afterWash = estimateGarmentCleanliness(tee, {
      wearLogs: [hotLog],
      lastWashedByGarmentId: { tee: '2026-07-15T20:00:00.000Z' },
      weatherHistoryByDate: { '2026-07-15': { tempC: 32, isRainy: false } },
    });
    expect(afterWash.soilPercent).toBe(0);
    expect(afterWash.wearsSinceWash).toBe(0);
    expect(afterWash.level).toBe('fresh');
  });

  it('integrates weather & cleanliness into styleEngine recommendations so clean, weather-fit outfits rank higher', () => {
    const garments = [tee, shirt, coat, denim, whiteSneaker, brownLoafer];
    const dirtyTeeLog = createWearLogEntry({
      date: '2026-12-29',
      scenario: 'weekend',
      garmentIds: ['tee'],
    });
    const cleanliness = estimateAllGarmentsCleanliness(garments, {
      wearLogs: [dirtyTeeLog],
      weatherHistoryByDate: { '2026-12-29': { tempC: 30, isRainy: false } },
    });
    expect(cleanliness.tee.level).toBe('needs_wash');

    const rainyCold = makeWeather({
      temperatureC: 7,
      apparentTemperatureC: 5,
      precipitationMm: 5,
      precipitationProbability: 90,
      weatherCode: 61,
    });

    const res = recommendOutfits({
      garments,
      profile: createDefaultUserProfile(),
      wearLogs: [dirtyTeeLog],
      feedback: [],
      scenario: 'work',
      season: 'winter',
      weather: rainyCold,
      cleanlinessByGarmentId: cleanliness,
      limit: 3,
    });

    expect(res.recommendations.length).toBeGreaterThan(0);
    const best = res.recommendations[0];
    // Top pick in 5°C rain should include the coat + clean shirt + brown loafers (not dirty tee or white sneakers)
    expect(best.garmentIds).toContain('coat');
    expect(best.garmentIds).toContain('shirt');
    expect(best.garmentIds).toContain('loafer_b');
    expect(best.garmentIds).not.toContain('tee');
  });
});
