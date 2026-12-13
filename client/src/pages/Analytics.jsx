import { useState } from 'react';
import { summarize, bucketSeries, personalRecords, matchesDistance } from '../../../shared/analytics.js';
import { RUN_TYPES, RACE_DISTANCES, localToday, monthKey, addMonths, monthLabel, formatPace, formatDuration, longDate, shortDate } from '../../../shared/metrics.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Segmented, Empty } from '../components/ui.jsx';
import { Chart, TYPE_COLORS } from '../components/charts.jsx';

const RANGE_TEXT = { week: 'last 12 weeks', month: 'last 12 months', year: 'by year' };

export default function Analytics() {
  const { workouts } = useStore();
  const [gran, setGran] = useState('week');
  const [type, setType] = useState('All');
  const [race, setRace] = useState(5);
  const today = localToday();
  const filtered = type === 'All' ? workouts : workouts.filter((w) => w.type === type);
  const series = bucketSeries(filtered, gran, today).map((b) => ({ ...b, hours: +(b.durationSec / 3600).toFixed(2) }));
  const from = gran === 'week' ? series[0].key : gran === 'month' ? `${series[0].key}-01` : `${series[0].key}-01-01`;
  const visible = filtered.filter((w) => w.date >= from);
  const shown = summarize(visible);

  // Month-on-month table, and the same month last year when it exists.
  const month = (key) => ({ key, ...summarize(filtered.filter((w) => monthKey(w.date) === key)) });
  const months = [0, -1, -2, -3, -12].map((n) => month(addMonths(monthKey(today), n))).filter((m, i) => i < 4 || m.count);

  // Running best for a race distance: one point each time the record fell.
  let bestSec = Infinity;
  const progression = [...filtered].reverse().filter((w) => matchesDistance(w, race) && w.durationSec < bestSec && (bestSec = w.durationSec))
    .map((w) => ({ label: `${shortDate(w.date)} ${w.date.slice(2, 4)}`, seconds: w.durationSec }));

  if (!workouts.length) return (<><PageHeader title="Performance Analytics" /><Empty title="No data to chart">Log a run to see your trends.</Empty></>);

  return (
    <>
      <PageHeader title="Performance Analytics" description={`${shown.count} runs and ${shown.distanceKm} km, ${RANGE_TEXT[gran]}.`}>
        <Segmented label="Group by" value={gran} onChange={setGran} options={[['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']]} />
        <select aria-label="Training type" className="input !w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="All">All training types</option>
          {RUN_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Running distance" aside="km"><Chart data={series} dataKey="distanceKm" name="Distance (km)" /></Card>
        <Card title="Average pace" aside="min/km, higher on the chart is faster">
          <Chart data={series} dataKey="pace" name="Pace (/km)" kind="line" format={formatPace} reversed />
        </Card>
        <Card title="Training volume" aside="hours running"><Chart data={series} dataKey="hours" name="Hours" /></Card>
        <Card title="Training load" aside="minutes × effort"><Chart data={series} dataKey="load" name="Load" /></Card>
        <Card title="Workout frequency" aside="sessions"><Chart data={series} dataKey="count" name="Sessions" /></Card>
        <Card title="Sessions by type" aside={RANGE_TEXT[gran]}>
          <ul className="space-y-3">
            {RUN_TYPES.map((t) => {
              const n = visible.filter((w) => w.type === t).length;
              return (
                <li key={t} className="grid grid-cols-[6rem_1fr_2.5rem] items-center gap-3 text-sm">
                  <span>{t}</span>
                  <span className="h-3 rounded-r" style={{ width: `${shown.count ? (n / shown.count) * 100 : 0}%`, background: TYPE_COLORS[t] }} />
                  <span className="text-right tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="lg:col-span-2" title="Monthly comparison" aside="The current month is still in progress">
          <Chart data={[...months].reverse().map((m) => ({ ...m, label: monthLabel(m.key) }))} dataKey="distanceKm" name="Distance (km)" height={200} />
          <div className="overflow-x-auto">
            <table className="mt-3 w-full min-w-md text-sm">
              <thead className="text-left text-muted"><tr><th className="py-2 font-medium">Month</th><th className="font-medium">Runs</th><th className="font-medium">Distance</th><th className="font-medium">Pace</th><th className="font-medium">Time</th></tr></thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key} className="border-t border-line"><td className="py-2">{monthLabel(m.key)}</td><td>{m.count}</td><td>{m.distanceKm} km</td><td>{formatPace(m.pace)}</td><td>{formatDuration(m.durationSec)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Personal best progression" aside={<Segmented label="Race distance" value={race} onChange={setRace} options={RACE_DISTANCES.map((d) => [d, `${d}K`])} />}>
          <Chart data={progression} dataKey="seconds" name={`Best ${race}K`} kind="line" format={formatDuration} reversed />
        </Card>
        <Card title="Personal bests" aside="All time, for the selected type">
          <ul className="divide-y divide-line">
            {personalRecords(filtered).map((r) => (
              <li key={r.key} className="flex justify-between py-2.5 text-sm">
                <span>{r.label}</span>
                <span className="text-right"><strong>{r.value || '–'}</strong>{r.workout && <span className="block text-xs text-muted">{longDate(r.workout.date)}</span>}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
