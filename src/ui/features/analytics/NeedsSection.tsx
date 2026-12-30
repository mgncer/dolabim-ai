import React, { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import type { NeedItem } from '../../../core/domain/analytics.ts';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  COLOR_ORDER,
  COLOR_PALETTE,
  CORE_SCENARIOS,
  formatScenarioLabel,
  type GarmentCategory,
  type GarmentColorKey,
  type ScenarioTag,
} from '../../../core/domain/garment.ts';
import {
  analyzeWardrobeGaps,
  type GapSuggestion,
} from '../../../core/services/gapAnalyzer.ts';
import { useWardrobeStore } from '../../state/useWardrobeStore.ts';

export const NeedsSection: React.FC = () => {
  const garments = useWardrobeStore((s) => s.garments);
  const profile = useWardrobeStore((s) => s.profile);
  const wearLogs = useWardrobeStore((s) => s.wearLogs);
  const needs = useWardrobeStore((s) => s.needs);
  const saveNeed = useWardrobeStore((s) => s.saveNeed);
  const deleteNeed = useWardrobeStore((s) => s.deleteNeed);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('bottom_trousers');
  const [suggestedColor, setSuggestedColor] = useState<GarmentColorKey>('beige');
  const [targetScenarios, setTargetScenarios] = useState<ScenarioTag[]>(['work', 'weekend']);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  const analysis = useMemo(
    () => analyzeWardrobeGaps(garments, profile, wearLogs),
    [garments, profile, wearLogs],
  );

  const existingTitleKeys = useMemo(
    () => new Set(needs.map((n) => n.title.trim().toLocaleLowerCase('tr-TR'))),
    [needs],
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('bottom_trousers');
    setSuggestedColor('beige');
    setTargetScenarios(['work', 'weekend']);
    setReason('');
    setFormError(null);
  };

  const handleLoadForEdit = (item: NeedItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setSuggestedColor(item.suggestedColor);
    setTargetScenarios(item.targetScenarios.length > 0 ? item.targetScenarios : ['work']);
    setReason(item.reason);
    setFormError(null);
    window.requestAnimationFrame(() => {
      titleInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      titleInputRef.current?.focus();
    });
  };

  const toggleScenario = (sc: ScenarioTag) => {
    setTargetScenarios((prev) => {
      if (prev.includes(sc)) {
        return prev.length > 1 ? prev.filter((item) => item !== sc) : prev;
      }
      return [...prev, sc];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('İhtiyaç başlığı boş olamaz.');
      return;
    }
    setSaving(true);
    try {
      const existing = editingId ? needs.find((n) => n.id === editingId) : undefined;
      await saveNeed({
        id: editingId ?? undefined,
        title,
        category,
        suggestedColor,
        reason,
        targetScenarios,
        unlockedOutfitsEstimate: existing?.unlockedOutfitsEstimate ?? 0,
      });
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'İhtiyaç kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSuggestion = async (sug: GapSuggestion) => {
    if (addingKey || existingTitleKeys.has(sug.title.trim().toLocaleLowerCase('tr-TR'))) return;
    setAddingKey(sug.key);
    try {
      await saveNeed({
        title: sug.title,
        category: sug.category,
        suggestedColor: sug.suggestedColor,
        reason: sug.reason,
        unlockedOutfitsEstimate: sug.unlockedOutfitsEstimate,
        targetScenarios: sug.targetScenarios,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'İhtiyaç eklenemedi.');
    } finally {
      setAddingKey(null);
    }
  };

  return (
    <section className="mt-6 space-y-6">
      {/* Senaryo Kapsam Özeti */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-warm)]">
            <Target className="h-4 w-4" />
            <span>Boşluk &amp; Kombin Çarpanı Analizi</span>
          </div>
          <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
            Senaryo Bazlı Gardırop Kapsamı
          </h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            {analysis.summaryNote}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {analysis.scenarioCoverages.map((cov) => (
            <div
              key={cov.scenario}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] p-3.5"
            >
              <p className="text-xs text-[var(--ink-muted)]">{cov.label}</p>
              <p className="mt-1 font-editorial text-2xl font-medium text-[var(--ink-primary)] tabular-nums">
                {cov.viableOutfitCount}
                <span className="ml-1 font-sans text-xs font-normal text-[var(--ink-muted)]">
                  uyumlu kombin
                </span>
              </p>
              <p
                className={`mt-1 text-[11px] font-medium ${
                  cov.status === 'strong'
                    ? 'text-[#2E5E4E]'
                    : cov.status === 'moderate'
                      ? 'text-[#72532C]'
                      : 'text-[#8F2D2D]'
                }`}
              >
                {cov.status === 'strong'
                  ? 'Dengeli kapsam'
                  : cov.status === 'moderate'
                    ? 'Geliştirilebilir'
                    : 'Boşluk tespit edildi'}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* En Yüksek Kombin Çarpanlı Eksik Önerileri */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 space-y-4">
        <div>
          <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
            En Yüksek Kombin Çarpanlı Eksikler
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Dolabınızda hâlihazırda eşdeğeri bulunan parçalar elenir; yalnızca mevcut kıyafetlerinizle en fazla yeni kombin açan gerçek boşluklar sıralanır (marka veya alışveriş bağlantısı içermez).
          </p>
        </div>

        {analysis.suggestions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--border-hairline)] p-4 text-sm text-[var(--ink-secondary)]">
            Temel kapsül gardırop omurganız tamamlanmış görünüyor; ek parça önerisi bulunmuyor.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {analysis.suggestions.map((sug) => {
              const alreadyInList = existingTitleKeys.has(
                sug.title.trim().toLocaleLowerCase('tr-TR'),
              );
              const swatch = COLOR_PALETTE[sug.suggestedColor];
              return (
                <li
                  key={sug.key}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <p className="text-sm font-medium text-[var(--ink-primary)]">
                        {sug.title}
                      </p>
                      <span className="rounded-full border border-[#D8C7AE] bg-[#FBF6EE] px-2.5 py-0.5 text-[11px] font-medium text-[#6B502A] tabular-nums">
                        +{sug.unlockedOutfitsEstimate} yeni kombin
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                      {sug.reason}
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      {CATEGORY_LABELS[sug.category]} · Hedef:{' '}
                      {sug.targetScenarios.map(formatScenarioLabel).join(', ')}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={alreadyInList || addingKey === sug.key}
                    onClick={() => void handleAddSuggestion(sug)}
                    className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                      alreadyInList
                        ? 'border border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)] text-[#2E5E4E] cursor-default'
                        : 'bg-[var(--accent-primary)] text-white hover:bg-[#16202F] disabled:opacity-50'
                    }`}
                  >
                    {alreadyInList ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Listede
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        İhtiyaç Listesine Ekle
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Kişisel İhtiyaç Listesi (CRUD) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
                {editingId ? 'İhtiyaç Kaydını Düzenle' : 'Kişisel İhtiyaç Ekle'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Bilinçli planlama için yalnızca gerçekten ihtiyaç duyduğunuz parçaları not alın.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-10 px-2 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4 cursor-pointer"
              >
                İptal
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="need-title" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Parça Tanımı
            </label>
            <input
              ref={titleInputRef}
              id="need-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ör. Siyah Deri Derby Ayakkabı"
              required
              className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="need-cat" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Kategori
              </label>
              <select
                id="need-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as GarmentCategory)}
                className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm"
              >
                {CATEGORY_ORDER.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="need-color" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Hedef Renk
              </label>
              <select
                id="need-color"
                value={suggestedColor}
                onChange={(e) => setSuggestedColor(e.target.value as GarmentColorKey)}
                className="w-full min-h-10 rounded-lg border border-[var(--border-hairline)] bg-white px-3 text-sm"
              >
                {COLOR_ORDER.map((col) => (
                  <option key={col} value={col}>
                    {COLOR_PALETTE[col].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--ink-secondary)]">
              Hedef Senaryolar
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hedef senaryolar">
              {CORE_SCENARIOS.map((sc) => {
                const active = targetScenarios.includes(sc);
                return (
                  <button
                    key={sc}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleScenario(sc)}
                    className={`min-h-10 rounded-full border px-3 text-xs font-medium cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                        : 'border-[var(--border-hairline)] bg-white text-[var(--ink-secondary)]'
                    }`}
                  >
                    {formatScenarioLabel(sc)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="need-reason" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Gerekçe / Not
            </label>
            <textarea
              id="need-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ör. Tiyatro ve özel gün pantolonlarıyla uyumlu resmi ayakkabı eksiğini kapatır."
              className="w-full rounded-lg border border-[var(--border-hairline)] p-2.5 text-sm"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-[#8F2D2D]">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-11 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-medium text-white hover:bg-[#16202F] disabled:opacity-50 cursor-pointer"
          >
            {editingId ? 'İhtiyacı Güncelle' : 'İhtiyaç Listesine Kaydet'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
              Kişisel İhtiyaç Listem ({needs.length})
            </h2>
          </div>

          {needs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-studio-pure)] p-8 text-center">
              <p className="font-editorial text-lg text-[var(--ink-primary)]">
                İhtiyaç listeniz şu an boş
              </p>
              <p className="mt-1.5 text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
                Yukarıdaki boşluk analizinden onayladığınız bir eksiği ekleyebilir veya giriş formundan kendi notunuzu oluşturabilirsiniz.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-studio-pure)]">
              {needs.map((item) => {
                const swatch = COLOR_PALETTE[item.suggestedColor];
                return (
                  <li
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <p className="text-sm font-medium text-[var(--ink-primary)]">
                          {item.title}
                        </p>
                        {item.unlockedOutfitsEstimate > 0 && (
                          <span className="text-[11px] font-medium text-[var(--accent-warm)] tabular-nums">
                            +{item.unlockedOutfitsEstimate} kombin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {item.reason}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {CATEGORY_LABELS[item.category]} · {swatch.label} ·{' '}
                        {item.targetScenarios.map(formatScenarioLabel).join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadForEdit(item)}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[#F3F1EC] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteNeed(item.id);
                          if (editingId === item.id) resetForm();
                        }}
                        aria-label={`${item.title} ihtiyacını sil`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[#8F2D2D] hover:border-[#E2C2C2] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
