import { useEffect, useState } from 'react';

/** Shown when the device is offline or the data on screen came from the saved copy. */
export default function OfflineBanner() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [savedAt, setSavedAt] = useState(null);

  useEffect(() => {
    const down = () => setOffline(true);
    const up = () => { setOffline(false); setSavedAt(null); };
    const data = (e) => setSavedAt(e.detail); // a time when cached, null when live
    window.addEventListener('offline', down);
    window.addEventListener('online', up);
    window.addEventListener('spt:data-source', data);
    return () => {
      window.removeEventListener('offline', down);
      window.removeEventListener('online', up);
      window.removeEventListener('spt:data-source', data);
    };
  }, []);

  if (!offline && !savedAt) return null;
  return (
    <p role="status" className="border-b border-warn bg-raised px-4 py-2 text-sm">
      {offline ? "You're offline." : "Can't reach the server."}{' '}
      {savedAt && `Showing data saved ${new Date(savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. `}
      Changes and CSV export need a connection.
    </p>
  );
}
