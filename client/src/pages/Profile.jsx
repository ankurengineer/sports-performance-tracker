import { useState } from 'react';
import { api } from '../api.js';
import { personalRecords } from '../../../shared/analytics.js';
import { RUN_TYPES, longDate } from '../../../shared/metrics.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Field } from '../components/ui.jsx';

export default function Profile() {
  const { user, setUser, workouts, toast } = useStore();
  const [form, setForm] = useState({ ...user, age: user.age ?? '' });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggle = (t) => setForm({
    ...form,
    preferredTypes: form.preferredTypes.includes(t) ? form.preferredTypes.filter((x) => x !== t) : [...form.preferredTypes, t],
  });

  async function save(e) {
    e.preventDefault();
    try {
      setUser(await api('/profile', { method: 'PUT', body: form }));
      setErrors({});
      toast('Profile saved.');
    } catch (err) { setErrors(err.fields || { form: err.message }); }
  }
  const input = (key, label, props = {}) => (
    <Field label={label} error={errors[key]}><input className="input" value={form[key]} onChange={set(key)} {...props} /></Field>
  );
  const select = (key, label, options) => (
    <Field label={label} error={errors[key]}>
      <select className="input" value={form[key]} onChange={set(key)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
    </Field>
  );

  return (
    <>
      <PageHeader title="Athlete Profile" description={user.email} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Details">
          <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
            {input('name', 'Name')}
            {input('age', 'Age', { type: 'number' })}
            {input('sport', 'Sport')}
            {select('experience', 'Experience level', ['Beginner', 'Intermediate', 'Advanced', 'Competitive'])}
            {input('weightKg', 'Weight (kg)', { type: 'number' })}
            {input('daysPerWeek', 'Target run days per week', { type: 'number', min: 1, max: 7 })}
            {select('preferredTime', 'Preferred training time', ['Morning', 'Afternoon', 'Evening', 'Any time'])}
            <fieldset className="sm:col-span-2 text-sm">
              <legend className="mb-2 text-muted">Preferred training types</legend>
              <div className="flex flex-wrap gap-3">
                {RUN_TYPES.map((t) => (
                  <label key={t} className="flex items-center gap-2"><input type="checkbox" className="accent-track" checked={form.preferredTypes.includes(t)} onChange={() => toggle(t)} />{t}</label>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2">
              <Field label="Fitness goals"><textarea className="input" rows="3" value={form.fitnessGoals} onChange={set('fitnessGoals')} /></Field>
            </div>
            {errors.form && <p role="alert" className="sm:col-span-2 text-bad text-sm">{errors.form}</p>}
            <button className="btn btn-primary sm:col-span-2">Save profile</button>
          </form>
        </Card>
        <Card title="Personal bests" aside="From your workouts">
          <ul className="divide-y divide-line">
            {personalRecords(workouts).map((r) => (
              <li key={r.key} className="py-3">
                <p className="text-sm text-muted">{r.label}</p>
                <p className="font-display text-2xl font-bold">{r.value || '–'}</p>
                {r.workout && <p className="text-xs text-muted">{longDate(r.workout.date)}</p>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
