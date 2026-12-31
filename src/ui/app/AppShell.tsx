import React, { useEffect, useState } from 'react';
import { BarChart3, Layers, Shirt, Sparkles, User, WifiOff, X } from 'lucide-react';
import { useWardrobeStore } from '../state/useWardrobeStore.ts';

export type NavTab = 'wardrobe' | 'studio' | 'advisor' | 'analytics' | 'profile';

const NAV_ITEMS: ReadonlyArray<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'wardrobe', label: 'Dolap', icon: Shirt },
  { id: 'studio', label: 'Stüdyo', icon: Layers },
  { id: 'advisor', label: 'Öneriler', icon: Sparkles },
  { id: 'analytics', label: 'Analiz', icon: BarChart3 },
  { id: 'profile', label: 'Profil', icon: User },
];

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ activeTab, onSelectTab, children }) => {
  const notice = useWardrobeStore((s) => s.notice);
  const error = useWardrobeStore((s) => s.error);
  const clearNotice = useWardrobeStore((s) => s.clearNotice);
  const clearError = useWardrobeStore((s) => s.clearError);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  // Bildirimler 6 sn sonra kendiliğinden kapanır ve sekme değişince temizlenir.
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(clearNotice, 6000);
    return () => window.clearTimeout(timer);
  }, [notice, clearNotice]);

  useEffect(() => {
    clearNotice();
  }, [activeTab, clearNotice]);

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas-editorial)] text-[var(--ink-primary)] flex">
      {/* Masaüstü Sol Editoryal Navigasyon */}
      <aside className="hidden lg:flex lg:w-[224px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--border-hairline)] lg:bg-[var(--bg-canvas-editorial)] lg:sticky lg:top-0 lg:h-dvh px-5 py-7">
        <div className="mb-10">
          <p className="font-editorial text-2xl font-medium tracking-tight text-[var(--ink-primary)]">
            Dolabım AI
          </p>
          <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            Cihaz İçi Gardırop
          </p>
        </div>

        <nav aria-label="Ana menü" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[var(--ink-primary)] font-medium shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[var(--border-hairline)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[#F1EFEA] hover:text-[var(--ink-primary)] border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-6 border-t border-[var(--border-hairline)] text-[11px] leading-relaxed text-[var(--ink-muted)]">
          Verileriniz yalnızca <strong>bu cihazın tarayıcı hafızasında</strong> saklanır.
          <br />
          PWA · v1.2
        </div>
      </aside>

      {/* Ana İçerik Alanı */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobil Üst Çubuk */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)]/95 backdrop-blur-xs px-4 py-3">
          <span className="font-editorial text-xl font-medium text-[var(--ink-primary)]">
            Dolabım AI
          </span>
          <span className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            v1.2
          </span>
        </header>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 pt-5 sm:pt-8 pb-24 lg:pb-10">
          <div className="mx-auto w-full max-w-[1360px]">
            {isOffline && (
              <div
                role="status"
                aria-live="polite"
                className="mb-4 flex items-center gap-2 rounded-lg border border-[#D8C7AE] bg-[#FBF6EE] px-4 py-2.5 text-xs text-[#5B4323]"
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                <span>Çevrimdışı mod — tüm gardırop verileriniz ve yerel stil motoru cihazınızda çalışmaya devam ediyor.</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-[#E5B8B8] bg-[#FDF2F2] px-4 py-3 text-sm text-[#8B2626]"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={clearError}
                  aria-label="Hata mesajını kapat"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-black/5 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {children}
          </div>
        </main>

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[72px] lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-40 flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-white/98 backdrop-blur-xs px-4 py-2.5 text-sm text-[var(--ink-primary)] shadow-[0_12px_32px_-12px_rgba(24,24,27,0.22)]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={clearNotice}
              aria-label="Bildirimi kapat"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[#F3F1EC] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Mobil Sabit Alt Gezinme Çubuğu */}
        <nav
          aria-label="Alt gezinme çubuğu"
          className="lg:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas-editorial)]/98 backdrop-blur-sm safe-bottom"
        >
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'text-[var(--ink-primary)] font-semibold'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
