import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { formatDuration, formatPace, longDate } from '../../../shared/metrics.js';
import { PageHeader, Card, Bar, Empty } from '../components/ui.jsx';

const TONE = {
  good: ['border-good', 'text-good', '✓ On track'],
  neutral: ['border-line', 'text-muted', 'For information'],
  warn: ['border-warn', 'text-warn', '! Watch this'],
  alert: ['border-bad', 'text-bad', '!! Warning'],
};

export default function Insights() {
  const { workouts } = useStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // Recalculate whenever the workout list changes.
  useEffect(() => {
    let live = true;
    api('/insights').then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [workouts]);

  return (
    <>
      <PageHeader title="AI Insights" description="Calculated from your logged runs with fixed statistical rules. No AI model or external service is connected." />
      {error && <p role="alert" className="text-bad">{error}</p>}
      {!data && !error && <p className="text-muted">Analysing your runs…</p>}
      {data && !data.insights.length && <Empty title="No runs to analyse">Log a few weeks of training to see insights.</Empty>}
      {data?.insights.length > 0 && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {data.insights.map((i) => {
              const [border, color, label] = TONE[i.tone];
              return (
                <section key={i.id} className={`card border-l-4 ${border}`}>
                  <p className={`text-sm font-semibold ${color}`}>{label}</p>
                  <h2 className="mt-1 text-xl">{i.title}</h2>
                  <p className="mt-2 text-sm text-muted">{i.detail}</p>
                </section>
              );
            })}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card title="Race time predictions" aside="Estimates, not guarantees">
              <ul className="divide-y divide-line">
                {data.predictions.map((p) => (
                  <li key={p.distance} className="flex items-center justify-between gap-3 py-3">
                    <span>{p.distance}K
                      <span className="block text-xs text-muted">
                        {p.seconds ? `From ${p.source.distanceKm} km on ${longDate(p.source.date)}${p.lowConfidence ? '. Low confidence: far beyond that run' : ''}` : 'Needs a steady run of 3 km or more in the last 90 days'}
                      </span>
                    </span>
                    <span className="font-display text-2xl font-bold">{formatDuration(p.seconds)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">Riegel formula applied to your best recent run. Weather, terrain, pacing and fitness on the day will change the result.</p>
            </Card>

            <Card title="Consistency score" aside={data.consistency && `Last ${data.consistency.weeks} complete weeks`}>
              {!data.consistency ? <p className="text-sm text-muted">Needs at least 2 complete weeks of history.</p> : (
                <>
                  <p className="font-display text-5xl font-bold">{data.consistency.score}<span className="text-xl text-muted"> / 100</span></p>
                  {data.consistency.parts.map((p) => (
                    <div key={p.label} className="mt-3 text-sm">
                      <div className="mb-1 flex justify-between"><span>{p.label}</span><span className="text-muted">{p.points} / {p.max}</span></div>
                      <Bar pct={(p.points / p.max) * 100} done={p.points === p.max} label={p.label} />
                    </div>
                  ))}
                </>
              )}
            </Card>

            <Card title="Weekly training load">
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-muted">Last 7 days</dt><dd className="font-display text-2xl font-bold">{data.load.acuteKm} km</dd><dd>Load {data.load.acuteLoad}</dd></div>
                <div><dt className="text-muted">Usual week</dt><dd className="font-display text-2xl font-bold">{data.load.chronicKm} km</dd><dd>Load {data.load.chronicLoad}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-muted">Load is minutes multiplied by effort (1 to 10). A week more than 30% above the average of the 4 weeks before it is flagged. This is a rule of thumb and does not predict injury.</p>
            </Card>

            <Card title="Results by session type" aside="Last 6 weeks against the 6 before">
              <table className="w-full text-sm">
                <thead className="text-left text-muted"><tr><th className="py-2 font-medium">Type</th><th className="font-medium">Runs</th><th className="font-medium">Recent pace</th><th className="font-medium">Change</th></tr></thead>
                <tbody>
                  {data.paceByType.map((t) => (
                    <tr key={t.type} className="border-t border-line">
                      <td className="py-2">{t.type}</td><td>{t.count}</td><td>{formatPace(t.recentPace)}</td>
                      <td className={t.changePct < 0 ? 'text-good' : t.changePct > 0 ? 'text-warn' : 'text-muted'}>
                        {t.changePct === null ? 'Too few runs' : t.changePct === 0 ? 'No change' : `${Math.abs(t.changePct)}% ${t.changePct < 0 ? 'faster' : 'slower'}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </>
      )}
    </>
  );
}
