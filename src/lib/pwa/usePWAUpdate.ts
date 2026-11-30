import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

const CHECK_THROTTLE_MS = 5 * 60 * 1000;
const PERIODIC_CHECK_MS = 60 * 60 * 1000;

/**
 * Registers the Service Worker in prompt mode, checks periodically and on
 * tab focus for new GitHub Pages deployments, and exposes a one-click reload trigger.
 */
export function usePWAUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const lastCheckRef = useRef<number>(Date.now());

  useEffect(() => {
    if (import.meta.env.DEV) {
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => { void r.unregister(); });
        });
      }
      return;
    }

    let intervalId: number | undefined;
    let registrationRef: ServiceWorkerRegistration | undefined;

    const triggerVersionCheck = () => {
      if (!registrationRef || !navigator.onLine) return;
      const now = Date.now();
      if (now - lastCheckRef.current < CHECK_THROTTLE_MS) return;
      lastCheckRef.current = now;
      void registrationRef.update().catch(() => {});
    };

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onRegisteredSW(_swUrl, reg) {
        registrationRef = reg;
        if (!reg) return;
        intervalId = window.setInterval(() => {
          if (navigator.onLine) void reg.update().catch(() => {});
        }, PERIODIC_CHECK_MS);
      },
    });

    updateSwRef.current = updateSW;

    const onVisible = () => {
      if (document.visibilityState === 'visible') triggerVersionCheck();
    };
    window.addEventListener('focus', triggerVersionCheck);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      if (intervalId) window.clearInterval(intervalId);
      window.removeEventListener('focus', triggerVersionCheck);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const applyUpdate = () => {
    setNeedRefresh(false);
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
    }
    window.setTimeout(reloadOnce, 500);

    if (updateSwRef.current) {
      void updateSwRef.current(true);
    } else {
      reloadOnce();
    }
  };

  return { needRefresh, applyUpdate, dismissUpdate: () => setNeedRefresh(false) };
}
