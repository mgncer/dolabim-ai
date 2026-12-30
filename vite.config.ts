import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Üretim derlemesi sonunda tüm JS/CSS kod-bölme (lazy) parçalarının listesini
 * `dist/sw-assets.json` içine yazar. Böylece ilk açılış yalnızca ana paketi indirirken,
 * Service Worker sayfa yüklendikten sonra arka planda diğer sekmeleri çevrimdışı önbelleğe alır.
 */
function swAssetManifestPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'dolabim-sw-asset-manifest',
    configResolved(resolved) {
      outDir = resolved.build.outDir;
    },
    closeBundle() {
      try {
        const assetsDir = join(outDir, 'assets');
        const files = readdirSync(assetsDir)
          .filter((f) => (f.endsWith('.js') || f.endsWith('.css')) && !f.includes('segmentation.worker'))
          .map((f) => `/assets/${f}`);
        writeFileSync(join(outDir, 'sw-assets.json'), JSON.stringify({ assets: files }, null, 2));
      } catch {
        // Ignore if outDir/assets does not exist
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), swAssetManifestPlugin()],
  optimizeDeps: {
    exclude: ['onnxruntime-web'],
  },
  worker: {
    format: 'es',
  },
});
