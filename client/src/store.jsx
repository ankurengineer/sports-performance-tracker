import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { saveForOffline } from './pwa.js';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

/** Holds the signed-in athlete's data. Every change reloads it from the server,
 *  so each page and chart updates from the same source of truth. */
export function StoreProvider({ user, setUser, children }) {
  const [data, setData] = useState({ workouts: [], goals: [], notifications: [] });
  const [status, setStatus] = useState('loading');
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const toast = useCallback((message, tone = 'good') => {
    const id = ++nextId.current;
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [workouts, goals, notifications] = await Promise.all([api('/workouts'), api('/goals'), api('/notifications')]);
      setData({ workouts, goals, notifications });
      setStatus('ready');
      saveForOffline();
    } catch (err) {
      setStatus('error');
      toast(err.message, 'bad');
    }
  }, [toast]);

  useEffect(() => { refresh(); }, [refresh]);

  /** Run a write, announce records and goals, reload. Errors go to the caller. */
  const mutate = useCallback(async (path, options, success) => {
    const result = await api(path, options);
    if (success) toast(success);
    result?.records?.forEach((r) => toast(`New personal record. ${r}`, 'record'));
    result?.goalsReached?.forEach((g) => toast(g, 'record'));
    await refresh();
    return result;
  }, [refresh, toast]);

  return (
    <Ctx.Provider value={{ ...data, status, user, setUser, mutate, refresh, toast }}>
      {children}
      <div aria-live="polite" className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96">
        {toasts.map((t) => (
          <div key={t.id} className={`animate-rise rounded-xl border bg-raised px-4 py-3 text-sm shadow-xl ${
            t.tone === 'bad' ? 'border-bad' : t.tone === 'record' ? 'border-warn' : 'border-good'}`}>
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
