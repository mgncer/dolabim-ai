import React, { useEffect, useState } from 'react';
import { AppShell, type NavTab } from './app/AppShell.tsx';
import { RoadmapPlaceholderView } from './components/RoadmapPlaceholderView.tsx';
import { ProfileBackupView } from './features/profile/ProfileBackupView.tsx';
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
      {activeTab === 'studio' && (
        <RoadmapPlaceholderView
          phaseLabel="Faz 3'te Açılıyor"
          title="Kombin Stüdyosu"
          description="Tüm kıyafetlerinizi ayrı kutular olmadan tek bir saf beyaz tuvalde gerçekçi göreli ölçeklerle bir araya getireceğiniz çalışma alanı bu fazda hazırlanacaktır."
          deliverables={[
            'Kaban > ceket > üst/pantolon > ayakkabı/aksesuar gerçekçi göreli boyutlandırma',
            'Tek tık otomatik dizilim şablonları ve 5+ katman kış kompozisyonu',
            'Dokunmatik sürükle-bırak, döndürme, katman sırası, 20 adımlı geri al ve PNG dışa aktarma',
            'İsteğe bağlı, açıkça etiketlenmiş temsili oran rehberi (sanal giydirme değildir)',
          ]}
          onGoToWardrobe={() => setActiveTab('wardrobe')}
        />
      )}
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
      {activeTab === 'analytics' && (
        <RoadmapPlaceholderView
          phaseLabel="Faz 3 & Faz 4'te Açılıyor"
          title="Giydim, Analiz ve Sadeleştirme"
          description="Kıyafetlerinizin gerçek kullanım sıklığını takip edin, mevsim-duyarlı eleme önerileri alın ve dolabınızda en çok yeni kombin açan eksikleri keşfedin."
          deliverables={[
            'Aynı gün+senaryo+kombin çift kaydını önleyen "Bugün Giydim" günlüğü',
            'En çok / en az giyilenler, unutulan parçalar ve isteğe bağlı giyim başı maliyet',
            'Kışlık parçayı yazın aday göstermeyen mevsim-duyarlı 8 hafta eleme kuralı ve Arşiv akışı',
            'En yüksek kombin çarpanlı eksikleri bulan Boşluk & İhtiyaç Listesi (Faz 4)',
          ]}
          onGoToWardrobe={() => setActiveTab('wardrobe')}
        />
      )}
    </AppShell>
  );
};

export default App;
