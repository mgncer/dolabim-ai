import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return mq || iosStandalone;
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isWebkit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebkit;
}

export interface InstallPromptState {
  isStandalone: boolean;
  canPromptNative: boolean;
  isIosSafari: boolean;
  installedJustNow: boolean;
  triggerInstall: () => Promise<boolean>;
}

export function useInstallPrompt(): InstallPromptState {
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandalone());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => cachedDeferredPrompt,
  );
  const [installedJustNow, setInstalledJustNow] = useState(false);
  const [isIosSafari] = useState<boolean>(() => detectIosSafari());

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      cachedDeferredPrompt = evt;
      setDeferredPrompt(evt);
    };
    const onInstalled = () => {
      cachedDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstalledJustNow(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<boolean> => {
    const promptEvt = deferredPrompt ?? cachedDeferredPrompt;
    if (!promptEvt) return false;
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      if (choice.outcome === 'accepted') {
        cachedDeferredPrompt = null;
        setDeferredPrompt(null);
        setInstalledJustNow(true);
        return true;
      }
    } catch {
      // Ignore user cancellation
    }
    return false;
  }, [deferredPrompt]);

  return {
    isStandalone,
    canPromptNative: !isStandalone && Boolean(deferredPrompt ?? cachedDeferredPrompt),
    isIosSafari: !isStandalone && isIosSafari,
    installedJustNow,
    triggerInstall,
  };
}
