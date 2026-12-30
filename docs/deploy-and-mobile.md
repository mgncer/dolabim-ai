# Dolabım AI — Sıfır-Kurulum Yayınlama, Mobil PWA, Firebase ve Capacitor Rehberi

Bu rehber, **Dolabım AI (v1.1)** uygulamasını iş bilgisayarınızdan (Node.js kurmadan yalnızca tarayıcıyla) ve cep telefonunuzdan kurulabilir **PWA** olarak açabilmeniz, dilerseniz ileride **Firebase** bulut senkronizasyonu veya **Capacitor** yerel Android/iOS uygulaması eklemeniz için hazırlanmıştır.

---

## 1. Sıfır-Kurulum Erişim & Telefona PWA Kurulumu

Uygulama tamamen statik dosyalardan (`dist/`) oluşur ve tüm gardırop verilerinizi cihazın kendi **IndexedDB** alanında tutar. Aşağıdaki iki ücretsiz statik yayınlama yönteminden birini etkinleştirdiğinizde tek bir HTTPS bağlantısı elde edersiniz:

- **İş Bilgisayarı (Node.js olmadan):** HTTPS bağlantısını Chrome veya Edge'de açın. İsterseniz adres çubuğundaki **"Uygulamayı Yükle"** simgesine tıklayıp masaüstü penceresi gibi kullanın.
- **Android (Chrome):** Bağlantıyı açın → sağ üst `⋮` menüsü → **"Ana ekrana ekle / Uygulamayı yükle"**.
- **iOS (Safari):** Bağlantıyı Safari'de açın → alttaki **Paylaş** simgesi → **"Ana Ekrana Ekle"**.
- **Cihazlar Arası Veri Taşıma (Bulut Hesabı Olmadan):** `Profil → Tam Yedek İndir (.dolabim.zip)` ile tüm fotoğraflar dahil tek dosya yedeği alıp diğer cihazda `Yedekten Geri Yükle (Birleştir / Temiz Geri Yükle)` ile aktarabilirsiniz.

---

## 2. Seçenek A — GitHub Pages (Ücretsiz, Otomatik Yayınlama)

Depoda hazır [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) iş akışı bulunur.

1. Projeyi GitHub'da bir depoya (`ör. dolabim-ai`) gönderin (`git push -u origin main`).
2. GitHub depo sayfasında **Settings → Pages → Build and deployment → Source** seçeneğini **GitHub Actions** yapın.
3. `main` dalına her push yaptığınızda GitHub Actions otomatik olarak `pnpm typecheck`, `pnpm test` ve `VITE_BASE_PATH="/<depo-adi>/" pnpm build` adımlarını çalıştırıp uygulamayı şu adreste yayınlar:
   ```text
   https://<github-kullanici-adiniz>.github.io/<depo-adi>/
   ```
4. Yerelde aynı alt-dizin derlemesini test etmek için:
   ```bash
   pnpm build:gh-pages
   ```

> **Not:** `public/sw.js`, `public/manifest.webmanifest`, başlangıç kataloğu ve ONNX WASM yolu `BASE_URL` / `registration.scope` ile dinamik çözüldüğü için hem kök (`/`) hem alt-dizin (`/<depo-adi>/`) adreslerinde çevrimdışı PWA tam çalışır.

---

## 3. Seçenek B — Firebase Hosting (Tek Komutluk Yayınlama)

Projede hazır [`firebase.json`](../firebase.json), [`.firebaserc.example`](../.firebaserc.example) ve sıkı kullanıcı izolasyonlu [`firebase/firestore.rules`](../firebase/firestore.rules) dosyaları bulunur.

1. Firebase Console'da ücretsiz (Spark planı) bir proje oluşturun.
2. Örnek proje yapılandırmasını kopyalayıp kendi proje kimliğinizi yazın:
   ```bash
   cp .firebaserc.example .firebaserc
   # .firebaserc içindeki "dolabim-ai-projeniz" değerini kendi Firebase Project ID'niz ile değiştirin
   ```
3. Firebase kimlik doğrulamasını yapın (yerel bilgisayarda `npx firebase-tools login`, uzak/CI ortamında `FIREBASE_TOKEN` ortam değişkeni ile).
4. **Tek komutla** hem statik PWA'yı hem Firestore güvenlik kurallarını yayınlayın:
   ```bash
   pnpm deploy:firebase
   ```
5. Uygulama `https://<proje-id>.web.app` adresinde canlıya geçer.

---

## 4. Opsiyonel Local-First Firebase Senkronizasyonu

v1.1'de hiçbir kullanıcıdan zorunlu hesap istenmez ve ana pakete Firebase SDK yüklenmez. İleride çoklu cihaz senkronizasyonu eklemek istediğinizde mimari hazırdır:

- **Güvenlik Kuralları ([`firebase/firestore.rules`](../firebase/firestore.rules)):**
  - Kök düzeyde varsayılan reddetme (`allow read, write: if false`).
  - Yalnızca `request.auth != null && request.auth.uid == uid` koşulunu sağlayan oturum sahibi kendi `users/{uid}/{garments|outfits|wearLogs|profile|feedback|needs}` belgelerine erişebilir.
  - Her koleksiyonda şema allowlist (`keys().hasOnly`), enum/aralık doğrulaması ve değişmez `id`/`createdAt` denetimi bulunur.
- **Adaptör İskeleti ([`src/adapters/firebase/firebaseSyncAdapter.ts`](../src/adapters/firebase/firebaseSyncAdapter.ts)):**
  - `src/core/ports/repositories.ts` içindeki `WardrobeUnitOfWork` arayüzünü birebir uygular.
  - **Local-First:** Tüm okumalar sıfır gecikmeyle yerel IndexedDB'den gelir; yazmalar önce IndexedDB'ye işlenir, çevrimiçi ve oturum açıksa arka planda Firestore/Storage'a yansıtılır.
- **Etkinleştirme adımları (ileride ihtiyaç duyulduğunda):**
  1. `pnpm add firebase` paketini kurun.
  2. `.env.local` içine `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_APP_ID` değerlerini ekleyin (bkz. [`src/adapters/firebase/firebaseConfig.ts`](../src/adapters/firebase/firebaseConfig.ts)).
  3. `firebase/firestore` (`setDoc`, `deleteDoc`, `getDocs`, `getDoc`) ve `firebase/storage` çağrılarını `FirestoreTransport` / `StorageBlobTransport` arayüzüne bağlayıp `createLocalFirstFirebaseUnitOfWork` ile `dexieUow`'u sarmalayın.

---

## 5. Capacitor ile Android / iOS Geçişi

Kök dizinde hazır [`capacitor.config.ts`](../capacitor.config.ts) taslağı (`appId: 'app.dolabim.ai'`, `webDir: 'dist'`, `androidScheme: 'https'`) yer alır.

```bash
# 1. Capacitor çekirdek ve yerel kamera/dosya eklentilerini ekleyin
pnpm add @capacitor/core @capacitor/camera @capacitor/filesystem @capacitor/share
pnpm add -D @capacitor/cli

# 2. Üretim paketini alın
pnpm build

# 3. Android ve/veya iOS platformlarını ekleyin ve senkronize edin
npx cap add android
npx cap add ios
npx cap sync

# 4. Android Studio veya Xcode'da açın
npx cap open android
npx cap open ios
```

> **Not:** `src/core/` tamamen saf TypeScript olduğu için Capacitor geçişinde iş mantığı veya IndexedDB katmanında yeniden yazım gerekmez; yalnızca kamera ve paylaşım butonları istenirse `@capacitor/camera` ve `@capacitor/share` ile zenginleştirilebilir.
