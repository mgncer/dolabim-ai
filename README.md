# Dolabım AI (v1.2)

Mevcut erkek gardırobunuzu en verimli biçimde değerlendirmeniz için tasarlanmış, **tamamen cihaz içi, ücretsiz, gizlilik odaklı ve çevrimdışı kurulabilir (PWA)** dijital gardırop, kombin stüdyosu ve açıklanabilir stil asistanı.

Canlı Uygulama: **https://mgncer.github.io/dolabim-ai/**

Ücretli API, abonelik veya zorunlu bulut hesabı gerektirmez. Tüm fotoğraflarınız ve verileriniz yalnızca tarayıcınızın yerel hafızasında saklanır ve fotoğraflar dahil tek dosya (`.dolabim.zip`) olarak yedeklenebilir.

## Temel Özellikler

- **Dijital Gardırop (`Dolap`) & Bugün Ne Giysem?:**
  - 12 parçalık gerçekçi stüdyo görselli (şeffaf PNG) başlangıç erkek gardırop kataloğu (beyaz tişört ve desenli jakar triko dahil).
  - **Bugün Ne Giysem? & Günlük Hava Durumu:** Konum (GPS), Türkiye şehir listesi veya çevrimdışı manuel hava seçimiyle Open-Meteo üzerinden günlük sıcaklık, hissedilen derece ve yağış verisini çeker; tek dokunuşla güne uygun kombin önerir.
  - **Kirlilik & Bakım Tahmini:** Giyilme sıklığına, giyildiği günkü hava sıcaklığına ve yağış durumuna göre her parçanın yıkama veya havalandırma/dinlendirme ihtiyacını hesaplar (`Sepete Al` / `Yıkandı İşaretle`).
  - Tekli veya toplu fotoğraf yükleme (mobilde kamera + galeri), otomatik baskın renk önerisi, kategori/renk/mevsim/kalıp/durum filtreleri.
- **Tarayıcı İçi Ücretsiz Yerel Arka Plan Silme (`Kesim Stüdyosu`):**
  - Adanmış Web Worker içinde `onnxruntime-web` (WebGPU → WASM SIMD otomatik geçişli) + Cache API önbellekli `BritishWerewolf/U-2-Netp` / `BritishWerewolf/IS-Net` segmentasyonu.
  - Beyaz kumaş & açık erişimli **İç Detay Koruma** anahtarı (kemer/çanta sapı gibi kapalı iç boşluklar için hızlı kapatma ipucuyla), tek tık **Otomatik Hizala (Eğim Düzelt)**, otomatik kırpma, manuel döndürme, tahribatsız **Sil / Geri Getir** maske fırçası (Undo/Redo), **Perde / Yan Yana** karşılaştırma ve Beyaz / Koyu Antrasit / Dama zemin kontrolü.
- **Kombin Stüdyosu (`Stüdyo`):**
  - Ayrı kutular olmadan tek bir saf beyaz (`#FFFFFF`, `1200×1600`) tuvalde gerçekçi göreli boyutlandırma (`kaban > ceket > üst/pantolon > ayakkabı/aksesuar`).
  - Çoklu parça seçici (`Seçilenleri Ekle`), 3 tek tık dizilim şablonu (*Editoryal Dikey*, *Flat-Lay Dergi*, *5+ Katman Kış*), dokunmatik/fare sürükle-bırak, ölçek, döndürme, katman sırası, 20 adımlı Geri Al/İleri Al, isteğe bağlı *"Temsili Oran Rehberi — Sanal Giydirme Değildir"* silüeti ve doğrudan yüksek çözünürlüklü PNG dışa aktarma.
- **Açıklanabilir Erkek Giyim Stil Motoru (`Öneriler`):**
  - Renk armonisi, desen dengesi, mevsim/gramaj katmanlaması, günlük hava durumu (sıcaklık/yağış/rüzgâr), parça temizlik durumu, senaryo/resmiyet uyumu, vücut oranı & profil tercihleri, unutulan/30 gün dene rotasyonu ve Beğen/Beğenme geri bildirim ağırlıklarıyla çalışan yerel, deterministik kural motoru (`AdvisorPort`).
  - Her öneride net Türkçe gerekçe, şeffaf puan dağılımı, tam okunabilir tıklanabilir parça listesi, tek tık **Stüdyo'da Aç** ve **Bugün Giydim**.
  - API gerektirmeyen **Harici AI / Claude'a Danış (Panoya Kopyala)** gardırop özeti dışa aktarıcısı (vücut ölçüleri gizlilik gereği varsayılan kapalı).
- **Giydim, Analiz, Sadeleştirme ve İhtiyaçlar (`Analiz`):**
  - Aynı gün + senaryo + parça kümesinde çift kaydı önleyen, aynı gün farklı senaryolara izin veren **Giydim** günlüğü (geçmişe dönük ekleme/düzenleme destekli).
  - En çok/en az giyilenler, unutulan parçalar, kombin çeşitliliği ve isteğe bağlı giyim başı maliyet.
  - **Mevsim-Duyarlı Sadeleştirme:** Kışlık kabanı yazın aday göstermeyen, özel gün parçalarını yıllık ayrı değerlendiren ve yeterli veri olmadan yapay aday uydurmayan kural motoru + *İlk Gün Hızlı Tarama* ve silmeden geri alınabilir Arşiv'e taşıyan `Tut / 30 Gün Dene / Bağışla / Sat` akışı.
  - **Boşluk & İhtiyaç Analizi (`İhtiyaçlar`):** Dolapta olmayan ve eklendiğinde en fazla yeni kombin açacak eksikleri (kombin çarpanı) hesaplayan analiz + kişisel İhtiyaç Listesi (marka/alışveriş bağlantısı içermez).
- **Kişisel Stil & Vücut Profili, Rehber ve Tam Yedek (`Profil`):**
  - 3 adımlı ilk açılış başlangıç rehberi, PWA ana ekrana kurulum yardımcısı ve 30 günlük yedek hatırlatması.
  - İsteğe bağlı yaş aralığı, boy, kilo, bedenler, stil arketipleri, tercih/kaçınılan kalıp ve renkler, haftalık yaşam dağılımı.
  - Fotoğraflar dahil tek dosya `.dolabim.zip` dışa aktarma, bütünlük doğrulama ve atomik `Temiz Geri Yükle` / `Birleştir` içe aktarma.
- **Kurulabilir Çevrimdışı PWA & Sıfır-Kurulum Yayınlama:**
  - `manifest.webmanifest`, PNG/maskable ikonlar ve tüm tembel (lazy) sekme paketlerini (`sw-assets.json`) arka planda önbelleğe alan kök/alt-dizin uyumlu Service Worker (`public/sw.js`).
  - GitHub Pages (`.github/workflows/deploy-pages.yml`), Firebase Hosting (`firebase.json`, `pnpm deploy:firebase`), opsiyonel local-first Firebase adaptör iskeleti (`src/adapters/firebase/`, `firebase/firestore.rules`) ve Capacitor Android/iOS geçiş taslağı (`capacitor.config.ts`).

## Mimari Yapı

```text
src/
├── core/                  # %100 saf TypeScript iş mantığı (React/DOM/Dexie/localStorage bağımsız)
│   ├── domain/            # Garment, Outfit, WearLog, UserStyleProfile, NeedItem, Backup
│   ├── ports/             # Repository/UoW, BackupPort, SegmentationPort, AdvisorPort
│   └── services/          # colorClassifier, wardrobeFilter, maskPostProcessor,
│                          # canvasLayoutEngine, wearLogRules, cullingEngine,
│                          # styleEngine, weatherRules, laundryEstimator,
│                          # promptExporter, gapAnalyzer
├── adapters/
│   ├── storage/           # Dexie v2 (IndexedDB), BlobUrlCache, fflate ZIP backup, catalogSeeder
│   ├── vision/            # ONNX Web Worker, Cache API model loader, cutoutComposer, outfitCanvasExporter
│   ├── weather/           # API anahtarsız Open-Meteo günlük hava durumu + GPS/şehir/manuel adaptörü
│   └── firebase/          # Opsiyonel local-first Firebase/Firestore adaptör iskeleti (SDK bağımlılıksız)
└── ui/                    # React 19 + Tailwind CSS v4 + Zustand (React.lazy code-splitting, mobil öncelikli)
```

## Kurulum ve Çalıştırma

Gereksinimler: **Node.js 22+** ve **pnpm** (veya npm).

```bash
# 1. Bağımlılıkları kur (postinstall otomatik olarak ORT WASM dosyalarını public/ort/ altına kopyalar)
pnpm install

# 2. Geliştirme sunucusunu başlat
pnpm dev

# 3. Tip kontrolü ve tüm otomatik testleri çalıştır (14 test dosyası, 36 test)
pnpm typecheck
pnpm test

# 4. Üretim derlemesi ve PWA (Service Worker aktif) yerel önizleme
pnpm build
pnpm preview
```

## Sıfır-Kurulum Yayınlama & Mobil Geçiş

Node.js kurulu olmayan iş bilgisayarından veya telefondan PWA olarak kullanmak, GitHub Pages / Firebase Hosting yayınlamak ya da Capacitor ile Android/iOS paketlemek için [docs/deploy-and-mobile.md](docs/deploy-and-mobile.md) rehberine bakın.

## Lisans Özeti

Tüm kullanılan kütüphane ve açık kaynak segmentasyon modelleri (`MIT`, `Apache-2.0`, `ISC`) ticari ve kişisel kullanıma uygundur; ayrıntılı karar ve doğrulama geçmişi [NOTLAR.md](NOTLAR.md) ve [docs/design-v1.md](docs/design-v1.md) dosyalarında yer alır.
