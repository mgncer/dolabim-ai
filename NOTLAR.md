# Dolabım AI — Proje Notları ve Karar Günlüğü

Bu dosya fazlar arası mimari kararları, kütüphane lisanslarını, test sonuçlarını ve açık işleri takip etmek için canlı tutulur.

## Mimari Kararlar (Kesinleşen)

1. **Web → Mobil Yolu (A):** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 PWA + `src/core/` içinde arayüzden tamamen ayrıştırılmış iş mantığı (ileride Capacitor ve Firebase geçişine hazır `Port` arayüzleri).
2. **Arka Plan Silme (A — Faz 2'de devreye alınır):** Tarayıcı içi ücretsiz yerel AI segmentasyon (ONNX/WASM-WebGPU, indirme göstergeli ve Cache API önbellekli) + tahribatsız Sil/Geri Getir maske fırçası + manuel döndürme/kırpma + orijinalle karşılaştırma.
3. **Kapsam (A):** v1 veri modeline Eleme/Arşiv, Gardırop Boşluk/İhtiyaç Analizi ve Kişisel Stil & Vücut Profili (yaş, boy, kilo, kalıp, tarz) baştan dahildir.
4. **Dürüstlük İlkesi:** Henüz uygulanmamış Faz 2/3/4 özellikleri çalışıyormuş gibi gösterilmez; deterministik stil motoru sahte biçimde "yapay zekâ" olarak etiketlenmez.
5. **Yerel Depolama:** Fotoğraflar ve veriler `localStorage`'a değil `IndexedDB` (`Dexie`) `blobs` tablosuna ikili `Blob` olarak kaydedilir. Tek dosya `.dolabim.zip` tam yedek (`fflate`) tüm fotoğrafları içerir.
6. **Git İzolasyonu:** Çalışma dizini `/home/antigravity` aynı zamanda `$HOME` olduğundan sıkı `.gitignore` ile dotfiles ve `upload/` klasörü git dışında tutulur.

## Kütüphane ve Model Lisans Özeti

| Paket / Model | Amaç | Lisans |
|---|---|---|
| `react`, `react-dom` | UI | MIT |
| `typescript` | Tip güvenliği | Apache-2.0 |
| `vite`, `@vitejs/plugin-react` | Paketleyici | MIT |
| `tailwindcss`, `@tailwindcss/vite` | Tasarım sistemi | MIT |
| `dexie` | IndexedDB sarmalayıcı | Apache-2.0 |
| `zustand` | Hafif durum yönetimi | MIT |
| `fflate` | ZIP tam yedek | MIT |
| `lucide-react` | İkonlar | ISC |
| `vitest`, `fake-indexeddb`, `jsdom`, `@testing-library/*` | Test | MIT / Apache-2.0 |
| *(Faz 2)* `@huggingface/transformers`, `onnxruntime-web`, `BritishWerewolf/IS-Net`, `BritishWerewolf/U-2-Netp` | Yerel arka plan silme | Apache-2.0 / MIT |

## Faz Durumu

| Faz | Durum | Özet / Notlar |
|---|---|---|
| **Faz 0** | ✅ Tamamlandı | Ortam denetimi ve `docs/design-v1.md` onaylandı |
| **Faz 1** | ✅ Tamamlandı | Proje iskeleti, `src/core/`, IndexedDB + `.dolabim.zip` yedek, 12 parçalık şeffaf PNG katalog, Dolap & toplu yükleme UI |
| **Faz 2** | ✅ Tamamlandı | Web Worker ONNX (`onnxruntime-web`) yerel arka plan silme, Cache API önbellek, Sil/Geri Getir maske fırçası, döndürme/kırpma, karşılaştırma perdesi |
| **Faz 3** | ✅ Tamamlandı | Tek beyaz tuval Kombin Stüdyosu (5+ katman, 3 şablon, PNG export), Giydim günlüğü, Analiz ve mevsim-duyarlı Eleme/Arşiv |
| **Faz 4** | ✅ Tamamlandı (v1.0) | Stil & Vücut Profili, Açıklanabilir Stil Motoru + `AdvisorPort`, Boşluk/İhtiyaç Analizi, Kurulabilir Çevrimdışı PWA |

## Faz 1 Doğrulama Notları

- **`pnpm typecheck` (`tsc --noEmit`):** 0 hata.
- **`pnpm test` (`vitest run`):** 5 test dosyası, **10/10 test geçti** (`colorClassifier`, `wardrobeFilter`, `backupValidation`, `coreIsolation`, `indexedDbAndBackup` — 12 başlangıç + 20 yeni parça = 32 parça DB kapat/aç kalıcılığı, `.dolabim.zip` dışa aktarma, sıfırlayıp byte-birebir `replace` geri yükleme ve `merge` testi dahil).
- **`pnpm build`:** 881 ms içinde hatasız üretim derlemesi (`dist/index.html` 1.49 kB, CSS 29.11 kB, JS 423.01 kB / 130.80 kB gzip).
- **Canlı Tarayıcı Doğrulaması (`http://127.0.0.1:5173`):**
  - Masaüstü (`1440×900`): 0 konsol hatası (inline SVG favicon eklendi), 12 parçalık şeffaf PNG katalog kategori hiyerarşisine göre sıralı ve 2 satır okunaklı başlıklarla yüklendi.
  - Mobil (`390×844`): Yatay taşma yok (`375px` içerik / `390px` viewport), 5 sekmeli alt gezinme çubuğu (`Dolap`, `Stüdyo`, `Öneriler`, `Analiz`, `Profil`) kesilmeden görünür, 2 sütunlu çerçevesiz ızgara temiz.
  - Yedek İndirme: `Profil & Yedekleme` ekranında `dolabim-yedek-2026-12-30.dolabim.zip` (`7.56 MB`) başarıyla indirildi.
  - **Görsel Katalog Kalite Kontrolü:** 12 şeffaf PNG (`public/catalog/`) hem beyaz `#FFFFFF` hem koyu antrasit `#1E2024` zeminde doğrulandı; `cat_02_desenli_triko.png` gradyan duyarlı flood-fill ile yeniden temizlendi (`knit_check.png`).
  - **Bilinen Ortam Notu:** Bulut tarayıcı sandbox'ında `upload_files` dosya yükleme izni kısıtlı olduğundan (`browser_sandbox/uploads` erişilemiyor), etkileşimli 20 dosya yükleme ve yedekten geri yükleme akışı `tests/integration/indexedDbAndBackup.test.ts` entegrasyon testiyle uçtan uca doğrulanmıştır.

## Faz 2 Doğrulama Notları

- **Konteyner İnceleme CLI Kurulumu:** `claude` (`2.1.358`) ve `codex` (`0.180.0`) global olarak kuruldu (`npm install -g`). Not: `ANTHROPIC_API_KEY` ve `OPENAI_API_KEY` ortam değişkenleri henüz tanımlı olmadığından API anahtarı eklendikten sonra yerel faz sonu denetimlerinde kullanılabilirler.
- **Teknik Karar (ONNX Runtime Web Doğrudan Kullanımı):** Hugging Face üzerindeki `BritishWerewolf/IS-Net` (`178.6 MB`, `1024×1024`, `std=[1,1,1]`) ve `BritishWerewolf/U-2-Netp` (`4.57 MB`, `320×320`, `std=[0.229,0.224,0.225]`) modelleri `model_type: "u2net"` şemasına sahip olduğundan `@huggingface/transformers` ek bağımlılığı yerine doğrudan **`onnxruntime-web` (MIT)** + yerel **Cache API** akışlı indiricisi kullanıldı. `ort.env.wasm.wasmPaths` nesne biçimiyle (`{ wasm: '/ort/ort-wasm-simd-threaded.jsep.wasm' }`) yapılandırıldı; böylece Vite dev sunucusunda `/public/*.mjs?import` hatası ortadan kaldırıldı.
- **Otomatik Doğrulama:** `pnpm typecheck` 0 hata, `pnpm test` **6/6 dosya, 15/15 test geçti** (`maskPostProcessor.test.ts` ve `coreIsolation.test.ts` dahil), `pnpm build` **2.75 s** temiz derleme (`segmentation.worker-*.js` ayrı ES modül).
- **12 Gerçek Arka Planlı Kıyafet Fotoğrafı Benchmark (`BritishWerewolf/U-2-Netp`, WASM CPU):**
  - 12/12 fotoğraf **3.5 – 4.0 sn / görsel** hızında işlendi.
  - **11/12 kusursuz kesim:** Beyaz tişört (`4044 ms`), desenli jakar triko (`3825 ms`), açık mavi Oxford, lacivert blazer, camel kaban, zeytin overshirt, taş chino, indigo jean, antrasit pantolon, kahve loafer ve beyaz sneaker.
  - **Dürüst kenar vakası (1/12):** `cat_12_kahve_kemer` (`3746 ms`) iç kapalı beyaz boşluğu, *"Beyaz kumaş / iç detay koruma"* açıkken yarı opak korundu (`interior_recovered_px: 102`). Çözüm: kemer/çanta sapı gibi kasıtlı deliklerde iç detay korumasını kapatmak veya `Sil (Erase)` fırçasıyla tek dokunuşta açmak.
- **Canlı Tarayıcı Doğrulaması (`http://127.0.0.1:5173`):**
  - `Beyaz Ağır Gramaj Tişört` üzerinde gerçek `Arka Planı Otomatik Sil` çalıştırıldı: **`Tamamlandı (7.2 sn · WASM) · 100%`**, 0 konsol hatası, 0 ağ hatası.
  - `Profil` -> `Yerel AI Segmentasyon Modelleri (Cache API)` altında **`Önbellekte (4.36 MB)`** doğrulandı.
  - `Geri al` (Undo), `Perde Karşılaştır` + `Koyu` zemin, `Yan Yana`, döndürme + kaydet + `Orijinali Göster` ve mobil `390×844` taşmasızlık doğrulandı.
- **Bağımsız Kod İncelemesi (`Phase 2 Code Reviewer`):** Tüm Yüksek/Orta bulgular giderildi (`CutoutStudioDialog` async yarış koruması, `Escape` kilidi, negatif açı modülü, `Undo/Redo` kırpma senkronizasyonu, `aspectRatio` kırpma/fırça koordinat hizalaması, `BatchUploadDialog` iptal + Object URL sızıntı koruması, worker tensör `.dispose()` + `webGpuFailed` kalıcılığı, `saveGarmentCutout` URL iptal zamanlaması ve `GarmentDetailDialog` kaydedilmemiş form koruması).

## Faz 3 Doğrulama Notları

- **Yeni Çekirdek Servisleri (`src/core/services/`):** `canvasLayoutEngine.ts` (kaban > ceket > üst/pantolon > ayakkabı/aksesuar göreli ölçekleri, `vertical_editorial`, `magazine_flatlay`, `winter_layered` şablonları), `wearLogRules.ts` (tr-TR normalize edilmiş çift kayıt engeli, aynı gün farklı senaryoya izin, giyim başı maliyet, unutulan/çeşitlilik analizi) ve `cullingEngine.ts` (UTC güvenli mevsim hesabı, kışlık parçanın yazın aday olmaması, özel gün parçaları için 48 haftalık yıllık ayrı değerlendirme, `try_30_days` mükerrer listeleme engeli ve dürüst yetersiz veri koruması).
- **Yeni Arayüz & Adaptör:** `outfitCanvasExporter.ts` (`1200×1600` beyaz `#FFFFFF` Canvas PNG dışa aktarma), `StudioView.tsx` + `SilhouetteGuideSvg.tsx` (kutusuz şeffaf katmanlar, sürükle-bırak, ölçek/döndürme/z-order, 20 adımlı Undo/Redo, isteğe bağlı *"Temsili Oran Rehberi — Sanal Giydirme Değildir"*, 3+ kayıtlı kombin galerisi), `AnalyticsView.tsx` (`Giydim`, `Analiz`, `Sadeleştirme`, `İlk Gün Hızlı Tarama` ve geri alınabilir `Tut / 30 Gün Dene / Bağışla / Sat` kararları).
- **Otomatik Doğrulama:** `pnpm typecheck` 0 hata, `pnpm test` **9/9 dosya, 23/23 test geçti** (`canvasLayoutEngine`, `wearLogRules`, `cullingEngine`, `coreIsolation` dahil), `pnpm build` **2.92 s** temiz üretim derlemesi.
- **Canlı Tarayıcı Doğrulaması (`http://127.0.0.1:5173`):**
  - Masaüstü (`1440×900`): 5 katmanlı beyaz tuval (`Devetüyü Kaban`, `Jakar Triko`, `Beyaz Tişört`, `Taş Chino`, `Kahve Loafer`), `Oran Rehberi` etiketi, 3 kayıtlı kombin (`Kış Tiyatro Katmanlı`, `Ofis Smart Casual`, `Hafta Sonu Rahat`), çift kayıt engeli uyarısı, aynı gün farklı senaryo (`Giydim (2)`), `Analiz` KPI'ları, dürüst `Yetersiz mevsimsel veri` notice (`Mevsim dışı 3 parça korunuyor`, 0 yapay aday), `İlk Gün Hızlı Tarama` modalı ve sayfa yenileme kalıcılığı doğrulandı.
  - Mobil (`390×844`): 5 katmanlı tuval ve `Analiz` alt sekmeleri yatay taşma ve kesilen buton olmadan doğrulandı (`0` taşan buton).
  - Son cila: `AppShell.tsx` faz etiketi `Faz 3 · v0.3` olarak güncellendi, `AnalyticsView.tsx` çift dış kenar boşluğu giderildi ve `BlobUrlCache` uçuş-içi geçersizleştirme yarışı düzeltildi.

## Faz 4 (v1.0) Doğrulama Notları

- **Yeni Çekirdek Port & Servisleri (`src/core/`):**
  - `ports/advisorPort.ts`: İleride harici AI sağlayıcı takılabilecek `AdvisorPort` sözleşmesi.
  - `services/styleEngine.ts`: Renk armonisi (`30p`), desen dengesi (`15p`), mevsim/gramaj katmanlaması (`20p`), senaryo/resmiyet (`20p`), vücut oranı & profil (`10p`), unutulan/30 gün dene rotasyonu (`+15p`) ve Beğen/Beğenme geri bildirim ağırlığı (`-20..+15p`) ile çalışan deterministik `Kural Tabanlı Yerel Stil Motoru` (sıfır sahte AI etiketi).
  - `services/promptExporter.ts`: API gerektirmeyen, gizlilik öncelikli (vücut ölçüleri varsayılan kapalı) `Harici AI / Claude'a Danış` panoya kopyalama dışa aktarıcısı.
  - `services/gapAnalyzer.ts`: 4 senaryoda gerçek stil motoru simülasyonuyla en yüksek kombin çarpanlı eksikleri bulan Boşluk & İhtiyaç Analizi + `NeedItem` doğrulama.
- **Depolama & Yedekleme Sertleştirmesi:** Dexie v2 (`needs` tablosu), atomik `runInTransaction` yedek geri yükleme, `merge` modunda `wearLogs` benzersiz `signatureKey` uzlaştırması, `backup.ts` içinde opsiyonel `needs` doğrulaması (v1 yedeklerle tam geriye dönük uyumlu) ve `importBackup` sonrası `blobUrlCache.clear()`.
- **Arayüzler:** `AdvisorView.tsx` (`Öneriler` + `Stüdyo'da Aç` + `Bugün Giydim` + Beğen/Beğenme + `Harici AI'a Danış`), `StyleProfileSection.tsx` (`Profil` sekmesi — yaş/boy/kilo/beden/kalıp/tarz/renk/haftalık yaşam), `NeedsSection.tsx` (`Analiz -> İhtiyaçlar` + kişisel İhtiyaç Listesi CRUD) ve `AppShell.tsx` (`PWA · v1.0` + çevrimdışı durum çubuğu).
- **Kurulabilir Çevrimdışı PWA:** `public/manifest.webmanifest`, `public/icons/icon-{192,512,maskable-512}.png`, `public/sw.js` (install sırasında `index.html` içinden Vite `/assets/*` dosyalarını ve başlangıç kataloğunu ön belleğe alır; `dolabim-ai-onnx-models-v1` önbelleğini korur; yalnızca `200 basic` yanıtları `event.waitUntil` ile önbelleğe yazar).
- **Otomatik Doğrulama:** `pnpm typecheck` 0 hata, `pnpm test` **12/12 dosya, 30/30 test geçti** (`styleEngine`, `promptExporter`, `gapAnalyzer`, `coreIsolation`, `indexedDbAndBackup` dahil), `pnpm build` **3.12 sn** hatasız derleme.
- **Bağımsız Final Kod & UX İncelemesi (`Phase 4 Final Code Reviewer`):** 3 Yüksek (SW ONNX model önbellek adı, `merge` wearLogs unique çakışması & atomik `replace`, odak aksesuar/yazlık dış giyim) ve tüm Orta bulgular düzeltilip yeniden test edildi.
- **Canlı Tarayıcı & PWA Doğrulaması (`vite preview` — `http://127.0.0.1:4173`):**
  - `manifest.webmanifest` ve `sw.js` HTTP `200`; `PWA · v1.0` ve `0` konsol hatası.
  - Masaüstü (`1440×900`): 4 senaryoda 4'er gerekçeli kombin önerisi, `Kural Puan Dağılımı`, Beğen/Beğenme, `Harici AI'a Danış` (gizlilik kutusu varsayılan kapalı), `Stüdyo'da Aç` (5 katmanlı geçiş), `Profil` kaydı (`178 cm`, `76.5 kg`, `Bordo` kaçınılan), `Analiz -> İhtiyaçlar` (0 alışveriş/mağaza linki, CRUD) ve tam sayfa yenileme kalıcılığı doğrulandı.
  - Mobil (`390×844`): `Öneriler`, `Analiz -> İhtiyaçlar` (2×2 alt sekme ızgarası) ve `Profil` ekranlarında **0 px yatay taşma**, kesilen buton yok, Beğen/Beğenme çifti aynı satırda hizalı.

## v1.1 — Performans, Kesim Stüdyosu İyileştirmesi ve Yayınlama/Mobil/Bulut Hazırlığı (Tamamlandı)
- **Code-Splitting & İlk Açılış Optimizasyonu:**
  - `App.tsx` içinde `StudioView`, `AdvisorView`, `AnalyticsView`, `ProfileBackupView`; `WardrobeView.tsx` içinde `BatchUploadDialog` ve `GarmentDetailDialog`; bu diyaloglar içinde `CutoutStudioDialog` `React.lazy` + `Suspense` ile ayrıştırıldı.
  - `useWardrobeStore.ts` içinde `fflate` tabanlı `zipBackupAdapter` dinamik `import()` ile yalnızca yedekleme/geri yükleme anında yüklenecek şekilde tembel hale getirildi.
  - **Ölçülen Paket Düşüşü:** Ana ilk açılış JS paketi `609.28 kB` (`174.19 kB` gzip) → **`392.16 kB` (`123.76 kB` gzip)** (`-217.12 kB` / **-%35.6** ham, **-%28.9** gzip); Vite 500 kB paket boyutu uyarısı tamamen kalktı.
- **Kesim Stüdyosu (`CutoutStudioDialog.tsx` & `maskPostProcessor.ts`):**
  - `estimateMaskAlignmentAngle` (2. merkezi moment / PCA ana eksen eğim kestirimi) ve tek tık **"Otomatik Hizala (Eğim Düzelt)"** butonu eklendi.
  - **"İç Detay Koruma"** kontrolü belirgin bir `role="switch"` kartına yükseltildi; kemer/çanta sapı gibi kapalı iç boşluklar için net kullanım ipucu eklendi ve aksesuar kategorisinde varsayılan kapalı başlatıldı.
- **Sıfır-Kurulum Yayınlama & Mobil/Bulut Hazırlığı:**
  - `vite.config.ts` (`VITE_BASE_PATH`), `catalogSeeder.ts`, `main.tsx`, `index.html`, `public/manifest.webmanifest` ve `public/sw.js` (dinamik `self.registration.scope`) hem kök (`/`) hem alt-dizin (`/<repo>/`) yayınlamaya uyumlu hale getirildi.
  - `.github/workflows/deploy-pages.yml`, `firebase.json`, `.firebaserc.example`, `package.json` (`build:gh-pages`, `deploy:firebase`), `capacitor.config.ts` ve [docs/deploy-and-mobile.md](docs/deploy-and-mobile.md) eklendi.
  - `src/core/ports/repositories.ts` (`WardrobeUnitOfWork`) uyumlu opsiyonel local-first Firebase adaptör iskeleti (`src/adapters/firebase/firebaseConfig.ts`, `src/adapters/firebase/firebaseSyncAdapter.ts`) ve `firestore-rules-author` ile üretilmiş sıkı kullanıcı-izole `firebase/firestore.rules` eklendi.
- **Otomatik Doğrulama:** `pnpm typecheck` 0 hata, `pnpm test` **13/13 dosya, 33/33 test geçti** (yeni `estimateMaskAlignmentAngle` ve `firebaseSyncAdapter` testleri dahil), `pnpm build` **3.09 sn** hatasız.

## v1.2 — Günlük Hava Durumu, Sıcaklık/Sıklık Tabanlı Kirlilik Tahmini, UX Cilası ve Canlı PWA Denetimi (Tamamlandı)
- **Yeni Saf Çekirdek Servisler (`src/core/services/`):**
  - `weatherRules.ts`: Hissedilen sıcaklık bandı (`freezing`..`hot`), yağış/rüzgâr/gece-gündüz farkı kuralları, Türkiye il koordinat hazır listesi ve kombin hava uyumu puanlayıcısı (`scoreOutfitForWeather`).
  - `laundryEstimator.ts`: Erkek giyim kategori kapasiteleri (`top_tshirt` 1.4 .. `outerwear_coat` 16.0), giyilen günkü sıcaklık/ter yükü + yağış sıçrama yükü + açık renk hassasiyeti + ayakkabı üst üste giyim dinlendirme kuralıyla çalışan kirlilik & bakım tahmincisi (`Sepete Al` / `Yıkandı İşaretle`).
  - `openMeteoAdapter.ts`: API anahtarsız ücretsiz Open-Meteo günlük hava durumu + GPS konum + çevrimdışı manuel hava seçimi adaptörü.
- **Kullanıcı Odaklı Arayüz & UX Geliştirmeleri:**
  - `OnboardingDialog.tsx` & `useInstallPrompt.ts`: 3 adımlı ilk açılış başlangıç rehberi + Chrome/Android yerel PWA yükleme tetikleyicisi ve iOS Safari `Paylaş -> Ana Ekrana Ekle` yönlendirmesi.
  - `TodayQuickPickCard.tsx` & `WeatherBar.tsx`: `Dolap` üstünde canlı hava durumu destekli tek dokunuş **"Bugün Ne Giysem?"** öneri kartı ve yıkama/bakım bekleyen parçalar hızlı aksiyon şeridi.
  - `StudioView.tsx`: Çoklu seçimli parça seçici (`Seçilenleri Ekle (N)`), boş tuvalden doğrudan parça ekleme çağrısı ve 2+ parça eklendiğinde otomatik oranlı yerleşim.
  - `AdvisorView.tsx`: Canlı hava durumu puanlaması, kırpılmayan tam okunabilir ve tıklanabilir 2 sütunlu parça listesi, birleştirilmiş aktif filtre hapları.
  - `CutoutStudioDialog.tsx` & `GarmentDetailDialog.tsx`: Mobilde üst üste binen `<dialog>` kaynaklı çift kaydırma çubuğu giderildi (`openDialogsDuringCutoutCount: 1`, `scrollableContainersInCutout: 1`); tüm arayüzdeki teknik terimler (`CIE LAB`, `ONNX`, `IndexedDB`) sadeleştirildi.
- **Canlı Site (`https://mgncer.github.io/dolabim-ai/`) Chrome DevTools & Lighthouse Ölçümleri:**
  - **Service Worker & Çevrimdışı Yenileme:** `swRegistered: true`, `swActiveState: "activated"`, `swControllerActive: true`, `dolabim-app-shell-v1.2.1` içinde **42 girdi** (`sw-assets.json` ile tüm tembel sekme JS paketleri dahil). `Offline` ağ emülasyonunda tam sayfa yenileme ve daha önce açılmamış `Stüdyo`/`Öneriler` sekmelerine çevrimdışı geçiş doğrulandı.
  - **İlk Açılış JS Boyutu (Cold Load Wire Transfer):** Ana paket `134.88 kB` (`429.07 kB` decoded) + ilk açılış rehber parçaları `4.60 kB` = toplam **`139.48 kB` aktarılan JS** (CSS: `9.40 kB`).
  - **Lighthouse & Core Web Vitals:** **Accessibility `100`**, **Best Practices `100`**, **SEO `100`** (hem Mobil hem Masaüstü); Performance Trace **LCP `516 ms`** (`TTFB 11 ms`), sayfa yükleme **CLS `0.01`**.
- **Otomatik Doğrulama:** `pnpm typecheck` 0 hata, `pnpm test` **14/14 dosya, 36/36 test geçti**.
