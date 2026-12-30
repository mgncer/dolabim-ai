import React, { useEffect, useState } from 'react';
import { Save, User } from 'lucide-react';
import {
  COLOR_ORDER,
  COLOR_PALETTE,
  FIT_LABELS,
  type FitType,
  type GarmentColorKey,
} from '../../../core/domain/garment.ts';
import type {
  AgeRange,
  StyleArchetype,
  UserStyleProfile,
} from '../../../core/domain/profile.ts';
import { STYLE_ARCHETYPE_LABELS } from '../../../core/services/promptExporter.ts';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';

const AGE_RANGES: readonly AgeRange[] = ['18-24', '25-34', '35-44', '45-54', '55+'];
const FIT_TYPES: readonly FitType[] = ['slim', 'regular', 'relaxed'];
const STYLE_ARCHETYPES: readonly StyleArchetype[] = [
  'minimalist',
  'classic_tailored',
  'smart_casual',
  'workwear_heritage',
  'street_casual',
];

export const StyleProfileSection: React.FC = () => {
  const profile = useWardrobeStore((s) => s.profile);
  const updateProfile = useWardrobeStore((s) => s.updateProfile);

  const [ageRange, setAgeRange] = useState<AgeRange | ''>(profile.ageRange ?? '');
  const [heightCm, setHeightCm] = useState<string>(profile.heightCm ? String(profile.heightCm) : '');
  const [weightKg, setWeightKg] = useState<string>(profile.weightKg ? String(profile.weightKg) : '');
  const [usualTopSize, setUsualTopSize] = useState<string>(profile.usualTopSize ?? '');
  const [usualBottomSize, setUsualBottomSize] = useState<string>(profile.usualBottomSize ?? '');
  const [usualShoeSize, setUsualShoeSize] = useState<string>(profile.usualShoeSize ?? '');

  const [preferredFits, setPreferredFits] = useState<FitType[]>(profile.preferredFits);
  const [avoidedFits, setAvoidedFits] = useState<FitType[]>(profile.avoidedFits);
  const [styleArchetypes, setStyleArchetypes] = useState<StyleArchetype[]>(profile.styleArchetypes);
  const [likedColors, setLikedColors] = useState<GarmentColorKey[]>(profile.likedColors);
  const [avoidedColors, setAvoidedColors] = useState<GarmentColorKey[]>(profile.avoidedColors);

  const [workDressCode, setWorkDressCode] = useState<UserStyleProfile['weeklyLifeMix']['workDressCode']>(
    profile.weeklyLifeMix.workDressCode,
  );
  const [workDaysPerWeek, setWorkDaysPerWeek] = useState<number>(profile.weeklyLifeMix.workDaysPerWeek);
  const [weekendStyle, setWeekendStyle] = useState<UserStyleProfile['weeklyLifeMix']['weekendStyle']>(
    profile.weeklyLifeMix.weekendStyle,
  );
  const [specialOccasionFrequency, setSpecialOccasionFrequency] = useState<
    UserStyleProfile['weeklyLifeMix']['specialOccasionFrequency']
  >(profile.weeklyLifeMix.specialOccasionFrequency);

  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setAgeRange(profile.ageRange ?? '');
    setHeightCm(profile.heightCm ? String(profile.heightCm) : '');
    setWeightKg(profile.weightKg ? String(profile.weightKg) : '');
    setUsualTopSize(profile.usualTopSize ?? '');
    setUsualBottomSize(profile.usualBottomSize ?? '');
    setUsualShoeSize(profile.usualShoeSize ?? '');
    setPreferredFits(profile.preferredFits);
    setAvoidedFits(profile.avoidedFits);
    setStyleArchetypes(profile.styleArchetypes);
    setLikedColors(profile.likedColors);
    setAvoidedColors(profile.avoidedColors);
    setWorkDressCode(profile.weeklyLifeMix.workDressCode);
    setWorkDaysPerWeek(profile.weeklyLifeMix.workDaysPerWeek);
    setWeekendStyle(profile.weeklyLifeMix.weekendStyle);
    setSpecialOccasionFrequency(profile.weeklyLifeMix.specialOccasionFrequency);
    // Sync form only when persisted profile timestamp changes so unrelated refreshes do not wipe edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.updatedAt]);

  const togglePreferredFit = (fit: FitType) => {
    setPreferredFits((prev) =>
      prev.includes(fit) ? prev.filter((f) => f !== fit) : [...prev, fit],
    );
    setAvoidedFits((prev) => prev.filter((f) => f !== fit));
  };

  const toggleAvoidedFit = (fit: FitType) => {
    setAvoidedFits((prev) =>
      prev.includes(fit) ? prev.filter((f) => f !== fit) : [...prev, fit],
    );
    setPreferredFits((prev) => prev.filter((f) => f !== fit));
  };

  const toggleArchetype = (arch: StyleArchetype) => {
    setStyleArchetypes((prev) =>
      prev.includes(arch) ? prev.filter((a) => a !== arch) : [...prev, arch],
    );
  };

  const toggleLikedColor = (color: GarmentColorKey) => {
    setLikedColors((prev) =>
      prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color],
    );
    setAvoidedColors((prev) => prev.filter((c) => c !== color));
  };

  const toggleAvoidedColor = (color: GarmentColorKey) => {
    setAvoidedColors((prev) =>
      prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color],
    );
    setLikedColors((prev) => prev.filter((c) => c !== color));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const parsedHeight = heightCm.trim() ? Number(heightCm.trim()) : undefined;
    const parsedWeight = weightKg.trim() ? Number(weightKg.trim()) : undefined;

    if (
      parsedHeight !== undefined &&
      (!Number.isFinite(parsedHeight) || parsedHeight < 130 || parsedHeight > 230)
    ) {
      setValidationError('Boy değeri 130 ile 230 cm arasında olmalıdır.');
      return;
    }
    if (
      parsedWeight !== undefined &&
      (!Number.isFinite(parsedWeight) || parsedWeight < 40 || parsedWeight > 200)
    ) {
      setValidationError('Kilo değeri 40 ile 200 kg arasında olmalıdır.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        ...profile,
        ageRange: ageRange || undefined,
        heightCm: parsedHeight,
        weightKg: parsedWeight,
        usualTopSize: usualTopSize.trim() || undefined,
        usualBottomSize: usualBottomSize.trim() || undefined,
        usualShoeSize: usualShoeSize.trim() || undefined,
        preferredFits,
        avoidedFits,
        styleArchetypes,
        likedColors,
        avoidedColors,
        weeklyLifeMix: {
          workDressCode,
          workDaysPerWeek: Math.max(0, Math.min(7, Math.round(workDaysPerWeek))),
          weekendStyle,
          specialOccasionFrequency,
        },
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Profil kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      noValidate
      className="rounded-xl border border-[var(--border-hairline)] bg-white p-5 space-y-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
            <User className="h-4 w-4 text-[var(--accent-warm)]" />
            <h2>Kişisel Stil &amp; Vücut Profili</h2>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)] leading-relaxed">
            Tüm alanlar isteğe bağlıdır ve yalnızca bu cihazda (IndexedDB) saklanır. Stil motoru vücut oranı, kalıp ve renk tercihlerinizi bu profile göre dengeler.
          </p>
        </div>
      </div>

      {/* Vücut ve Beden */}
      <fieldset className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
        <legend className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Vücut &amp; Beden Bilgileri (İsteğe Bağlı)
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="prof-age" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Yaş Aralığı
            </label>
            <select
              id="prof-age"
              value={ageRange}
              onChange={(e) => setAgeRange(e.target.value as AgeRange | '')}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm text-[var(--ink-primary)]"
            >
              <option value="">Belirtmek istemiyorum</option>
              {AGE_RANGES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prof-height" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Boy (cm)
            </label>
            <input
              id="prof-height"
              type="number"
              step="any"
              min={130}
              max={230}
              placeholder="Ör. 178"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prof-weight" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Kilo (kg)
            </label>
            <input
              id="prof-weight"
              type="number"
              step="any"
              min={40}
              max={200}
              placeholder="Ör. 76"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="prof-top-size" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Üst Beden
            </label>
            <input
              id="prof-top-size"
              type="text"
              placeholder="Ör. M veya 48"
              value={usualTopSize}
              onChange={(e) => setUsualTopSize(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prof-bottom-size" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Alt Beden
            </label>
            <input
              id="prof-bottom-size"
              type="text"
              placeholder="Ör. 32/32"
              value={usualBottomSize}
              onChange={(e) => setUsualBottomSize(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prof-shoe-size" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Ayakkabı Numarası
            </label>
            <input
              id="prof-shoe-size"
              type="text"
              placeholder="Ör. 42"
              value={usualShoeSize}
              onChange={(e) => setUsualShoeSize(e.target.value)}
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"
            />
          </div>
        </div>
      </fieldset>

      {/* Tarz ve Kalıp Tercihleri */}
      <fieldset className="space-y-4 border-t border-[var(--border-hairline)] pt-4">
        <legend className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Tarz &amp; Kalıp Tercihleri
        </legend>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--ink-secondary)]">
            Stil Arketipleri
          </span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Stil arketipleri">
            {STYLE_ARCHETYPES.map((arch) => {
              const active = styleArchetypes.includes(arch);
              return (
                <button
                  key={arch}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleArchetype(arch)}
                  className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                      : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                  }`}
                >
                  {STYLE_ARCHETYPE_LABELS[arch]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--ink-secondary)]">
              Tercih Edilen Kalıplar
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tercih edilen kalıplar">
              {FIT_TYPES.map((fit) => {
                const active = preferredFits.includes(fit);
                return (
                  <button
                    key={fit}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePreferredFit(fit)}
                    className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[#F1F3F6] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {FIT_LABELS[fit]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--ink-secondary)]">
              Kaçınılan Kalıplar (önerilerden hariç tutulur)
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Kaçınılan kalıplar">
              {FIT_TYPES.map((fit) => {
                const active = avoidedFits.includes(fit);
                return (
                  <button
                    key={fit}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAvoidedFit(fit)}
                    className={`min-h-10 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#C89B9B] bg-[#FDF2F2] text-[#8F2D2D]'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {FIT_LABELS[fit]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </fieldset>

      {/* Renk Tercihleri */}
      <fieldset className="space-y-4 border-t border-[var(--border-hairline)] pt-4">
        <legend className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Renk Tercihleri
        </legend>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--ink-secondary)]">
            Sevdiğim Renkler (öncelik verilir)
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sevdiğim renkler">
            {COLOR_ORDER.map((color) => {
              const active = likedColors.includes(color);
              const entry = COLOR_PALETTE[color];
              return (
                <button
                  key={`like_${color}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleLikedColor(color)}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[#F1F3F6] text-[var(--accent-primary)] font-medium'
                      : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: entry.hex }}
                  />
                  {entry.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--ink-secondary)]">
            Kaçındığım Renkler (önerilerden elenir)
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kaçındığım renkler">
            {COLOR_ORDER.map((color) => {
              const active = avoidedColors.includes(color);
              const entry = COLOR_PALETTE[color];
              return (
                <button
                  key={`avoid_${color}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleAvoidedColor(color)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C89B9B] bg-[#FDF2F2] text-[#8F2D2D] font-medium'
                      : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: entry.hex }}
                  />
                  {entry.label}
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>

      {/* Haftalık Yaşam Dağılımı */}
      <fieldset className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
        <legend className="text-xs font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Haftalık Yaşam Dağılımı
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="prof-work-code" className="block text-xs font-medium text-[var(--ink-secondary)]">
              İş Giyim Kodu
            </label>
            <select
              id="prof-work-code"
              value={workDressCode}
              onChange={(e) =>
                setWorkDressCode(e.target.value as UserStyleProfile['weeklyLifeMix']['workDressCode'])
              }
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm"
            >
              <option value="casual">Rahat / Casual</option>
              <option value="smart_casual">Smart-Casual</option>
              <option value="business_casual">Business Casual</option>
              <option value="formal">Resmi / Takım</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prof-work-days" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Haftada İş Günü Sayısı ({workDaysPerWeek})
            </label>
            <input
              id="prof-work-days"
              type="range"
              min={0}
              max={7}
              value={workDaysPerWeek}
              onChange={(e) => setWorkDaysPerWeek(Number(e.target.value))}
              className="w-full h-10 accent-[var(--accent-primary)]"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prof-weekend" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Hafta Sonu Tarzı
            </label>
            <select
              id="prof-weekend"
              value={weekendStyle}
              onChange={(e) =>
                setWeekendStyle(e.target.value as UserStyleProfile['weeklyLifeMix']['weekendStyle'])
              }
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm"
            >
              <option value="relaxed">Rahat / Relaxed</option>
              <option value="smart_casual">Smart-Casual</option>
              <option value="sporty">Spor / Aktif</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prof-special" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Tiyatro / Özel Gün Sıklığı
            </label>
            <select
              id="prof-special"
              value={specialOccasionFrequency}
              onChange={(e) =>
                setSpecialOccasionFrequency(
                  e.target.value as UserStyleProfile['weeklyLifeMix']['specialOccasionFrequency'],
                )
              }
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm"
            >
              <option value="rare">Nadir (yılda birkaç kez)</option>
              <option value="monthly">Aylık</option>
              <option value="weekly">Haftalık</option>
            </select>
          </div>
        </div>
      </fieldset>

      {validationError && (
        <p role="alert" className="text-xs text-[#8F2D2D]">
          {validationError}
        </p>
      )}

      <div className="flex items-center justify-end border-t border-[var(--border-hairline)] pt-4">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-medium text-white hover:bg-[#16202F] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Save className="h-4 w-4" />
          Profili Kaydet
        </button>
      </div>
    </form>
  );
};
