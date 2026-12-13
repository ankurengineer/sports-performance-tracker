import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import { StoreProvider, useStore } from './store.jsx';
import { longDate } from '../../shared/metrics.js';
import Auth from './pages/Auth.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Tracker from './pages/Tracker.jsx';
import Analytics from './pages/Analytics.jsx';
import Goals from './pages/Goals.jsx';
import History from './pages/History.jsx';
import Insights from './pages/Insights.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';

const PAGES = [
  ['/', 'Dashboard', Dashboard, 'M4 13h6V4H4zm10 7h6V4h-6zM4 20h6v-4H4z'],
  ['/tracker', 'Running Tracker', Tracker, 'M12 8v4l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18'],
  ['/analytics', 'Performance Analytics', Analytics, 'M4 19V5m0 14h16M7 15l4-5 3 3 5-7'],
  ['/goals', 'Training Goals', Goals, 'M6 21V4h12l-3 4 3 4H6'],
  ['/history', 'Workout History', History, 'M5 6h14M5 12h14M5 18h9'],
  ['/insights', 'AI Insights', Insights, 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2'],
  ['/profile', 'Athlete Profile', Profile, 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-7 9c0-4 3-6 7-6s7 2 7 6'],
  ['/settings', 'Settings', Settings, 'M4 7h10m4 0h2M4 17h4m4 0h8M16 5v4m-6 6v4'],
];

const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

function Notifications() {
  const { notifications, mutate, toast } = useStore();
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.isRead).length;
  async function toggle() {
    setOpen(!open);
    if (!open && unread) mutate('/notifications/read', { method: 'POST' }).catch((e) => toast(e.message, 'bad'));
  }
  return (
    <div className="relative">
      <button className="btn btn-ghost" onClick={toggle} aria-expanded={open}>
        <Icon d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7m4 11h4" />
        <span className="max-sm:sr-only">Notifications</span>
        {unread > 0 && <span className="rounded-full bg-track px-2 text-xs text-ink">{unread}</span>}
      </button>
      {open && (
        <div className="animate-rise absolute right-0 z-30 mt-2 w-72 max-h-80 overflow-auto rounded-xl border border-line bg-raised p-2 shadow-xl">
          {notifications.length === 0 && <p className="p-3 text-sm text-muted">You'll see a note here when you reach a goal.</p>}
          {notifications.map((n) => (
            <p key={n.id} className="border-b border-line p-3 text-sm last:border-0">
              {n.message}<span className="block text-xs text-muted">{longDate(n.createdAt.slice(0, 10))}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function Shell() {
  const { user, status, refresh, setUser, toast } = useStore();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [pathname]);

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      setUser(null);
    } catch (e) { toast(e.message, 'bad'); }
  }

  return (
    <div className="min-h-dvh lg:flex">
      {menu && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setMenu(false)} />}
      <aside id="sidebar" className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-panel p-4 transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${menu ? '' : '-translate-x-full max-lg:invisible'}`}>
        <p className="mb-6 px-3 font-display text-xl font-bold leading-tight">Sports Performance <span className="block">Tracker</span></p>
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto">
          {PAGES.map(([path, label, , icon]) => (
            <NavLink key={path} to={path} end
              className={({ isActive }) => `flex items-center gap-3 rounded-lg border-l-4 px-3 py-2.5 text-sm font-semibold transition-colors ${
                isActive ? 'border-track bg-raised text-chalk' : 'border-transparent text-muted hover:bg-raised hover:text-chalk'}`}>
              <Icon d={icon} />{label}
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost mt-4" onClick={logout}>Sign out</button>
      </aside>
      <div className="min-w-0 flex-1">
        <OfflineBanner />
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 lg:px-8">
          <button className="btn btn-ghost lg:hidden" aria-controls="sidebar" aria-expanded={menu} onClick={() => setMenu(true)}>
            <Icon d="M4 6h16M4 12h16M4 18h16" />Menu
          </button>
          <p className="truncate text-sm text-muted max-lg:hidden">{user.name}, {user.sport}, {user.experience}</p>
          <Notifications />
        </div>
        <main key={pathname} className="animate-rise mx-auto max-w-6xl p-4 lg:p-8">
          {status === 'loading' && <p className="text-muted">Loading your training data…</p>}
          {status === 'error' && <div className="card"><p className="mb-3">Your data could not be loaded.</p><button className="btn btn-primary" onClick={refresh}>Try again</button></div>}
          {status === 'ready' && (
            <Routes>
              {PAGES.map(([path, , Page]) => <Route key={path} path={path} element={<Page />} />)}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    api('/auth/me').then(setUser).catch(() => setUser(null));
    const out = () => setUser(null);
    window.addEventListener('spt:signed-out', out);
    return () => window.removeEventListener('spt:signed-out', out);
  }, []);
  if (user === undefined) return <p className="p-8 text-muted">Loading…</p>;
  if (!user) return <><OfflineBanner /><Auth onSignedIn={setUser} /></>;
  return <StoreProvider user={user} setUser={setUser}><Shell /></StoreProvider>;
}
