import { useState } from 'react';
import { RUN_TYPES, localToday, parseDuration, formatDuration, paceMinPerKm, speedKmh, formatPace, estimateCalories } from '../../../shared/metrics.js';
import { useStore } from '../store.jsx';
import { Field } from './ui.jsx';

const blank = () => ({ date: localToday(), type: 'Easy Run', distanceKm: '', time: '', calories: '', effort: '', notes: '' });

export default function WorkoutForm({ workout, onSaved }) {
  const { user, mutate } = useStore();
  const [form, setForm] = useState(() => workout ? {
    ...workout,
    time: formatDuration(workout.durationSec),
    calories: workout.caloriesEstimated ? '' : workout.calories,
    effort: workout.effort ?? '',
  } : blank());
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const km = Number(form.distanceKm);
  const sec = parseDuration(form.time);
  const pace = paceMinPerKm(km, sec);
  const speed = speedKmh(km, sec);

  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (!(km > 0)) found.distanceKm = 'Enter the distance in km.';
    if (!sec) found.durationSec = 'Use mm:ss or h:mm:ss, for example 27:45.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await mutate(workout ? `/workouts/${workout.id}` : '/workouts',
        { method: workout ? 'PUT' : 'POST', body: { ...form, durationSec: sec } },
        workout ? 'Workout updated.' : 'Workout saved.');
      if (!workout) setForm(blank());
      onSaved?.();
    } catch (err) {
      setErrors(err.fields || { form: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Date" error={errors.date}>
        <input className="input" type="date" max={localToday()} value={form.date} onChange={set('date')} />
      </Field>
      <Field label="Training type" error={errors.type}>
        <select className="input" value={form.type} onChange={set('type')}>
          {RUN_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </Field>
      <Field label="Distance (km)" error={errors.distanceKm}>
        <input className="input" inputMode="decimal" type="number" step="0.01" min="0" value={form.distanceKm} onChange={set('distanceKm')} placeholder="5.00" />
      </Field>
      <Field label="Time taken" error={errors.durationSec} hint="mm:ss, h:mm:ss, or whole minutes">
        <input className="input" value={form.time} onChange={set('time')} placeholder="27:45" />
      </Field>
      <div className="sm:col-span-2 grid grid-cols-2 gap-3 rounded-xl bg-raised p-4" aria-live="polite">
        <div><p className="text-sm text-muted">Average pace</p><p className="font-display text-3xl font-bold">{formatPace(pace)} <span className="text-base text-muted">min/km</span></p></div>
        <div><p className="text-sm text-muted">Average speed</p><p className="font-display text-3xl font-bold">{speed ? speed.toFixed(2) : '–'} <span className="text-base text-muted">km/h</span></p></div>
      </div>
      <Field label="Calories burned" error={errors.calories}
        hint={`Leave empty to estimate from distance and your weight (${user.weightKg} kg)`}>
        <input className="input" type="number" min="0" value={form.calories} onChange={set('calories')}
          placeholder={km > 0 ? `About ${estimateCalories(km, user.weightKg)}` : ''} />
      </Field>
      <Field label="Effort, 1 to 10 (optional)" error={errors.effort} hint="How hard it felt. Used for training load.">
        <input className="input" type="number" min="1" max="10" value={form.effort} onChange={set('effort')} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Notes (optional)">
          <textarea className="input" rows="2" maxLength="500" value={form.notes} onChange={set('notes')} />
        </Field>
      </div>
      {errors.form && <p role="alert" className="sm:col-span-2 text-bad text-sm">{errors.form}</p>}
      <button className="btn btn-primary sm:col-span-2" disabled={busy}>{workout ? 'Save changes' : 'Save workout'}</button>
    </form>
  );
}
