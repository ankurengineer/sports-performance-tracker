import { localToday } from '../../shared/metrics.js';

const enabled = () => import.meta.env.PROD && 'serviceWorker' in navigator;

export function registerServiceWorker() {
  if (!enabled()) return; // the dev server is left uncached
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .catch((err) => console.warn('Service worker registration failed:', err));
  });
}

/** Fetch every screen's data once through the worker so it is available offline,
 *  including screens the athlete has not opened yet. */
export async function saveForOffline() {
  if (!enabled() || !navigator.onLine) return;
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
  }
  const headers = { 'X-Local-Date': localToday() };
  await Promise.allSettled(
    ['/auth/me', '/workouts', '/goals', '/notifications', '/insights'].map((p) => fetch(`/api${p}`, { headers })),
  );
}
