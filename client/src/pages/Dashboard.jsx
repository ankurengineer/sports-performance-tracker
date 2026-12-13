import { useState } from 'react';
import { Link } from 'react-router-dom';
import { summarize, bucketSeries, personalRecords, goalProgress } from '../../../shared/analytics.js';
import { localToday, weekStart, monthKey, addDays, addMonths, formatPace, formatDuration, paceMinPerKm, longDate } from '../../../shared/metrics.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Stat, Segmented, Empty } from '../components/ui.jsx';
import { Chart, TYPE_COLORS } from '../components/charts.jsx';
import TrackRing from '../components/TrackRing.jsx';

export default function Dashboard() {
  const { workouts, goals, user } = useStore();
  const [period, setPeriod] = useState('week');
  const today = localToday();
  const all = summarize(workouts);

  // Compare like with like: this period to date vs the same number of days last period.
  const inRange = (from, to) => summarize(workouts.filter((w) => w.date >= from && w.date <= to));
  const start = period === 'week' ? weekStart(today) : `${monthKey(today)}-01`;
  const prevStart = period === 'week' ? addDays(start, -7) : `${addMonths(monthKey(today), -1)}-01`;
  const sameDay = period === 'week' ? addDays(today, -7)
    : [`${addMonths(monthKey(today), -1)}-${today.slice(8)}`, addDays(start, -1)].sort()[0];
  const now = inRange(start, today);
  const prev = inRange(prevStart, sameDay);
  const delta = prev.distanceKm ? Math.round(((now.distanceKm - prev.distanceKm) / prev.distanceKm) * 100) : null;

  const weekKm = inRange(weekStart(today), today).distanceKm;
  const weekly = goals.find((g) => g.kind === 'weekly_distance');
  const progress = weekly && goalProgress(weekly, workouts, today);

  if (!workouts.length) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <Empty title="No workouts yet">
          <Link className="btn btn-primary mt-3" to="/tracker">Log your first run</Link>
          <p className="mt-3">Or load sample workouts from <Link className="underline" to="/settings">Settings</Link>.</p>
        </Empty>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" description={`Welcome back, ${user.name}.`}>
        <Link className="btn btn-primary" to="/tracker">Log a run</Link>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2" title="This week">
          <div className="flex justify-center"><TrackRing current={weekKm} target={weekly?.target} /></div>
          <p className="mt-3 text-center text-sm text-muted">
            {!weekly ? <Link className="underline" to="/goals">Set a weekly distance target</Link>
              : progress.achieved ? 'Weekly target reached.' : `${(weekly.target - progress.current).toFixed(1)} km to go.`}
          </p>
        </Card>
        <div className="grid grid-cols-2 gap-4 lg:col-span-3">
          <Stat label="Total workouts" value={all.count} />
          <Stat label="Total running distance" value={all.distanceKm.toLocaleString(undefined, { maximumFractionDigits: 1 })} unit="km" />
          <Stat label="Average running pace" value={formatPace(all.pace)} unit="/km" note="Total time divided by total distance" />
          <Stat label="Calories burned" value={all.calories.toLocaleString()} unit="kcal" note="Includes estimates" />
        </div>
      </div>

      <Card className="mt-4" title="Progress" aside={<Segmented label="Progress period" value={period} onChange={setPeriod} options={[['week', 'Weekly'], ['month', 'Monthly']]} />}>
        <p className="mb-3 text-sm">
          <strong>{now.distanceKm} km</strong> in {now.count} runs this {period}.{' '}
          <span className="text-muted">
            {delta === null ? 'No earlier runs to compare with.'
              : `${delta >= 0 ? 'Up' : 'Down'} ${Math.abs(delta)}% on the same point last ${period} (${prev.distanceKm} km).`}
          </span>
        </p>
        <Chart data={bucketSeries(workouts, period, today)} dataKey="distanceKm" name="Distance (km)" />
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Recent training" aside={<Link className="underline" to="/history">View all</Link>}>
          <ul className="divide-y divide-line">
            {workouts.slice(0, 5).map((w) => (
              <li key={w.id} className="flex items-center gap-3 py-3">
                <span className="h-9 w-1 rounded-full" style={{ background: TYPE_COLORS[w.type] }} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{w.type}</p>
                  <p className="text-xs text-muted">{longDate(w.date)}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-semibold">{w.distanceKm} km</p>
                  <p className="text-xs text-muted">{formatDuration(w.durationSec)}, {formatPace(paceMinPerKm(w.distanceKm, w.durationSec))} /km</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Personal records">
          <ul className="divide-y divide-line">
            {personalRecords(workouts).map((r) => (
              <li key={r.key} className="flex justify-between gap-3 py-3">
                <span>{r.label}<span className="block text-xs text-muted">{r.workout ? longDate(r.workout.date) : 'No qualifying run yet'}</span></span>
                <span className="font-display text-xl font-bold">{r.value || '–'}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
