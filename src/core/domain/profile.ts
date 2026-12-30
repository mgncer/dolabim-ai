import type { FitType, GarmentColorKey, ScenarioTag } from './garment.ts';

export type AgeRange = '18-24' | '25-34' | '35-44' | '45-54' | '55+';
export type StyleArchetype =
  | 'minimalist'
  | 'classic_tailored'
  | 'smart_casual'
  | 'workwear_heritage'
  | 'street_casual';

export interface UserStyleProfile {
  id: 'default';
  ageRange?: AgeRange;
  heightCm?: number;
  weightKg?: number;
  usualTopSize?: string;
  usualBottomSize?: string;
  usualShoeSize?: string;
  preferredFits: FitType[];
  styleArchetypes: StyleArchetype[];
  likedColors: GarmentColorKey[];
  avoidedColors: GarmentColorKey[];
  avoidedFits: FitType[];
  weeklyLifeMix: {
    workDressCode: 'casual' | 'smart_casual' | 'business_casual' | 'formal';
    workDaysPerWeek: number;
    weekendStyle: 'relaxed' | 'smart_casual' | 'sporty';
    specialOccasionFrequency: 'rare' | 'monthly' | 'weekly';
  };
  cullingThresholds: {
    minWeeksInSeason: number;
    maxWearsToFlag: number;
  };
  updatedAt: string;
}

export interface RecommendationFeedback {
  id: string;
  garmentIdsSignature: string;
  scenario: ScenarioTag;
  vote: 'like' | 'dislike';
  reasonTag?: 'color' | 'fit' | 'formality' | 'season';
  createdAt: string;
}

export function createDefaultUserProfile(nowIso = new Date().toISOString()): UserStyleProfile {
  return {
    id: 'default',
    preferredFits: ['regular'],
    styleArchetypes: ['smart_casual', 'minimalist'],
    likedColors: [],
    avoidedColors: [],
    avoidedFits: [],
    weeklyLifeMix: {
      workDressCode: 'smart_casual',
      workDaysPerWeek: 5,
      weekendStyle: 'relaxed',
      specialOccasionFrequency: 'monthly',
    },
    cullingThresholds: {
      minWeeksInSeason: 8,
      maxWearsToFlag: 1,
    },
    updatedAt: nowIso,
  };
}
