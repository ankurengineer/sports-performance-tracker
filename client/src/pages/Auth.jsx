import { useState } from 'react';
import { api } from '../api.js';
import { Field, Segmented } from '../components/ui.jsx';

export default function Auth({ onSignedIn }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', sampleData: true });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function send(path, body) {
    setBusy(true);
    setError('');
    try {
      onSignedIn(await api(path, { method: 'POST', body }));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-sm">
        <h1 className="text-4xl leading-none">Sports Performance Tracker</h1>
        <p className="mt-2 mb-6 text-muted">Log your runs, set targets and see whether you are getting faster.</p>
        <form className="card space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); send(`/auth/${mode}`, form); }}>
          <Segmented label="Account" value={mode} onChange={(m) => { setMode(m); setError(''); }} options={[['login', 'Sign in'], ['register', 'Create account']]} />
          {mode === 'register' && <Field label="Name"><input className="input" autoComplete="name" value={form.name} onChange={set('name')} /></Field>}
          <Field label="Email"><input className="input" type="email" autoComplete="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Password" hint={mode === 'register' ? 'At least 8 characters' : undefined}>
            <input className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={set('password')} />
          </Field>
          {mode === 'register' && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-track" checked={form.sampleData} onChange={set('sampleData')} />
              Start with sample workouts
            </label>
          )}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        <button className="btn btn-ghost mt-3 w-full" disabled={busy} onClick={() => send('/auth/demo')}>Open the demo athlete</button>
      </div>
    </main>
  );
}
