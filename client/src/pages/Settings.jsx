import { useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Field, Modal } from '../components/ui.jsx';

export default function Settings() {
  const { workouts, mutate, toast, setUser } = useStore();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [confirm, setConfirm] = useState(null);
  const samples = workouts.filter((w) => w.isSample).length;

  const run = async (fn) => { try { await fn(); setConfirm(null); } catch (e) { toast(e.message, 'bad'); } };

  const changePassword = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/auth/password', { method: 'PUT', body: pw });
      setPw({ currentPassword: '', newPassword: '' });
      toast('Password changed.');
    });
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Sample data">
          <p className="mb-3 text-sm text-muted">{samples} sample workouts in your history. Sample workouts you edit become your own. Loading also adds example goals where you have none.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-ghost" onClick={() => run(() => mutate('/sample-data', { method: 'POST' }, 'Sample workouts loaded.'))}>Load sample workouts</button>
            <button className="btn btn-ghost" disabled={!samples} onClick={() => run(() => mutate('/sample-data', { method: 'DELETE' }, 'Sample workouts removed.'))}>Remove sample workouts</button>
          </div>
        </Card>
        <Card title="Export">
          <p className="mb-3 text-sm text-muted">Download every workout as a spreadsheet file.</p>
          <a className="btn btn-ghost" href="/api/export.csv" download>Export CSV</a>
        </Card>
        <Card title="Password">
          <form onSubmit={changePassword} className="space-y-3">
            <Field label="Current password"><input className="input" type="password" autoComplete="current-password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
            <Field label="New password"><input className="input" type="password" autoComplete="new-password" required minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
            <button className="btn btn-ghost">Change password</button>
          </form>
        </Card>
        <Card title="Delete data">
          <p className="mb-3 text-sm text-muted">These cannot be undone. Export first if you want a copy.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-danger" onClick={() => setConfirm('workouts')}>Delete all workouts</button>
            <button className="btn btn-danger" onClick={() => setConfirm('account')}>Delete account</button>
          </div>
        </Card>
      </div>
      {confirm && (
        <Modal title={confirm === 'account' ? 'Delete your account?' : 'Delete all workouts?'} onClose={() => setConfirm(null)}>
          <p className="mb-4 text-sm">{confirm === 'account' ? 'Your profile, workouts and goals will be erased.' : `All ${workouts.length} workouts will be erased.`}</p>
          <button className="btn btn-danger" onClick={() => run(async () => {
            if (confirm === 'account') {
              await api('/auth/account', { method: 'DELETE' });
              setUser(null);
            } else await mutate('/all-workouts', { method: 'DELETE' }, 'All workouts deleted.');
          })}>{confirm === 'account' ? 'Delete account' : 'Delete all workouts'}</button>
        </Modal>
      )}
    </>
  );
}
