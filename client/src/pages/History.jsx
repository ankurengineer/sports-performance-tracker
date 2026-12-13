import { useMemo, useState } from 'react';
import { RUN_TYPES, paceMinPerKm, speedKmh, formatPace, formatDuration, longDate } from '../../../shared/metrics.js';
import { summarize } from '../../../shared/analytics.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Modal, Field, Empty } from '../components/ui.jsx';
import { TYPE_COLORS } from '../components/charts.jsx';
import WorkoutForm from '../components/WorkoutForm.jsx';

const PAGE = 15;
const NO_FILTER = { q: '', type: '', from: '', to: '', min: '', sort: 'new' };
const SORTS = {
  new: (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
  old: (a, b) => a.date.localeCompare(b.date) || a.id - b.id,
  far: (a, b) => b.distanceKm - a.distanceKm,
  fast: (a, b) => a.durationSec / a.distanceKm - b.durationSec / b.distanceKm,
};

export default function History() {
  const { workouts, mutate, toast } = useStore();
  const [f, setF] = useState(NO_FILTER);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null); // null | 'new' | workout
  const [deleting, setDeleting] = useState(null);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setPage(0); };

  const rows = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return workouts.filter((w) =>
      (!q || `${w.type} ${w.notes} ${w.date} ${longDate(w.date)}`.toLowerCase().includes(q)) &&
      (!f.type || w.type === f.type) && (!f.from || w.date >= f.from) && (!f.to || w.date <= f.to) &&
      (!f.min || w.distanceKm >= Number(f.min))).sort(SORTS[f.sort]);
  }, [workouts, f]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const totals = summarize(rows);

  async function confirmDelete() {
    try {
      await mutate(`/workouts/${deleting.id}`, { method: 'DELETE' }, 'Workout deleted.');
      setDeleting(null);
    } catch (e) { toast(e.message, 'bad'); }
  }

  return (
    <>
      <PageHeader title="Workout History" description={`${rows.length} of ${workouts.length} workouts, ${totals.distanceKm} km.`}>
        <a className="btn btn-ghost" href="/api/export.csv" download>Export CSV</a>
        <button className="btn btn-primary" onClick={() => setEditing('new')}>Add workout</button>
      </PageHeader>

      <Card>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Search"><input className="input" type="search" value={f.q} onChange={set('q')} placeholder="Type, note or date" /></Field>
          <Field label="Type">
            <select className="input" value={f.type} onChange={set('type')}><option value="">All</option>{RUN_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
          </Field>
          <Field label="From"><input className="input" type="date" value={f.from} onChange={set('from')} /></Field>
          <Field label="To"><input className="input" type="date" value={f.to} onChange={set('to')} /></Field>
          <Field label="Minimum km"><input className="input" type="number" min="0" value={f.min} onChange={set('min')} /></Field>
          <Field label="Sort by">
            <select className="input" value={f.sort} onChange={set('sort')}>
              <option value="new">Newest first</option><option value="old">Oldest first</option><option value="far">Longest distance</option><option value="fast">Fastest pace</option>
            </select>
          </Field>
        </div>
        <button className="mt-3 cursor-pointer text-sm text-muted underline" onClick={() => { setF(NO_FILTER); setPage(0); }}>Clear filters</button>

        {!rows.length ? (
          <div className="mt-4"><Empty title="No workouts match">{workouts.length ? 'Change or clear the filters.' : 'Add your first workout.'}</Empty></div>
        ) : (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted max-md:sr-only">
              <tr>{['Date', 'Type', 'Distance', 'Time', 'Pace /km', 'Speed km/h', 'Calories', ''].map((h) => <th key={h} className="py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.slice(current * PAGE, (current + 1) * PAGE).map((w) => (
                <tr key={w.id} className="border-t border-line max-md:grid max-md:grid-cols-3 max-md:gap-x-2 max-md:gap-y-1 max-md:py-3 md:[&>td]:py-3">
                  <td className="max-md:col-span-3 max-md:font-semibold">{longDate(w.date)}{w.isSample && <span className="ml-2 rounded bg-raised px-1.5 text-xs text-muted">Sample</span>}</td>
                  <td><span className="mr-2 inline-block size-2 rounded-full" style={{ background: TYPE_COLORS[w.type] }} />{w.type}{w.notes && <span className="block max-w-48 truncate text-xs text-muted" title={w.notes}>{w.notes}</span>}</td>
                  <td>{w.distanceKm} km</td>
                  <td>{formatDuration(w.durationSec)}</td>
                  <td>{formatPace(paceMinPerKm(w.distanceKm, w.durationSec))}<span className="md:hidden text-muted"> /km</span></td>
                  <td>{speedKmh(w.distanceKm, w.durationSec).toFixed(1)}<span className="md:hidden text-muted"> km/h</span></td>
                  <td>{w.calories}<span className="md:hidden text-muted"> kcal</span></td>
                  <td className="whitespace-nowrap text-right max-md:col-span-3">
                    <button className="cursor-pointer px-2 py-1 underline" onClick={() => setEditing(w)} aria-label={`Edit ${w.type} on ${longDate(w.date)}`}>Edit</button>
                    <button className="cursor-pointer px-2 py-1 text-bad underline" onClick={() => setDeleting(w)} aria-label={`Delete ${w.type} on ${longDate(w.date)}`}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <button className="btn btn-ghost" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
            <span className="text-muted">Page {current + 1} of {pages}</span>
            <button className="btn btn-ghost" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
          </div>
        )}
      </Card>

      {editing && (
        <Modal title={editing === 'new' ? 'Add workout' : 'Edit workout'} onClose={() => setEditing(null)}>
          <WorkoutForm workout={editing === 'new' ? null : editing} onSaved={() => setEditing(null)} />
        </Modal>
      )}
      {deleting && (
        <Modal title="Delete this workout?" onClose={() => setDeleting(null)}>
          <p className="mb-4 text-sm">{deleting.type}, {deleting.distanceKm} km on {longDate(deleting.date)}. This cannot be undone.</p>
          <button className="btn btn-danger" onClick={confirmDelete}>Delete workout</button>
        </Modal>
      )}
    </>
  );
}
