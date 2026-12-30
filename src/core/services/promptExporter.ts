import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  COLOR_PALETTE,
  FABRIC_WEIGHT_LABELS,
  FIT_LABELS,
  formatScenarioLabel,
  PATTERN_LABELS,
  SEASON_LABELS,
  type Garment,
  type ScenarioTag,
  type SeasonTag,
} from '../domain/garment.ts';
import type { StyleArchetype, UserStyleProfile } from '../domain/profile.ts';

export const STYLE_ARCHETYPE_LABELS: Record<StyleArchetype, string> = {
  minimalist: 'Minimalist',
  classic_tailored: 'Klasik Terzi',
  smart_casual: 'Smart-Casual',
  workwear_heritage: 'Workwear / Heritage',
  street_casual: 'Rahat Sokak',
};

export interface ExternalStylistPromptInput {
  garments: readonly Garment[];
  profile: UserStyleProfile;
  scenario: ScenarioTag;
  season: SeasonTag;
  includeBodyMetrics: boolean;
  userNote?: string;
}

/**
 * API anahtarı veya ücretli entegrasyon gerektirmeden, kullanıcının gardırop özetini
 * Claude / Gemini / ChatGPT gibi harici bir asistana yapıştırmak üzere
 * yapılandırılmış Türkçe istem metnine dönüştürür.
 */
export function buildExternalStylistPrompt(input: ExternalStylistPromptInput): string {
  const active = input.garments.filter(
    (g) => g.lifecycleStatus !== 'archived' && g.condition !== 'doesnt_fit',
  );

  const lines: string[] = [
    'Sen deneyimli bir erkek giyim stil danışmanısın. Önceliğin yeni alışveriş önermek değil, mevcut dolabımdaki parçalarla en uyumlu kombinleri kurmak.',
    '',
    `Hedef Senaryo: ${formatScenarioLabel(input.scenario)}`,
    `Mevsim: ${SEASON_LABELS[input.season]}`,
  ];

  if (input.userNote?.trim()) {
    lines.push(`Özel Notum: ${input.userNote.trim()}`);
  }

  lines.push('', '--- Stil Tercihlerim ---');
  if (input.profile.styleArchetypes.length > 0) {
    lines.push(
      `Tarz: ${input.profile.styleArchetypes.map((a) => STYLE_ARCHETYPE_LABELS[a]).join(', ')}`,
    );
  }
  if (input.profile.preferredFits.length > 0) {
    lines.push(
      `Tercih Edilen Kalıplar: ${input.profile.preferredFits.map((f) => FIT_LABELS[f]).join(', ')}`,
    );
  }
  if (input.profile.likedColors.length > 0) {
    lines.push(
      `Sevdiğim Renkler: ${input.profile.likedColors.map((c) => COLOR_PALETTE[c].label).join(', ')}`,
    );
  }
  if (input.profile.avoidedColors.length > 0) {
    lines.push(
      `Kaçındığım Renkler: ${input.profile.avoidedColors.map((c) => COLOR_PALETTE[c].label).join(', ')}`,
    );
  }
  if (input.profile.avoidedFits.length > 0) {
    lines.push(
      `Kaçındığım Kalıplar: ${input.profile.avoidedFits.map((f) => FIT_LABELS[f]).join(', ')}`,
    );
  }

  if (input.includeBodyMetrics) {
    const metrics: string[] = [];
    if (input.profile.ageRange) metrics.push(`Yaş aralığı: ${input.profile.ageRange}`);
    if (input.profile.heightCm) metrics.push(`Boy: ${input.profile.heightCm} cm`);
    if (input.profile.weightKg) metrics.push(`Kilo: ${input.profile.weightKg} kg`);
    if (input.profile.usualTopSize) metrics.push(`Üst beden: ${input.profile.usualTopSize}`);
    if (input.profile.usualBottomSize) metrics.push(`Alt beden: ${input.profile.usualBottomSize}`);
    if (input.profile.usualShoeSize) metrics.push(`Ayakkabı: ${input.profile.usualShoeSize}`);

    if (metrics.length > 0) {
      lines.push('', '--- Vücut & Beden Bilgilerim (Paylaşım Onaylı) ---', metrics.join(' | '));
    }
  }

  lines.push('', `--- Mevcut Aktif Gardırobum (${active.length} parça) ---`);

  for (const cat of CATEGORY_ORDER) {
    const group = active.filter((g) => g.category === cat);
    if (group.length === 0) continue;
    lines.push(`\n[${CATEGORY_LABELS[cat]}]`);
    for (const g of group) {
      const details = [
        COLOR_PALETTE[g.primaryColor].label,
        PATTERN_LABELS[g.pattern],
        FIT_LABELS[g.fit],
        `${FABRIC_WEIGHT_LABELS[g.fabricWeight]} kumaş`,
        `mevsim: ${g.seasons.map((s) => SEASON_LABELS[s]).join('/')}`,
      ];
      if (g.lifecycleStatus === 'try_30_days') details.push('30 gün denemede');
      lines.push(`- ${g.name} (${details.join(', ')})`);
    }
  }

  lines.push(
    '',
    '--- İsteğim ---',
    '1. Yalnızca yukarıdaki parçalardan 3 farklı kombin öner.',
    '2. Her kombinin renk, desen, katmanlama ve vücut oranı açısından neden uyumlu olduğunu 1-2 cümleyle açıkla.',
    '3. Varsa kombin çeşitliliğini en çok artıracak en fazla 1 gerçek eksik parçayı (marka belirtmeden) not et.',
  );

  return lines.join('\n');
}
