import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AppShell, type NavTab } from './app/AppShell.tsx';
import { WardrobeView } from './features/wardrobe/WardrobeView.tsx';
import { useWardrobeStore } from './state/useWardrobeStore.ts';

const StudioView = lazy(() =>
  import('./features/studio/StudioView.tsx').then((m) => ({ default: m.StudioView })),
);
const AdvisorView = lazy(() =>
  import('./features/advisor/AdvisorView.tsx').then((m) => ({ default: m.AdvisorView })),
);
const AnalyticsView = lazy(() =>
  import('./features/analytics/AnalyticsView.tsx').then((m) => ({ default: m.AnalyticsView })),
);
const ProfileBackupView = lazy(() =>
  import('./features/profile/ProfileBackupView.tsx').then((m) => ({
    default: m.ProfileBackupView,
  })),
);
const OnboardingDialog = lazy(() =>
  import('./features/onboarding/OnboardingDialog.tsx').then((m) => ({
    default: m.OnboardingDialog,
  })),
);

const TabLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-[240px] items-center justify-center text-sm text-[var(--ink-muted)]"
  >
    Yükleniyor…
  </div>
);

export const App: React.FC = () => {
  const initialize = useWardrobeStore((s) => s.initialize);
  const initialized = useWardrobeStore((s) => s.initialized);
  const onboardingDismissed = useWardrobeStore((s) => s.onboardingDismissed);
  const setOnboardingDismissed = useWardrobeStore((s) => s.setOnboardingDismissed);
  const [activeTab, setActiveTab] = useState<NavTab>('wardrobe');

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'wardrobe' && (
        <WardrobeView
          onOpenStudio={() => setActiveTab('studio')}
          onOpenAdvisor={() => setActiveTab('advisor')}
          onOpenAnalytics={() => setActiveTab('analytics')}
        />
      )}
      {activeTab !== 'wardrobe' && (
        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'profile' && <ProfileBackupView />}
          {activeTab === 'studio' && <StudioView />}
          {activeTab === 'advisor' && (
            <AdvisorView onOpenStudio={() => setActiveTab('studio')} />
          )}
          {activeTab === 'analytics' && <AnalyticsView />}
        </Suspense>
      )}

      {initialized && !onboardingDismissed && (
        <Suspense fallback={null}>
          <OnboardingDialog
            open={!onboardingDismissed}
            onComplete={() => void setOnboardingDismissed(true)}
          />
        </Suspense>
      )}
    </AppShell>
  );
};

export default App;
