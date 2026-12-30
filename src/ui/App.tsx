import React, { useEffect, useState } from 'react';
import { AppShell, type NavTab } from './app/AppShell.tsx';
import { AdvisorView } from './features/advisor/AdvisorView.tsx';
import { AnalyticsView } from './features/analytics/AnalyticsView.tsx';
import { ProfileBackupView } from './features/profile/ProfileBackupView.tsx';
import { StudioView } from './features/studio/StudioView.tsx';
import { WardrobeView } from './features/wardrobe/WardrobeView.tsx';
import { useWardrobeStore } from './state/useWardrobeStore.ts';

export const App: React.FC = () => {
  const initialize = useWardrobeStore((s) => s.initialize);
  const [activeTab, setActiveTab] = useState<NavTab>('wardrobe');

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'wardrobe' && <WardrobeView />}
      {activeTab === 'profile' && <ProfileBackupView />}
      {activeTab === 'studio' && <StudioView />}
      {activeTab === 'advisor' && (
        <AdvisorView onOpenStudio={() => setActiveTab('studio')} />
      )}
      {activeTab === 'analytics' && <AnalyticsView />}
    </AppShell>
  );
};

export default App;
