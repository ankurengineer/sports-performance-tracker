import { paceMinPerKm, speedKmh, formatPace, formatDuration, shortDate } from '../../../shared/metrics.js';
import { useStore } from '../store.jsx';
import { PageHeader, Card, Empty } from '../components/ui.jsx';
import WorkoutForm from '../components/WorkoutForm.jsx';

export default function Tracker() {
  const { workouts } = useStore();
  return (
    <>
      <PageHeader title="Running Tracker" description="Record a session. Pace and speed are worked out as you type." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="New session"><WorkoutForm /></Card>
        <Card title="Latest sessions">
          {!workouts.length && <Empty title="Nothing logged yet">Your saved runs appear here.</Empty>}
          <ul className="divide-y divide-line">
            {workouts.slice(0, 6).map((w) => (
              <li key={w.id} className="py-3 text-sm">
                <p className="font-semibold">{shortDate(w.date)}, {w.type}</p>
                <p className="text-muted">{w.distanceKm} km in {formatDuration(w.durationSec)}</p>
                <p className="text-muted">{formatPace(paceMinPerKm(w.distanceKm, w.durationSec))} /km, {speedKmh(w.distanceKm, w.durationSec).toFixed(1)} km/h, {w.calories} kcal</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
