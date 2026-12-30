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
| **Faz 4** | ⏳ Bekliyor | Stil & Vücut Profili, Açıklanabilir Stil Motoru, Boşluk/İhtiyaç Analizi, PWA ve son test |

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


