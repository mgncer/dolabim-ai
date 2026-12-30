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
| **Faz 2** | ⏳ Bekliyor | Web Worker ONNX arka plan silme, Sil/Geri Getir fırçası, döndürme/kırpma, karşılaştırma perdesi |
| **Faz 3** | ⏳ Bekliyor | Tek beyaz tuval Kombin Stüdyosu, Giydim günlüğü, Analiz ve mevsim-duyarlı Eleme/Arşiv |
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
- **Sonraki İyileştirme Fırsatı (Faz 2 başında):** `src/ui/state/useWardrobeStore.ts` ve `catalogSeeder.ts` korunarak Web Worker tabanlı `IS-Net` / `U-2-Netp` ONNX/WASM-WebGPU segmentasyon, Sil/Geri Getir maske fırçası ve Orijinal ↔ İşlenmiş kaydırmalı karşılaştırma perdesi eklenecektir.
