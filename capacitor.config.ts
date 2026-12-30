/**
 * Capacitor Android / iOS geçiş taslağı (v1.1).
 *
 * Yerel mobil paketlemeye geçerken:
 *   pnpm add @capacitor/core
 *   pnpm add -D @capacitor/cli
 *   pnpm add @capacitor/android @capacitor/ios @capacitor/camera @capacitor/filesystem @capacitor/share
 *
 * İsteğe bağlı olarak aşağıdaki yerel `CapacitorConfigDraft` tipini
 * `import type { CapacitorConfig } from '@capacitor/cli';` ile değiştirebilirsiniz.
 */
interface CapacitorConfigDraft {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: 'https' | 'http';
    cleartext?: boolean;
  };
  ios?: {
    contentInset?: 'automatic' | 'scrollableAxes' | 'never' | 'always';
    limitsNavigationsToAppBoundDomains?: boolean;
  };
  android?: {
    allowMixedContent?: boolean;
    backgroundColor?: string;
  };
  plugins?: {
    SplashScreen?: {
      launchShowDuration?: number;
      backgroundColor?: string;
      showSpinner?: boolean;
    };
  };
}

const config: CapacitorConfigDraft = {
  appId: 'app.dolabim.ai',
  appName: 'Dolabım AI',
  webDir: 'dist',
  server: {
    // IndexedDB, Cache API (ONNX modelleri) ve WebGPU/WASM güvenli köken gerektirir
    androidScheme: 'https',
    cleartext: false,
  },
  ios: {
    contentInset: 'automatic',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#FAF9F6',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      backgroundColor: '#FAF9F6',
      showSpinner: false,
    },
  },
};

export default config;
