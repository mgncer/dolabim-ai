# Dolabım AI — Tasarım ve Mimari Dokümanı (v1.0)

**Durum:** Onay Bekliyor (Faz 0 Çıktısı — Henüz Uygulama Kodu Yazılmadı)  
**Tarih:** 30 Aralık 2026  
**Hedef Platform:** Mobil Öncelikli Web Uygulaması & Kurulabilir PWA (İleride Capacitor + Firebase entegrasyonuna hazır)

---

## 1. Ürün Vizyonu ve Temel Amaç

**Dolabım AI**, erkek kullanıcıların mevcut kıyafetlerini fotoğraflayarak dijitalleştirmesini, kendi vücut/stil profillerine uygun kombinler üretmesini, giyim sıklığını takip ederek atıl parçaları sadeleştirmesini ve gardıroplarındaki gerçek yapısal eksikleri görmesini sağlayan **cihaz içi (local-first), gizlilik odaklı** bir dijital gardırop ve stil asistanıdır.

Uygulama yeni alışveriş yaptırmayı değil, **mevcut gardırobu en yüksek verimle değerlendirmeyi** hedefler ve şu 5 soruya doğrudan yanıt verir:
1. **Dolabımda ne var?** (Şeffaf arka planlı, temiz etiketlenmiş dijital envanter)
2. **Neyi ne sıklıkla giyiyorum, neyi dolaptan çıkarmalıyım?** (Giydim günlüğü, giyim başı maliyet ve mevsim-duyarlı eleme akışı)
3. **Elimdekilerle hangi iyi kombinleri yapabilirim?** (Tek beyaz tuvalde Kombin Stüdyosu + açıklanabilir Erkek Stil Motoru)
4. **Gerçekten neye ihtiyacım var?** (En çok yeni kombin kilidi açacak parçayı bulan Boşluk & İhtiyaç Analizi)
5. **Yaşıma, boyuma, kiloma ve tarzıma göre hangi kombinasyonları deneyebilirim?** (Kişisel Stil & Vücut Profili oran kuralları)

### 1.1 Hedefler, Kapsam Dışı (Non-Goals) ve Karşıt Hedefler (Anti-Goals)

- **Hedefler (v1 Kapsamı):**
  - Sıfır sunucu maliyetiyle tarayıcı içinde çalışan gerçek şeffaf PNG üretimi (WASM/WebGPU segmentasyon + tahribatsız Sil/Geri Getir maske fırçası + döndürme/kırpma + orijinalle karşılaştırma).
  - 50–100 parçayı yormadan eklemeyi sağlayan toplu fotoğraf kuyruğu, otomatik baskın renk önerisi ve hızlı etiketleme.
  - Tüm verilerin ve yüksek çözünürlüklü görsellerin `IndexedDB` üzerinde kalıcı tutulması ve tek dosyalık (`.dolabim.zip`) tam yedek dışa/içe aktarımı.
  - İlk açılışta beyaz tişört ve desenli triko dahil **12 parçalık gerçekçi stüdyo görselli (şeffaf PNG) erkek gardırop kataloğu** ile anında deneyimlenebilme.
- **Kapsam Dışı (v1 Non-Goals):**
  - Zorunlu kullanıcı hesabı, bulut senkronizasyonu ve cihazlar arası anlık eşitleme (mimari `Repository` portları buna hazır bırakılır, uygulama içi bulut bağlantısı v2'ye ertelenir).
  - Yapay zekâ tabanlı foto-gerçekçi sanal giydirme (3B VTON / vücuda kumaş bükme) ve perspektif/ütü düzeltme.
- **Karşıt Hedefler (Anti-Goals — Teknik Olarak Çalışsa Bile Başarısızlık Sayılacaklar):**
  - Fotoğrafları `localStorage` içine Base64 olarak kaydetmek (kota aşımı ve veri kaybı riski nedeniyle kesinlikle yasak).
  - Kural tabanlı deterministik stil önerilerini kullanıcıya sahte biçimde *"Yapay Zekâ senin için düşündü"* diye sunmak (**Dürüstlük İlkesi:** ML etiketi yalnızca gerçekten nöral model çalıştıran arka plan silme modülünde kullanılır; öneri motoru **"Açıklanabilir Stil Motoru"** olarak adlandırılır).
  - Katlanmış veya görünmeyen kıyafet kısımlarını üretken modellerle uydurmak.
  - Mağaza linki, marka reklamı veya satın alma yönlendirmesi göstermek.
  - Çalışmayan veya taslak halindeki bir düğmeyi aktifmiş gibi arayüzde bırakmak.

---

## 2. Kesinleştirilmiş Mimari Kararlar ve Değerlendirilen Alternatifler

Planlama öncesinde üç ana eksende alternatifler değerlendirilmiş ve aşağıdaki **A kararları** kesinleştirilmiştir:

| Karar Ekseni | Seçilen Yaklaşım (Kesinleşen) | Elenen Alternatifler ve Elenme Nedeni |
|---|---|---|
| **1. Web → Mobil Yolu** | **A — React 19 + TypeScript + Vite + Tailwind CSS v4 PWA + Ayrıştırılmış `src/core/`** | *B (Next.js SSR):* Cihaz içi IndexedDB/WASM ağırlıklı bir uygulamada gereksiz sunucu karmaşıklığı yaratır, Capacitor paketlemesini zorlaştırır.<br>*C ( Doğrudan React Native):* Web/masaüstü kombin tuvali ve hızlı tarayıcı içi doğrulama döngüsünü yavaşlatır. |
| **2. Arka Plan Silme** | **A — Tarayıcı İçi Ücretsiz Yerel AI Segmentasyon (ONNX/WASM-WebGPU, İndirme Göstergeli & Önbellekli) + Sil/Geri Getir Fırçası + Kırpma/Döndürme + Karşılaştırma** | *B (Ücretli Bulut API — remove.bg vb.):* Gizlilik ve sıfır ücret kuralını ihlal eder.<br>*C (Yalnızca Renk Eşikleme / Flood-Fill):* Desenli triko, gölgeli zemin ve beyaz kıyafetlerde yetersiz kalır. |
| **3. v1 Kapsamı** | **A — Tam Entegre v1 Veri Modeli:** Gardırop + Stüdyo + Giydim + Eleme/Arşiv + Boşluk/İhtiyaç Analizi + Stil & Vücut Profili | *B (Sadece Dolap ve Tuval):* Ürünün temel değer önerisi olan *"mevcut dolabı verimli kullanma ve sadeleştirme"* döngüsünü eksik bırakır. |

### 2.1 İki v3 Gereksinim Metni Arasındaki İnce Noktaların Mimari Uzlaşısı

Ana geliştirme istemi ile ekli referans doküman (`Dolabim_AI_prompt_v3.md`) arasındaki iki ince fark hiçbir gereksinim kaybı olmadan şu şekilde uzlaştırılmıştır:
1. **Temsili Erkek Silüeti vs Sanal Giydirme:** Foto-gerçekçi sanal giydirme (AI VTON) v1 dışındadır. Buna karşılık Kombin Stüdyosu'nda varsayılan olarak **kapalı** gelen, kullanıcı isterse tek dokunuşla tuval zemininin altına açabileceği **yüzü belirsiz minimalist vektör (SVG) erkek oran rehberi** yer alır. Üzerinde açıkça *"Temsili Oran Rehberi — Sanal Giydirme Değildir"* etiketi bulunur; dışa aktarılan PNG'ye dahil edilip edilmeyeceği seçilebilir.
2. **Faz Yapısı ve `NOTLAR.md`:** Referans dokümandaki tüm kabul kriterleri (20 parça kalıcılık/yedek testi, beyaz tişört + desenli triko dahil 10 gerçek görsel segmentasyon testi, 5 katmanlı 3+ kombin testi, kışlık parçanın yazın elenmeye aday olmaması, her senaryoda gerekçeli 3+ öneri, mobil taşmasızlık) korunarak **4 Fazlı Uygulama Yol Haritası** altında birleştirilmiştir. Proje kök dizininde kararların ve açık maddelerin izlendiği `NOTLAR.md` dosyası Faz 1 başlangıcından itibaren canlı tutulacaktır.

---

## 3. Görsel Tasarım Sistemi (Sakin, Minimalist Erkek Moda Editoryali)

Whering, Indyx ve Stylebook'un işlevsel hızından ve modern erkek giyim dergilerinin (Mr Porter Journal, Kinfolk) sakin boşluk disiplininden ilham alır; hiçbirini kopyalamaz.

### 3.1 Tasarım İlkeleri
- **Çerçevesiz Vitrin:** Kıyafetler kalın kart kenarlıkları veya gölgeli kutular içine hapsedilmez; saf beyaz vitrin blokları üzerinde, geniş nefes payıyla sergilenir.
- **Sıfır Görsel Gürültü:** Gökkuşağı renkli kategori rozetleri, yanıp sönen bildirim noktaları, üst üste binmiş kartlar kullanılmaz. Durum bilgileri tipografik hiyerarşi ve ince monokrom etiketlerle verilir.
- **Mobil Öncelikli Tek El Ergonomisi:** Birincil eylemler ve gezinme ekranın alt erişim kuşağında yer alır; tüm dokunma hedefleri en az `44 × 44 px` boyutundadır.

### 3.2 Renk ve Tipografi Token'ları
- **Zeminler:**
  - `--bg-canvas-editorial`: `#FAF9F6` (Sıcak Galeri Kırık Beyazı — genel uygulama kabuğu)
  - `--bg-studio-pure`: `#FFFFFF` (Saf Stüdyo Beyazı — kıyafet vitrin hücreleri ve Kombin Stüdyosu birleşik tuvali)
  - `--bg-contrast-check`: `#1E2024` (Koyu Antrasit — yalnızca beyaz kıyafetlerin kesim kontrolü ve maske fırçası önizlemesi için tek tıkla değiştirilen kontrol zemini)
- **Metin ve Çizgiler:**
  - `--ink-primary`: `#18181B` (Derin Kömür)
  - `--ink-secondary`: `#52525B` (Nötr Taş Grisi)
  - `--ink-muted`: `#71717A`
  - `--border-hairline`: `#E7E5E0` (`1px` ince editoryal ayırıcı)
- **Vurgu:**
  - `--accent-primary`: `#1E293B` (Gece Laciverti — birincil butonlar ve aktif durumlar)
  - `--accent-warm`: `#8C6D46` (Sıcak Bronz — favori, unutulan parça vurgusu ve ince detaylar)
- **Tipografi (Tam Türkçe Karakter `ğ, ü, ş, ı, İ, ö, ç` Uyumlu):**
  - Editoryal Bölüm Başlıkları: `'Newsreader'` veya `'Fraunces'` (serif, `-0.02em` harf aralığı)
  - Arayüz, Etiketler ve Sayısal Veriler: `'Plus Jakarta Sans'` / sistem yedekli sans-serif (`tabular-nums` sayı hizalaması ile maliyet ve istatistiklerde kusursuz okunabilirlik)

### 3.3 Bilgi Mimarisi ve Gezinme
- **Mobil (`< 768px`):** Sabit 5 sekmeli yalın Alt Gezinme Çubuğu (`padding-bottom: env(safe-area-inset-bottom)`):
  1. **Dolap** — Filtrelenebilir kıyafet ızgarası, tekli/toplu fotoğraf ekleme, hızlı etiketleme kuyruğu
  2. **Stüdyo** — Tek beyaz tuvalde Kombin Stüdyosu ve kayıtlı kombinler galerisi
  3. **Öneriler** — Senaryo bazlı açıklanabilir kombin önerileri, stil ipuçları ve *"Harici AI'ya Danış"* pano özeti
  4. **Analiz** — *"Giydim"* takvimi/günlüğü, kullanım istatistikleri, Eleme/Sadeleştirme akışı ve İhtiyaç Listesi
  5. **Profil** — Vücut & stil profili, tam yedek dışa/içe aktarma, yerel AI model önbellek durumu
- **Masaüstü (`>= 1024px`):** Sol kenarda `220px` sabit editoryal navigasyon sütunu; Kombin Stüdyosu'nda 3 sütunlu profesyonel çalışma tezgâhı *(Sol: filtreli mini gardırop seçici | Orta: `3:4` geniş beyaz kombin tuvali | Sağ: katman sırası, otomatik dizilim şablonları ve kaydet/dışa aktar paneli)*.
- **Modern Web Platformu Standartları:** Modal pencereler ve alt çekmeceler için yerel HTML `<dialog>` (`showModal()`, `overscroll-behavior: contain`), filtre menüleri için yerel `popover` API ve duyarlı kıyafet ızgarası için CSS Container Queries (`@container`) kullanılır.

---

## 4. Katmanlı Yazılım Mimarisi (`core/` Ayrıştırması)

İleride **Capacitor** (iOS/Android yerel paketleme) ve **Firebase** (Auth + Firestore + Storage) geçişinde arayüz veya iş kurallarını yeniden yazmamak için **Ports & Adapters (Hexagonal)** mimarisi uygulanır.

```
dolabim-ai/
├── docs/
│   └── design-v1.md                  # Bu tasarım ve mimari spesifikasyonu
├── NOTLAR.md                         # Fazlar arası kararlar, test bulguları ve açık işler
├── public/
│   ├── catalog/                      # 12 parçalık başlangıç şeffaf PNG stüdyo kataloğu
│   └── icons/                        # PWA uygulama ikonları ve maskable ikonlar
├── src/
│   ├── core/                         # SAF TYPESCRIPT — React, DOM veya IndexedDB içermez!
│   │   ├── domain/                   # Veri modelleri, enum'lar ve şema doğrulayıcılar
│   │   │   ├── garment.ts
│   │   │   ├── outfit.ts
│   │   │   ├── wearLog.ts
│   │   │   ├── profile.ts
│   │   │   └── analytics.ts
│   │   ├── ports/                    # Değiştirilebilir dış dünya sözleşmeleri (Interfaces)
│   │   │   ├── repositories.ts       # GarmentRepo, OutfitRepo, WearLogRepo, ProfileRepo, BlobStore
│   │   │   ├── segmentationPort.ts   # Arka plan silme soyutlaması
│   │   │   ├── styleAdvisorPort.ts   # Kural motoru + gelecekteki AI sağlayıcı arayüzü
│   │   │   └── backupPort.ts         # Tam yedek dışa/içe aktarma sözleşmesi
│   │   └── services/                 # %100 birim testli saf iş mantığı
│   │       ├── menswearStyleEngine.ts
│   │       ├── canvasLayoutEngine.ts
│   │       ├── wearLogRules.ts
│   │       ├── cullingEngine.ts
│   │       ├── gapAnalysisEngine.ts
│   │       └── aiClipboardFormatter.ts
│   ├── adapters/                     # Tarayıcı / Cihaz somut uygulamaları
│   │   ├── storage/
│   │   │   ├── db.ts                 # Dexie (IndexedDB) şeması ve sürüm göçleri (migrations)
│   │   │   ├── indexedDbRepos.ts     # Repository portlarının IndexedDB uygulaması
│   │   │   ├── zipBackupAdapter.ts   # fflate ile JSON + PNG/JPEG Blob tek dosya (.dolabim.zip) yedek
│   │   │   └── catalogSeeder.ts      # İlk açılış 12 parçalık örnek katalog yükleyici
│   │   └── vision/
│   │       ├── segmentation.worker.ts# Web Worker içinde ONNX/WASM-WebGPU çıkarımı
│   │       ├── onnxSegmenterAdapter.ts
│   │       ├── maskPostProcessor.ts  # İç detay/beyaz kumaş koruma + alpha bounding-box kırpma
│   │       ├── dominantColor.ts      # LAB uzayında baskın kıyafet rengi çıkarımı
│   │       └── maskBrushEngine.ts    # Tahribatsız Sil/Geri Getir Canvas maske motoru
│   └── ui/                           # React 19 + Tailwind CSS v4 Görünüm Katmanı
│       ├── app/                      # Kabuk, yönlendirme ve alt/yan navigasyon
│       ├── state/                    # Zustand mağazaları (core servislerini çağırır)
│       ├── components/               # Ortak editoryal bileşenler (<dialog>, slider, vb.)
│       └── features/
│           ├── wardrobe/             # Dolap, toplu yükleme, fotoğraf işleme atölyesi
│           ├── studio/               # Birleşik beyaz tuval Kombin Stüdyosu
│           ├── advisor/              # Öneriler, beğen/beğenme, panoya stil özeti
│           ├── analytics/            # Giydim kaydı, analiz, sadeleştirme, ihtiyaç listesi
│           └── profile/              # Stil & vücut profili, yedekleme ve PWA yönetimi
└── tests/
    ├── core/                         # Vitest birim testleri (stil, eleme, giydim, boşluk analizi)
    └── integration/                  # IndexedDB kalıcılık, ZIP yedek ve görsel boru hattı testleri
```

---

## 5. Veri Modeli ve IndexedDB Şeması (`src/core/domain/`)

Tüm kimlikler `crypto.randomUUID()` ile üretilir. İkili görsel verileri (`Blob`) Base64'e çevrilmeden doğrudan IndexedDB `blobs` tablosunda saklanır; arayüzde bellek sızıntısını önleyen yönetimli `URL.createObjectURL` önbelleğiyle gösterilir.

### 5.1 Kıyafet Parçası (`Garment`)
```ts
export type GarmentCategory =
  | 'outerwear_coat'    // Palto, kaban, trençkot
  | 'outerwear_jacket'  // Blazer, tek ceket, mont, overshirt
  | 'top_shirt'         // Gömlek, polo
  | 'top_knit'          // Triko, kazak, hırka, sweatshirt
  | 'top_tshirt'        // Tişört, atlet
  | 'bottom_trousers'   // Kumaş pantolon, chino
  | 'bottom_denim'      // Jean / denim, şort
  | 'footwear'          // Loafer, derby, bot, sneaker
  | 'accessory';        // Kemer, saat, kravat, atkı, çanta

export type GarmentColorKey =
  | 'white' | 'cream' | 'beige' | 'camel' | 'brown'
  | 'navy' | 'light_blue' | 'indigo' | 'charcoal' | 'grey'
  | 'black' | 'olive' | 'burgundy' | 'terracotta' | 'multi';

export type GarmentPattern =
  | 'solid' | 'striped' | 'checked' | 'jacquard_knit' | 'textured' | 'graphic';

export type SeasonTag = 'spring' | 'summer' | 'autumn' | 'winter';
export type FabricWeight = 'light' | 'medium' | 'heavy';
export type FitType = 'slim' | 'regular' | 'relaxed';
export type FormalityLevel = 1 | 2 | 3 | 4 | 5; // 1: Ev/Spor, 2: Hafta sonu, 3: Smart-Casual, 4: İş/Tiyatro, 5: Resmi/Özel Gün
export type ScenarioTag = 'work' | 'weekend' | 'theater' | 'special' | string;

export type LifecycleStatus =
  | 'active'          // Aktif dolapta
  | 'cull_candidate'  // Elenmeye aday
  | 'try_30_days'     // 30 gün deneme süresinde
  | 'archived';       // Arşivde (silinmez, geri alınabilir)

export type ArchiveReason = 'donate' | 'sell' | 'seasonal_store' | 'worn_out';
export type PhysicalCondition = 'good' | 'worn' | 'doesnt_fit' | 'laundry';

export interface Garment {
  id: string;
  name: string;                        // Örn: "Açık Mavi Oxford Gömlek"
  category: GarmentCategory;
  primaryColor: GarmentColorKey;       // Fotoğraftan otomatik önerilir, düzeltilebilir
  primaryColorHex: string;             // Örn: "#CFE2F3"
  secondaryColor?: GarmentColorKey;
  pattern: GarmentPattern;
  seasons: SeasonTag[];                // En az 1 mevsim
  fabricWeight: FabricWeight;
  fit: FitType;
  formality: FormalityLevel;
  scenarios: ScenarioTag[];            // İş, hafta sonu, tiyatro, özel gün + kullanıcı etiketleri
  isFavorite: boolean;
  lifecycleStatus: LifecycleStatus;
  archiveReason?: ArchiveReason;
  cullTrialStartedAt?: string;         // ISO tarih ("30 Gün Dene" başlangıcı)
  condition: PhysicalCondition;
  // İsteğe bağlı alanlar
  brand?: string;
  sizeLabel?: string;                  // Örn: "M", "48", "32/32", "42"
  purchasePrice?: number;              // TL veya seçili para birimi (Giyim Başı Maliyet için)
  notes?: string;
  // Görsel referansları (IndexedDB blobs tablosu anahtarları)
  originalImageBlobId: string;         // Ham fotoğraf her zaman korunur
  processedImageBlobId: string;        // Şeffaf kırpılmış nihai PNG
  alphaMaskBlobId?: string;            // Tahribatsız Sil/Geri Getir fırçası için saklanan maske
  rotationDeg: number;                 // Manuel döndürme açısı
  cropBox?: { x: number; y: number; width: number; height: number };
  aspectRatio: number;                 // Genişlik / yükseklik (tuval ölçeklemesi için)
  isSeedCatalog?: boolean;             // Başlangıç kataloğu parçası mı?
  createdAt: string;
  updatedAt: string;
}
```

### 5.2 Kombin ve Katman Yerleşimi (`Outfit` & `OutfitLayer`)
```ts
export interface OutfitLayer {
  layerId: string;
  garmentId: string;
  // 1200x1600 sanal tuval üzerinde normalize koordinatlar (0..1) — her ekran boyutunda kaymasız çizim
  x: number;           // Merkez X (0..1)
  y: number;           // Merkez Y (0..1)
  scale: number;       // Kategori bazlı gerçekçi baz boyuta çarpan (varsayılan 1.0, aralık 0.4..2.2)
  rotationDeg: number; // -180..180
  zIndex: number;      // Katman sırası
}

export interface Outfit {
  id: string;
  name: string;
  layers: OutfitLayer[];               // Tek beyaz tuval üzerindeki tüm parçalar
  scenarios: ScenarioTag[];            // İş, hafta sonu, tiyatro, özel gün + özel etiketler
  seasons: SeasonTag[];
  isFavorite: boolean;
  showSilhouetteGuide: boolean;        // Temsili oran rehberi tercihi
  previewBlobId?: string;              // Galeri hızlı görünümü için üretilen PNG önbelleği
  sourceAdvisorExplanation?: string;   // Öneri motorundan kaydedildiyse uyum açıklaması
  createdAt: string;
  updatedAt: string;
}
```

### 5.3 "Giydim" Kaydı (`WearLog`)
```ts
export interface WearLog {
  id: string;
  date: string;                        // "YYYY-MM-DD" yerel tarih
  scenario: ScenarioTag;               // 'work' | 'weekend' | 'theater' | 'special' | özel
  outfitId?: string;                   // Kombinden işaretlendiyse
  garmentIds: string[];                // Sıralı tekil parça ID listesi (tek parça giyimi de destekler)
  signatureKey: string;                // `${date}::${scenario}::${sortedGarmentIds.join(',')}` -> Çift kayıt önleyici!
  notes?: string;
  createdAt: string;
}
```
> **Akıllı Tekillik Kuralı:** `signatureKey` üzerinde benzersizlik kontrolü yapılır. Aynı tarihte, aynı kullanım senaryosunda aynı kombin (veya aynı parça kümesi) ikinci kez kaydedilmek istenirse sistem çift kayıt açmaz ve *"Bu kombini bugün bu senaryo için zaten kaydettiniz. Mevcut kaydı düzenlemek ister misiniz?"* uyarısını gösterir. Ancak **aynı gün farklı senaryolara** (örneğin gündüz `İş`, akşam `Tiyatro`) tam izin verir.

### 5.4 Kişisel Stil & Vücut Profili (`UserStyleProfile`) ve Geri Bildirimler
```ts
export interface UserStyleProfile {
  id: 'default';
  ageRange?: '18-24' | '25-34' | '35-44' | '45-54' | '55+';
  heightCm?: number;
  weightKg?: number;
  usualTopSize?: string;
  usualBottomSize?: string;
  usualShoeSize?: string;
  preferredFits: FitType[];            // ['regular', 'relaxed'] vb.
  styleArchetypes: ('minimalist' | 'classic_tailored' | 'smart_casual' | 'workwear_heritage' | 'street_casual')[];
  likedColors: GarmentColorKey[];
  avoidedColors: GarmentColorKey[];
  avoidedFits: FitType[];
  weeklyLifeMix: {
    workDressCode: 'casual' | 'smart_casual' | 'business_casual' | 'formal';
    workDaysPerWeek: number;           // 0..7
    weekendStyle: 'relaxed' | 'smart_casual' | 'sporty';
    specialOccasionFrequency: 'rare' | 'monthly' | 'weekly';
  };
  cullingThresholds: {
    minWeeksInSeason: number;          // Varsayılan: 8 hafta
    maxWearsToFlag: number;            // Varsayılan: 1 giyim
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
```

### 5.5 IndexedDB (`Dexie`) Tabloları ve Tek Dosya Yedek Formatı
- **Veritabanı Adı:** `DolabimAIDB` (Sürüm `1`)
  - `garments`: `id, category, primaryColor, lifecycleStatus, condition, isFavorite, updatedAt, *seasons, *scenarios`
  - `outfits`: `id, isFavorite, updatedAt, *scenarios, *seasons`
  - `wearLogs`: `id, &signatureKey, date, scenario, outfitId, *garmentIds`
  - `profile`: `id`
  - `feedback`: `id, garmentIdsSignature, scenario, vote`
  - `blobs`: `id, mimeType, sizeBytes, createdAt` (`Blob` nesnesi doğrudan saklanır)
- **Tam Yedek Dışa/İçe Aktarma (`.dolabim.zip`):**
  - `fflate` ile tarayıcı belleğinde akışlı olarak üretilir:
    - `manifest.json` (şema sürümü, dışa aktarma tarihi, kayıt sayıları ve bütünlük özeti)
    - `data.json` (`garments`, `outfits`, `wearLogs`, `profile`, `feedback`)
    - `blobs/<blobId>.png` ve `blobs/<blobId>.jpg` (tüm orijinal fotoğraflar, işlenmiş şeffaf PNG'ler ve maskeler)
  - İçe aktarmada önce şema doğrulanır; kullanıcıya *"Mevcut verilerle birleştir"* veya *"Temiz geri yükle"* seçeneği açık onay diyaloğuyla sunulur.

---

## 6. Modül Detay Tasarımları

### 6.1 Tarayıcı İçi Görsel İşleme ve Beyaz Kıyafet Koruma Boru Hattı
1. **Fotoğraf Rehberi & Toplu Kuyruk:** Yükleme ekranında (mobilde `<input type="file" accept="image/*" capture="environment">` kamera + galeri çoklu seçim desteği) kısa görsel çekim ipucu yer alır: *"Özellikle beyaz ve krem kıyafetleri koyu/zıt renkli bir zeminde, gölgesiz düz ışıkta tepeden veya askıda çekin."* Kullanıcı 20–50 fotoğrafı tek seferde sürükleyip bırakabilir; fotoğraflar arka planda sırayla işlenirken kullanıcı kategori/renk etiketlerini hızlı klavye veya tek dokunuş çipleriyle onaylar.
2. **Ön İşleme:** EXIF yönelimi düzeltilir. Orijinal fotoğraf IndexedDB'ye saklanır; segmentasyon ve tuval performansı için çalışma kopyası uzun kenarı en fazla `1600px` olacak şekilde orantılı ölçeklenir.
3. **Web Worker İçinde Ücretsiz Yerel AI Segmentasyon:**
   - Ana iş parçacığını (UI) dondurmamak için adanmış Module Web Worker içinde `@huggingface/transformers` + `onnxruntime-web` çalıştırılır.
   - Tarayıcıda `navigator.gpu` destekleniyorsa **WebGPU**, aksi halde veya cihaz kaybında otomatik olarak **WASM SIMD** arka ucuna düşülür.
   - **Birincil Model:** `BritishWerewolf/IS-Net` (`Apache-2.0` lisanslı DIS / IS-Net genel nesne ve tekstil segmentasyon modeli) — yaka, kol ağzı, düğme ve triko konturlarında yüksek keskinlik sağlar. Düşük bellekli mobil cihazlar için otomatik/seçilebilir hafif yedek olarak `BritishWerewolf/U-2-Netp` (`~4.7 MB`, `Apache-2.0`) tanımlanır.
   - **İndirme Göstergesi ve Önbellek:** Model yalnızca kullanıcı ilk kez arka plan silme istediğinde indirilir, `ReadableStream` üzerinden gerçek zamanlı indirme yüzdesi (`%` ve `MB`) gösterilir ve tarayıcı **Cache API** içinde saklanarak sonraki girişlerde çevrimdışı anında yüklenir.
4. **Beyaz Kıyafet, Düğme ve İç Detay Koruma (Post-Processing):**
   - Ham olasılık maskesinde kıyafet dış konturu içindeki kapalı iç boşluklar (örneğin beyaz tişörtün parlak göğüs bölgesi, sedef düğmeler, kontrast jakar desenleri) bağlı bileşen analizi (exterior background flood-fill) ile taranır; yalnızca dış kenardan ulaşılabilen arka plan şeffaflaştırılır, iç kumaş dokusu korunur *(askı boşluğu veya kol altı açıklığı gerektiğinde Sil fırçasıyla tek dokunuşta açılabilir)*.
5. **Otomatik Kırpma/Hizalama, Manuel Döndürme ve Baskın Renk:**
   - Şeffaf olmayan piksellerin sınır kutusu (alpha bounding box) hesaplanır, `%4` güvenli kenar boşluğu bırakılarak otomatik kırpılır; görünmeyen veya katlanmış hiçbir detay yapay olarak tamamlanmaz.
   - Maskelenmiş kıyafet piksellerinin merkez bölgesinden (kenar yansımalarını dışlayarak) **CIE LAB** renk uzayında kümeleme yapılarak `GarmentColorKey` otomatik önerilir.
6. **Karşılaştırma ve Tahribatsız Sil / Geri Getir Maske Fırçası:**
   - Onay ekranında **Orijinal ↔ İşlenmiş Kaydırmalı Perde (Slider)** ve **Yan Yana** görünüm bulunur.
   - Kontrol zemini tek tıkla **Saf Beyaz (`#FFFFFF`)**, **Koyu Antrasit (`#1E2024`)** ve **Şeffaflık Daması** arasında değiştirilebilir (beyaz tişörtteki kenar taşmalarını koyu zeminde anında görmek için).
   - **Maske Fırçası:** Boyut (`8px – 80px`) ve kenar yumuşaklığı ayarlanabilir **Sil (Erase)** ve **Geri Getir (Restore)** fırçası doğrudan `alphaMask` katmanını günceller ve orijinal fotoğraftan pikselleri kayıpsız geri çağırır (`Undo/Redo` destekli).

### 6.2 Kombin Stüdyosu (Tek Beyaz Tuval & Gerçekçi Göreli Boyutlar)
- **Birleşik Beyaz Tuval:** Parça başına ayrı kutu veya ızgara hücresi yoktur. Tüm parçalar `1200 × 1600 px` (`3:4`) sanal koordinatlı tek bir `#FFFFFF` tuval üzerinde şeffaf katmanlar olarak serbestçe konumlanır.
- **Gerçekçi Göreli Boyut Tablosu (`scale = 1.0` iken parça yüksekliğinin tuval yüksekliğine oranı):**

| Kategori | Tuval Yükseklik Oranı | Varsayılan Katman (`zIndex`) | Giyim Mantığı |
|---|---|---|---|
| Uzun Kaban / Palto (`outerwear_coat`) | `%54` | `50` | En dış ve en uzun katman |
| Ceket / Blazer / Mont (`outerwear_jacket`) | `%42` | `40` | Üst giyimin üzerinde dış katman |
| Gömlek / Triko / Tişört (`top_*`) | `%36` | `30` | Gövde ana katmanı (pantolonla hafif örtüşebilir) |
| Pantolon / Jean / Chino (`bottom_*`) | `%48` | `20` | Belden bileğe alt katman |
| Ayakkabı (`footwear`) | `%17` | `25` | Paça altında gerçekçi ayak ölçeği |
| Aksesuar (`accessory`) | `%11 – %20` | `60` | Kemer/saat/atkı alt tipine göre en üst vurgu katmanı |

- **Tek Tık Otomatik Dizilim Şablonları:**
  1. *Editoryal Dikey (Silüet Hizalı):* Üst, alt, dış giyim ve ayakkabıyı insan boy oranında dikey eksende, hafif doğal katman örtüşmesiyle dizer.
  2. *Flat-Lay Dergi Kompozisyonu:* Dış giyim/ceket hafif yanda, üst-alt merkezde, ayakkabı ve aksesuar dengeli yan boşlukta olacak şekilde dergi çekimi estetiğinde yerleştirir.
  3. *5+ Katman Kış Dizilimi:* Tişört + gömlek/triko + ceket/palto + pantolon + ayakkabı/aksesuar katmanlarının hiçbirinin diğerini tamamen kapatmadan görünmesini sağlayan kademeli (staggered) yerleşim.
- **Tuval Kontrolleri:** Birleşik Pointer Events ile pürüzsüz dokunmatik/fare sürükleme, orantılı büyütme/küçültme, döndürme, katman sırası (*Öne Getir / Arkaya Gönder*), 20 adımlı *Geri Al / İleri Al*, *Sıfırla*, *Temsili Oran Rehberi Aç/Kapat*, *Kombin Kaydet* ve doğrudan HTML5 Canvas üzerinden filigransız yüksek çözünürlüklü (`1200×1600` PNG) **Görsel Dışa Aktar**.

### 6.3 Açıklanabilir Erkek Giyim Stil Motoru (`menswearStyleEngine.ts`)
`StyleAdvisorPort` arayüzü arkasında çalışan, tamamen ücretsiz, çevrimdışı ve deterministik puanlama + gerekçe üretme motorudur:
- **Sert Eleme Filtreleri (Hard Constraints):**
  - `condition === 'laundry' || condition === 'doesnt_fit'` veya `lifecycleStatus === 'archived'` olan parçalar öneriye alınmaz.
  - Kullanıcının profilinde `avoidedColors` veya `avoidedFits` içinde işaretlediği parçalar (kullanıcı açıkça seçmedikçe) elenir.
  - En az 1 üst + 1 alt + 1 ayakkabı bulunmadan eksik kombin önerilmez.
- **Uyum Puanlama Bileşenleri (`0 – 100` Puan):**
  1. *Renk Armonisi (`30p`):* Klasik erkek giyim palet matrisi (lacivert + taş/bej/beyaz/kahve, zeytin + ekru/indigo, antrasit + açık mavi/bordo, en fazla 1 güçlü vurgu rengi + nötr omurga kuralı; lacivert-siyah aşırı yakın karanlık ton çakışması uyarısı).
  2. *Desen Dengesi (`15p`):* İki büyük/yoğun desenli parçanın (örn. jakarlı triko + ekose gömlek) üst üste gelmesini cezalandırır; *"1 desenli odak parça + düz dokulu tamamlayıcılar"* kuralını ödüllendirir.
  3. *Mevsim ve Kumaş Kalınlığı Katmanlaması (`20p`):* İçten dışa artan gramaj kuralı (`light` tişört/gömlek → `medium` triko/blazer → `heavy` yün kaban); yaz senaryosunda ağır yünleri dışlar.
  4. *Senaryo ve Resmiyet Tutarlılığı (`20p`):* `İş`, `Hafta Sonu`, `Tiyatro` ve `Özel Gün` resmiyet aralıklarına uyum; örneğin resmi kumaş pantolonla aşırı spor parça uyumsuzluğunu engeller.
  5. *Vücut Oranı & Profil Uyumu (`10p`):* Boy/kilo ve kalıp tercihlerine göre oran dengesi (örneğin `slim` alt ile aşırı hacimli üst yerine dengeli `regular` geçişler; boyu kesmeyen dikey ton sürekliliği önerileri).
  6. *Unutulan Parça & Rotasyon Bonusu (`+15p`) ve Geri Bildirim Ağırlığı (`±20p`):* Son 30+ gündür giyilmeyen veya `"30 Gün Dene"` durumundaki uyumlu parçalara öncelik verir; önceki `Beğen / Beğenme` oylarına göre renk/kalıp ikililerinin ağırlığını günceller.
- **Tek Cümlelik Türkçe Açıklama Üretici:** Her öneri en yüksek katkı yapan 2 kuralı birleştirerek doğal bir gerekçe sunar *(Örn: "Lacivert desenli trikoyu düz taş chino ve kahve loafer ile dengeleyerek Tiyatro akşamına uygun, 42 gündür giymediğin trikoyu değerlendiren smart-casual bir görünüm kuruldu.")*.
- **"Harici AI Stilistine / Claude'a Danış" (Sıfır API — Panoya Kopyala):** Kullanıcının aktif kıyafet envanterini, senaryosunu ve *yalnızca kullanıcı onay kutusunu işaretlerse* boy/kilo/yaş ölçülerini yapılandırılmış bir danışman istemine dönüştürüp tek tıkla panoya kopyalar.

### 6.4 Dolap Sadeleştirme (Eleme/Arşiv) ve Boşluk/İhtiyaç Analizi
- **Dolap Sadeleştirme (`cullingEngine.ts`):**
  1. *İlk Gün Hızlı Tarama:* Yeni kurulmuş dolapta geçmiş giyim verisi yokken kart-kart 3 soruluk hızlı tarama: *"Son 12 ayda giydin mi?"*, *"Üstüne tam oluyor mu?"*, *"Bugün mağazada görsen yine alır mıydın?"*.
  2. *Mevsim-Duyarlı Sürekli Aday Kuralı:* Parçanın **kendi aktif mevsiminde** dolapta en az `8 hafta` (ayarlanabilir) geçmiş olmasına rağmen `<= 1 kez` giyilmiş olması şartı aranır. **Kışlık palto yaz aylarında asla elenmeye aday gösterilmez.** `Özel Gün` parçaları standart haftalık sıklık kuralından muaftır (yıllık bazda ayrı değerlendirilir). Takip süresi eşikten kısaysa sistem aday uydurmaz; *"Analiz için henüz yeterli mevsimsel kullanım verisi birikmedi"* mesajını gösterir.
  3. *Karar Akışı:* `Tut` | `30 Gün Dene` (öneri motorunda öne çıkarılır) | `Bağışla` | `Sat`. Son iki karar parçayı silmez, neden etiketiyle **Arşiv**'e taşır ve tek tıkla geri alınabilir.
- **Boşluk ve İhtiyaç Analizi (`gapAnalysisEngine.ts`):**
  - Mevcut aktif dolapta `İş`, `Hafta Sonu`, `Tiyatro` ve `Özel Gün` senaryolarının her birinde kaç geçerli kombin üretilebildiğini simüle eder.
  - Standart erkek kapsül arketipleri üzerinden simülasyon yaparak **"En Yüksek Kombin Çarpanlı Eksik Parça"** hesabını çıkarır *(Örn: "Dolabında 5 gömlek/triko var ancak yalnızca 1 koyu jean bulunuyor; 1 adet taş/bej chino pantolon eklemek İş ve Hafta Sonu senaryolarında +9 yeni kombin açar")*. Kullanıcı onayladığı tespitleri kişisel **İhtiyaç Listesi**'ne ekler; marka veya mağaza linki sunulmaz.

---

## 7. Başlangıç Örnek Erkek Gardırop Kataloğu (12 Parça)

Uygulama ilk açıldığında boş bir ekran yerine tüm özellikleri (beyaz parça, desenli triko, 5 katmanlı tuval, 4 senaryo önerisi) anında kanıtlayan **12 parçalık şeffaf PNG stüdyo kataloğu** yüklü gelir:

1. **Beyaz Ağır Gramaj Bisiklet Yaka Tişört** (`top_tshirt`, beyaz, düz, 4 mevsim)
2. **Lacivert-Ekru İskandinav Jakar Desenli Merinos Triko** (`top_knit`, lacivert/ekru, desenli triko, sonbahar/kış)
3. **Açık Mavi Oxford Düğmeli Gömlek** (`top_shirt`, açık mavi, düz dokulu, 4 mevsim)
4. **Gece Laciverti Astarsız Yün Tek Ceket / Blazer** (`outerwear_jacket`, lacivert, düz, ilkbahar/sonbahar/kış)
5. **Devetüyü (Camel) Klasik Yün Kaban** (`outerwear_coat`, camel, düz, kış — *5. dış katman testi*)
6. **Zeytin Yeşili Pamuklu Twill Overshirt** (`outerwear_jacket`, zeytin, düz, ilkbahar/sonbahar)
7. **Taş / Bej Chino Pantolon** (`bottom_trousers`, taş/bej, düz, ilkbahar/yaz/sonbahar)
8. **Koyu İndigo Selvedge Jean** (`bottom_denim`, indigo, düz, 4 mevsim)
9. **Antrasit Yün Kumaş Pantolon** (`bottom_trousers`, antrasit, düz, sonbahar/kış/ilkbahar)
10. **Koyu Kahve Süet Loafer Ayakkabı** (`footwear`, kahve, düz, ilkbahar/yaz/sonbahar)
11. **Beyaz Minimalist Deri Sneaker** (`footwear`, beyaz, düz, 4 mevsim)
12. **Koyu Kahve Gümüş Tokalı Deri Kemer** (`accessory`, kahve, düz, 4 mevsim)

*(Kullanıcı tek tıkla örnek kataloğu gizleyebilir, silebilir veya kendi dolabıyla birlikte kullanabilir.)*

---

## 8. Kütüphane ve Model Lisans Matrisi

*"Gereksiz bağımlılık ekleme; kullanılacak her model ve kütüphanenin lisansını yaz"* kuralı gereği tüm bağımlılıklar ticari ve kişisel kullanıma tam açık (`MIT` / `Apache-2.0` / `ISC`) lisanslardan seçilmiştir. `AGPL-3.0` veya `Non-Commercial` (`briaai/RMBG-1.4`) bileşenler **kullanılmamıştır**.

| Bileşen / Model | Amaç | Sürüm | Lisans |
|---|---|---|---|
| `react` & `react-dom` | Arayüz bileşen ağacı | `^19.3.x` | `MIT` |
| `typescript` | Tip güvenliği ve `core/` sözleşmeleri | `^5.8.x` | `Apache-2.0` |
| `vite` | Hızlı geliştirme sunucusu ve ES modül paketleyici | `^8.4.x` | `MIT` |
| `tailwindcss` | Yardımcı CSS sistemi ve tasarım token'ları | `^4.3.x` | `MIT` |
| `dexie` | IndexedDB sarmalayıcı (Blob ve indeksli sorgu desteği) | `^4.4.x` | `Apache-2.0` |
| `zustand` | Hafif, şablonsuz UI durum yönetimi | `^5.1.x` | `MIT` |
| `fflate` | Hızlı, sıfır bağımlılıklı ZIP yedekleme/açma | `^0.8.x` | `MIT` |
| `lucide-react` | Minimalist çizgisel ikon seti | `^1.96.x` | `ISC` |
| `@huggingface/transformers` | Tarayıcı içi ONNX model yükleme ve önbellekleme | `^4.4.x` | `Apache-2.0` |
| `onnxruntime-web` | WebGPU ve WASM SIMD çıkarım çalışma zamanı | `^1.31.x` | `MIT` |
| **Model:** `BritishWerewolf/IS-Net` | Birincil kıyafet/nesne arka plan segmentasyonu (DIS) | ONNX | `Apache-2.0` |
| **Model:** `BritishWerewolf/U-2-Netp` | Düşük bellekli cihazlar için `4.7 MB` hızlı yedek model | ONNX | `Apache-2.0` |
| `vite-plugin-pwa` (Workbox) | Service Worker, çevrimdışı kabuk ve PWA manifest üretimi | `^2.0.x` | `MIT` |
| `vitest` | `src/core/` ve entegrasyon test koşucusu | `^5.1.x` | `MIT` |

---

## 9. 4 Fazlı Uygulama Yol Haritası ve Kabul Kriterleri

Her faz bağımsız olarak çalışan, test edilen ve ekran görüntüleriyle doğrulanan bir teslimattır. Bir faz onaylanmadan bir sonrakine geçilmez.

### Faz 1 — Çekirdek Veri Mimarisi, Dijital Gardırop, Örnek Katalog ve Tam Yedekleme
- **Kapsam:**
  - Git deposu kurulumu, Vite + React + TypeScript + Tailwind CSS v4 + Vitest iskeleti, editoryal tasarım sistemi (`index.css` token'ları), duyarlı alt/yan gezinme kabuğu ve `NOTLAR.md`.
  - `src/core/domain` modelleri, `Repository` portları ve `Dexie` (IndexedDB) kalıcılık katmanı.
  - `generate_image` ve yerel şeffaflaştırma ile üretilmiş **12 parçalık gerçekçi başlangıç erkek gardırop kataloğu** (beyaz tişört ve desenli triko dahil).
  - Tekli ve toplu fotoğraf yükleme kuyruğu, LAB uzayında otomatik baskın renk önerisi, hızlı etiketleme/filtreleme, durum yönetimi (`Aktif / Elenmeye Aday / Arşiv`, `İyi / Yıpranmış / Olmuyor / Kirlide`) ve `.dolabim.zip` fotoğraflı tam yedek al / geri yükle.
- **Kabul Kriterleri:**
  - 12 hazır katalog parçası yüklü açılır; üzerine **20 yeni parça** toplu/tekli eklenir, sayfa yenilendiğinde (`F5`) hiçbir fotoğraf veya alan kaybolmaz.
  - `.dolabim.zip` yedeği dışa aktarılır, veritabanı sıfırlanır ve yedekten tüm fotoğraflarıyla birebir geri yüklenir.
  - `Vitest` birim/entegrasyon testleri ve masaüstü + mobil görünüm kontrolü geçer.

### Faz 2 — Tarayıcı İçi Görsel İşleme Atölyesi (WASM Segmentasyon + Fırça + Karşılaştırma)
- **Kapsam:**
  - Module Web Worker üzerinde `IS-Net` / `U-2-Netp` ONNX/WASM-WebGPU arka plan silme motoru, indirme ilerleme çubuğu ve Cache API model önbelleği.
  - Beyaz kıyafet çekim rehberi, dış arka plan bağlantılı iç detay/düğme/beyaz kumaş koruma algoritması, alpha bounding-box otomatik kırpma ve manuel döndürme/kırpma.
  - Orijinal ↔ İşlenmiş kaydırmalı karşılaştırma perdesi (Slider), tek tıkla Beyaz / Koyu Antrasit / Dama zemin değiştirici ve tahribatsız **Sil / Geri Getir (Erase / Restore)** maske fırçası (`Undo/Redo` destekli).
- **Kabul Kriterleri:**
  - Beyaz tişört ve desenli triko dahil **en az 10 farklı kıyafet fotoğrafında** arka plan silme test edilir; başarılı sonuçlar ve zorlayıcı kenar vakaları şeffafça raporlanır.
  - Kötü kesilen bir kenar Sil/Geri Getir fırçasıyla orijinal piksellerden düzeltilip gerçek şeffaf PNG olarak kaydedilir; orijinal fotoğraf ayrıca korunur.

### Faz 3 — Kombin Stüdyosu, "Giydim" Günlüğü, Kullanım Analizi ve Dolap Sadeleştirme
- **Kapsam:**
  - Tek beyaz tuval (`1200×1600`) Kombin Stüdyosu: kategori bazlı gerçekçi göreli ölçekler (`kaban > ceket > üst/pantolon > ayakkabı/aksesuar`), 3 tek tık otomatik dizilim şablonu, isteğe bağlı *"Temsili Oran Rehberi"* vektör silüet katmanı.
  - Dokunmatik/fare sürükle-bırak, ölçek, döndürme, katman sırası, 20 adımlı geri al, sıfırla, senaryolu (`İş`, `Hafta Sonu`, `Tiyatro`, `Özel Gün`) kombin kaydetme ve yüksek çözünürlüklü PNG dışa aktarma.
  - *"Bugün Giydim"* akıllı kayıt sistemi (aynı gün+kombin+senaryo çift kayıt önleyici, aynı gün farklı senaryo destekli, geçmiş güne ekleme/düzenleme, tek parça işaretleme).
  - Kullanım Analizi (en sık/en az giyilenler, unutulanlar, kombin çeşitliliği, giyim başı maliyet) ve Dolap Sadeleştirme (İlk Gün Hızlı Tarama + mevsim-duyarlı 8 hafta kuralı + `Tut / 30 Gün Dene / Bağışla / Sat` geri alınabilir Arşiv akışı).
- **Kabul Kriterleri:**
  - Tuval üzerinde **5 katman** (tişört + gömlek/triko + ceket/kaban + pantolon + ayakkabı/aksesuar) doğru göreli oranda tek beyaz zeminde gösterilir; **en az 3 giyilebilir kombin** kaydedilir, yeniden düzenlenir ve PNG olarak dışa aktarılır.
  - Test verileriyle çift kayıt engeli, giyim başı maliyet hesabı ve **kışlık kabanın yaz mevsiminde elenmeye aday gösterilmediği** birim testleriyle doğrulanır.

### Faz 4 — Stil & Vücut Profili, Açıklanabilir Stil Motoru, İhtiyaç Analizi, PWA ve Son Teslim
- **Kapsam:**
  - İsteğe bağlı Kişisel Stil & Vücut Profili (yaş aralığı, boy, kilo, beden, kalıp/tarz tercihleri, kaçınılan renk/kesimler, haftalık yaşam dağılımı).
  - Değiştirilebilir `StyleAdvisorPort` üzerinde çalışan **Açıklanabilir Erkek Giyim Stil Motoru** (renk/desen/katmanlama/oran/senaryo/unutulan parça kuralları, tek cümlelik Türkçe gerekçe, `Beğen / Beğenme` öğrenen ağırlıklar ve API'siz panoya kopyalanan *"Harici AI / Claude'a Danış"* özeti).
  - En yüksek yeni kombin çarpanına sahip eksikleri bulan **Boşluk & İhtiyaç Analizi** ve kişisel İhtiyaç Listesi.
  - Kurulabilir PWA yapılandırması (`manifest.webmanifest`, çevrimdışı uygulama kabuğu Service Worker önbelleği) ve kapsamlı mobil/masaüstü erişilebilirlik + taşmasızlık denetimi.
- **Kabul Kriterleri:**
  - `İş`, `Hafta Sonu`, `Tiyatro` ve `Özel Gün` senaryolarının her birinde mevcut katalogla **en az 3 giyilebilir kombin önerisi** ve her birinin yanında anlaşılır uyum gerekçesi üretilir.
  - Boşluk analizi mevcut dolapta en çok yeni kombin açacak eksik parçayı gerekçesiyle hesaplar.
  - Mobil (`375×812`) ve masaüstü (`1440×900`) görünümlerinde taşma, kesilen buton veya görünmeyen kıyafet olmadığı `chrome-devtools` / tarayıcı ekran görüntüleriyle kanıtlanır; PWA çevrimdışı açılış testi geçer.

---

## 10. Kalite Güvencesi ve Bağımsız Kod / UX İnceleme Protokolü

Her fazın sonunda teslimden önce iki kademeli bağımsız doğrulama çalıştırılır:

1. **Yerleşik Antigravity Doğrulama Hattı (Her Faz Sonu Zorunlu):**
   - `Vitest` ile `src/core/` iş kuralları ve IndexedDB entegrasyon testleri.
   - `browser` subagent ve `chrome-devtools` / `a11y-debugging` yetenekleriyle hem masaüstü (`1440×900`) hem mobil (`390×844` & `360×800`) canlı ekran görüntüsü, konsol hatası ve taşma kontrolü.
   - `superpowers:requesting-code-review` ile uygulama bağlamından yalıtılmış, sıfır geçmişli bağımsız inceleyici subagent (`research` / `self`) denetimi.
2. **Harici `claude` ve `codex` CLI ile Çapraz Denetim (İsteğe Bağlı Faz Sonu Kapısı):**
   - Mevcut bulut konteynerinde `claude` ve `codex` ikilileri varsayılan olarak kurulu değildir (`node`, `pnpm`, `git`, `gh` kuruludur). İki yoldan biriyle faz sonlarında devreye alınabilir:
     - **Yol A (Yerel Makinede Git Üzerinden):** Faz sonunda dal GitHub'a itildikten sonra yerel terminalde:
       - Codex salt-okunur mimari/hata incelemesi:  
         `codex review --base main` veya `git diff main...HEAD | codex exec --sandbox read-only "docs/design-v1.md kurallarına göre mimari sızıntı, veri kaybı riski ve kenar hatalarını incele"`
       - Claude Code UX ve stil motoru incelemesi:  
         `claude -p "docs/design-v1.md ve son faz diff'ini erkek giyim kuralları, mobil ergonomi ve erişilebilirlik açısından eleştirel gözle incele" --allowedTools "Read,Grep,Glob"`
     - **Yol B (Bu Bulut Ortamına Kurulum İstenirse):** `pnpm add -g @anthropic-ai/claude-code @openai/codex` ile CLI'lar kurulup güvenli kimlik bilgisi kartı (`credential-card`) üzerinden API anahtarları tanımlanarak doğrudan faz sonu betiği olarak koşturulabilir.
