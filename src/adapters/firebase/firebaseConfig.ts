/**
 * Opsiyonel Firebase istemci yapılandırması.
 * Dolabım AI varsayılan olarak %100 cihaz içi (IndexedDB) çalışır;
 * bu ortam değişkenleri tanımlanmadığı sürece hiçbir bulut bağlantısı açılmaz.
 */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId?: string;
  appId: string;
}

export function readFirebaseConfigFromEnv(
  env: Record<string, string | boolean | undefined> =
    (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {},
): FirebaseWebConfig | null {
  const apiKey = typeof env.VITE_FIREBASE_API_KEY === 'string' ? env.VITE_FIREBASE_API_KEY.trim() : '';
  const authDomain =
    typeof env.VITE_FIREBASE_AUTH_DOMAIN === 'string' ? env.VITE_FIREBASE_AUTH_DOMAIN.trim() : '';
  const projectId =
    typeof env.VITE_FIREBASE_PROJECT_ID === 'string' ? env.VITE_FIREBASE_PROJECT_ID.trim() : '';
  const storageBucket =
    typeof env.VITE_FIREBASE_STORAGE_BUCKET === 'string'
      ? env.VITE_FIREBASE_STORAGE_BUCKET.trim()
      : '';
  const appId = typeof env.VITE_FIREBASE_APP_ID === 'string' ? env.VITE_FIREBASE_APP_ID.trim() : '';
  const messagingSenderId =
    typeof env.VITE_FIREBASE_MESSAGING_SENDER_ID === 'string'
      ? env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim() || undefined
      : undefined;

  if (!apiKey || !authDomain || !projectId || !storageBucket || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    appId,
    ...(messagingSenderId ? { messagingSenderId } : {}),
  };
}

export function isFirebaseConfigured(
  env?: Record<string, string | boolean | undefined>,
): boolean {
  return readFirebaseConfigFromEnv(env) !== null;
}
