import { useState } from 'react';
import { goalProgress, goalTitle } from '../../../shared/analytics.js';
import { localToday, parseDuration, formatDuration } from '../../../shared/metrics.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Bar, Field } from '../components/ui.jsx';

const KINDS = [
  ['weekly_distance', 'Weekly running distance', 'km', '30'],
  ['monthly_workouts', 'Monthly workouts', 'workouts', '16'],
  ['race_5', '5K goal time', 'mm:ss', '25:00'],
  ['race_10', '10K goal time', 'mm:ss', '52:00'],
  ['race_15', '15K goal time', 'h:mm:ss', '1:22:00'],
];

function GoalCard({ kind, label, unit, example, goal }) {
  const { workouts, mutate } = useStore();
  const isRace = kind.startsWith('race');
  const shown = goal ? (isRace ? formatDuration(goal.target) : String(goal.target)) : '';
  const [value, setValue] = useState(shown);
  const [error, setError] = useState('');
  const p = goal && goalProgress(goal, workouts, localToday());

  async function save(e) {
    e.preventDefault();
    const target = isRace ? parseDuration(value) : Number(value);
    if (!target || target <= 0) return setError(isRace ? `Enter a time such as ${example}.` : 'Enter a number above zero.');
    try {
      setError('');
      await mutate('/goals', { method: 'PUT', body: { kind, target } }, 'Goal saved.');
    } catch (err) { setError(err.message); }
  }
  async function remove() {
    try {
      await mutate(`/goals/${goal.id}`, { method: 'DELETE' }, 'Goal removed.');
      setValue('');
    } catch (err) { setError(err.message); }
  }

  return (
    <Card title={label} aside={p?.achieved && <span className="font-semibold text-good">✓ Achieved</span>}>
      {goal ? (
        <>
          <p className="mb-2 text-sm">{goalTitle(goal)}</p>
          <Bar pct={p.pct} done={p.achieved} label={label} />
          <p className="mt-2 mb-4 text-sm text-muted">
            {!isRace && `${+p.current.toFixed(2)} of ${p.target} ${unit} this ${kind === 'weekly_distance' ? 'week' : 'month'}`}
            {isRace && (p.current ? `Best so far ${formatDuration(p.current)}` : `No ${p.distance}K run logged yet`)}
            {isRace && !p.achieved && p.current && `, ${formatDuration(p.current - p.target)} to cut`}
            {isRace && p.predicted && `. Predicted today: ${formatDuration(p.predicted)} (estimate)`}
          </p>
        </>
      ) : <p className="mb-4 text-sm text-muted">No target set.</p>}
      <form onSubmit={save} noValidate className="flex flex-wrap items-end gap-2">
        <div className="min-w-32 flex-1">
          <Field label={`Target (${unit})`} error={error}>
            <input className="input" value={value} onChange={(e) => setValue(e.target.value)} placeholder={example} />
          </Field>
        </div>
        <button className="btn btn-primary">{goal ? 'Update' : 'Set goal'}</button>
        {goal && <button type="button" className="btn btn-ghost" onClick={remove}>Remove</button>}
      </form>
    </Card>
  );
}

export default function Goals() {
  const { goals } = useStore();
  return (
    <>
      <PageHeader title="Training Goals" description="Weekly and monthly targets reset each period. You are notified when a goal is reached." />
      <div className="grid gap-4 md:grid-cols-2">
        {KINDS.map(([kind, label, unit, example]) => (
          <GoalCard key={kind} kind={kind} label={label} unit={unit} example={example} goal={goals.find((g) => g.kind === kind)} />
        ))}
      </div>
    </>
  );
}
