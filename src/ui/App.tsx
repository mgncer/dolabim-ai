import React, { useEffect, useState } from 'react';
import { AppShell, type NavTab } from './app/AppShell.tsx';
import { RoadmapPlaceholderView } from './components/RoadmapPlaceholderView.tsx';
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
        <RoadmapPlaceholderView
          phaseLabel="Faz 4'te Açılıyor"
          title="Açıklanabilir Stil Motoru"
          description="Renk armonisi, desen dengesi, mevsim katmanlaması ve profilinize göre her önerinin gerekçesini bir cümleyle açıklayan yerel, API'siz erkek giyim danışmanı."
          deliverables={[
            'İş, Hafta Sonu, Tiyatro ve Özel Gün senaryolarında en az 3 gerekçeli kombin önerisi',
            'Unutulan parçaları öne çıkarma ve Beğen / Beğenme geri bildirim öğrenimi',
            'API gerektirmeden panoya kopyalanan "Harici AI / Claude\'a Danış" gardırop özeti',
          ]}
          onGoToWardrobe={() => setActiveTab('wardrobe')}
        />
      )}
      {activeTab === 'analytics' && <AnalyticsView />}
    </AppShell>
  );
};

export default App;
