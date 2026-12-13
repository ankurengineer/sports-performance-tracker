// Rule-based statistics over the athlete's real workouts. No AI model is used.
import {
  RUN_TYPES, RACE_DISTANCES, addDays, addMonths, diffDays, weekStart, monthKey, monthLabel,
  shortDate, paceMinPerKm, sessionLoad, formatPace, formatDuration,
} from './metrics.js';

const sum = (list, fn) => list.reduce((acc, x) => acc + fn(x), 0);
const round = (n, d = 2) => Number(n.toFixed(d));
const between = (ws, from, to) => ws.filter((w) => w.date >= from && w.date <= to);

/** Totals. Average pace is total time / total distance (distance weighted). */
export function summarize(ws) {
  const distanceKm = sum(ws, (w) => w.distanceKm);
  const durationSec = sum(ws, (w) => w.durationSec);
  return {
    count: ws.length,
    distanceKm: round(distanceKm),
    durationSec,
    calories: sum(ws, (w) => w.calories),
    pace: paceMinPerKm(distanceKm, durationSec),
    load: Math.round(sum(ws, sessionLoad)),
  };
}

/** Continuous series of week/month/year buckets, including empty ones. */
export function bucketSeries(ws, granularity, today) {
  const keyOf = { week: weekStart, month: monthKey, year: (d) => d.slice(0, 4) }[granularity];
  let keys;
  if (granularity === 'week') {
    keys = Array.from({ length: 12 }, (_, i) => addDays(weekStart(today), (i - 11) * 7));
  } else if (granularity === 'month') {
    keys = Array.from({ length: 12 }, (_, i) => addMonths(monthKey(today), i - 11));
  } else {
    const last = Number(today.slice(0, 4));
    const first = Math.min(last - 2, ...ws.map((w) => Number(w.date.slice(0, 4))));
    keys = Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
  }
  const groups = new Map(keys.map((k) => [k, []]));
  for (const w of ws) groups.get(keyOf(w.date))?.push(w);
  return keys.map((key) => ({
    key,
    label: granularity === 'week' ? shortDate(key) : granularity === 'month' ? monthLabel(key) : key,
    ...summarize(groups.get(key)),
  }));
}

/** A run counts for a race distance if it is within -0.5% / +3% of it (GPS drift). */
export const matchesDistance = (w, d) => w.distanceKm >= d * 0.995 && w.distanceKm <= d * 1.03;
const best = (list, better) => list.reduce((b, w) => (!b || better(w, b) ? w : b), null);
const oldestFirst = (ws) => [...ws].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

export function personalRecords(workouts) {
  const ws = oldestFirst(workouts); // ties keep the earliest achievement
  const faster = (a, b) => a.durationSec / a.distanceKm < b.durationSec / b.distanceKm;
  const records = RACE_DISTANCES.map((d) => {
    const w = best(ws.filter((x) => matchesDistance(x, d)), (a, b) => a.durationSec < b.durationSec);
    return { key: `${d}k`, label: `Fastest ${d}K`, workout: w, value: w && formatDuration(w.durationSec) };
  });
  const longest = best(ws, (a, b) => a.distanceKm > b.distanceKm);
  const pace = best(ws.filter((w) => w.distanceKm >= 1), faster);
  const time = best(ws, (a, b) => a.durationSec > b.durationSec);
  records.push(
    { key: 'longest', label: 'Longest run', workout: longest, value: longest && `${longest.distanceKm} km` },
    { key: 'pace', label: 'Best average pace', workout: pace, value: pace && `${formatPace(paceMinPerKm(pace.distanceKm, pace.durationSec))} /km` },
    { key: 'duration', label: 'Longest time on feet', workout: time, value: time && formatDuration(time.durationSec) },
  );
  return records;
}

/** Records that the given workout now holds and did not hold before. */
export function newRecords(before, after, workoutId) {
  const old = new Map(personalRecords(before).map((r) => [r.key, r]));
  const metric = {
    longest: (w) => w.distanceKm,
    pace: (w) => -w.durationSec / w.distanceKm,
    duration: (w) => w.durationSec,
  };
  return personalRecords(after).filter((r) => {
    if (r.workout?.id !== workoutId) return false;
    const prev = old.get(r.key).workout;
    if (!prev) return before.length > 0; // the very first run is not announced
    const score = metric[r.key] || ((w) => -w.durationSec);
    return score(r.workout) > score(prev);
  });
}

export const RIEGEL_EXPONENT = 1.06;
/**
 * Riegel formula T2 = T1 * (D2/D1)^1.06, applied to steady runs of 3 km or more
 * from the last 90 days. The run giving the fastest projection is used.
 */
export function predictRaces(ws, today, distances = RACE_DISTANCES) {
  const pool = between(ws, addDays(today, -89), today).filter(
    (w) => w.distanceKm >= 3 && w.type !== 'Interval' && w.type !== 'Sprint',
  );
  return distances.map((distance) => {
    const options = pool.map((w) => ({ sec: w.durationSec * (distance / w.distanceKm) ** RIEGEL_EXPONENT, source: w }));
    const pick = best(options, (a, b) => a.sec < b.sec);
    return pick
      ? { distance, seconds: Math.round(pick.sec), source: pick.source, lowConfidence: distance / pick.source.distanceKm > 2 }
      : { distance, seconds: null };
  });
}

/** 0-100 over the last 8 complete weeks: active weeks 50, frequency 30, evenness 20. */
export function consistencyScore(ws, today, targetPerWeek = 4) {
  const thisWeek = weekStart(today);
  const first = ws.reduce((m, w) => (w.date < m ? w.date : m), thisWeek);
  const n = Math.min(8, Math.floor(diffDays(thisWeek, weekStart(first)) / 7));
  if (n < 2) return null;
  const weeks = Array.from({ length: n }, (_, i) => {
    const start = addDays(thisWeek, -7 * (n - i));
    return summarize(between(ws, start, addDays(start, 6)));
  });
  const active = weeks.filter((w) => w.count > 0).length / n;
  const frequency = sum(weeks, (w) => Math.min(w.count / targetPerWeek, 1)) / n;
  const mean = sum(weeks, (w) => w.distanceKm) / n;
  const sd = Math.sqrt(sum(weeks, (w) => (w.distanceKm - mean) ** 2) / n);
  const evenness = mean > 0 ? Math.max(0, 1 - sd / mean) : 0;
  const parts = [
    { label: 'Weeks with a run', points: Math.round(active * 50), max: 50 },
    { label: `Sessions vs ${targetPerWeek} per week`, points: Math.round(frequency * 30), max: 30 },
    { label: 'Even weekly distance', points: Math.round(evenness * 20), max: 20 },
  ];
  return { score: sum(parts, (p) => p.points), weeks: n, parts };
}

/** Last 7 days against the weekly average of the 28 days before them. */
export function loadAnalysis(ws, today) {
  const acute = summarize(between(ws, addDays(today, -6), today));
  const prior = between(ws, addDays(today, -34), addDays(today, -7));
  const chronic = summarize(prior);
  const weeksWithData = new Set(prior.map((w) => Math.floor(diffDays(today, w.date) / 7))).size;
  const chronicKm = chronic.distanceKm / 4;
  const enough = weeksWithData >= 3 && chronicKm > 0;
  return {
    acuteKm: acute.distanceKm,
    chronicKm: round(chronicKm),
    acuteLoad: acute.load,
    chronicLoad: Math.round(chronic.load / 4),
    distanceRatio: enough ? round(acute.distanceKm / chronicKm) : null,
    loadRatio: enough && chronic.load ? round(acute.load / (chronic.load / 4)) : null,
  };
}

/**
 * Pace change per training type: last 42 days vs the 42 days before. Comparing
 * like with like stops a change in training mix looking like a change in fitness.
 * Negative percent = faster.
 */
export function paceByType(ws, today) {
  return RUN_TYPES.map((type) => {
    const mine = ws.filter((w) => w.type === type);
    const recent = between(mine, addDays(today, -41), today);
    const previous = between(mine, addDays(today, -83), addDays(today, -42));
    const a = summarize(recent).pace;
    const b = summarize(previous).pace;
    const comparable = recent.length >= 3 && previous.length >= 3;
    return {
      type, count: mine.length, pace: summarize(mine).pace,
      recentPace: a, previousPace: b, recentCount: recent.length, previousCount: previous.length,
      changePct: comparable ? round(((a - b) / b) * 100, 1) : null,
    };
  });
}

export function buildInsights(ws, today, profile = {}) {
  const insights = [];
  const add = (id, category, tone, title, detail) => insights.push({ id, category, tone, title, detail });
  const types = paceByType(ws, today);
  const comparable = types.filter((t) => t.changePct !== null);

  // 1. Pace
  if (!comparable.length) {
    add('pace', 'Pace', 'neutral', 'Not enough data to judge your pace trend yet',
      'At least 3 runs of one type in each of the last two 6-week periods are needed.');
  } else {
    const n = sum(comparable, (t) => t.recentCount);
    const change = sum(comparable, (t) => t.changePct * t.recentCount) / n;
    const basis = `Weighted change across ${comparable.map((t) => t.type).join(', ')}, last 6 weeks against the 6 before.`;
    if (change <= -1) add('pace', 'Pace', 'good', `Your pace is improving: ${Math.abs(change).toFixed(1)}% faster`, basis);
    else if (change >= 1) add('pace', 'Pace', 'warn', `Your pace has slowed by ${change.toFixed(1)}%`, `${basis} Heat, hills and fatigue can all cause this.`);
    else add('pace', 'Pace', 'neutral', 'Your pace is holding steady', basis);
  }

  // 2. Volume trend over complete weeks only
  const end = addDays(weekStart(today), -1);
  const recent = summarize(between(ws, addDays(end, -27), end)).distanceKm / 4;
  const before = summarize(between(ws, addDays(end, -55), addDays(end, -28))).distanceKm / 4;
  if (!recent || !before) {
    add('volume', 'Volume', 'neutral', 'Not enough history for a volume trend', 'Log runs across 8 complete weeks to compare two 4-week blocks.');
  } else {
    const pct = ((recent - before) / before) * 100;
    const detail = `${recent.toFixed(1)} km per week over the last 4 complete weeks, against ${before.toFixed(1)} km in the 4 before.`;
    if (pct > 5) add('volume', 'Volume', 'good', `Weekly distance is up ${pct.toFixed(0)}%`, detail);
    else if (pct < -5) add('volume', 'Volume', 'neutral', `Weekly distance is down ${Math.abs(pct).toFixed(0)}%`, detail);
    else add('volume', 'Volume', 'neutral', 'Weekly distance is stable', detail);
  }

  // 3. Which session types are progressing
  const gains = comparable.filter((t) => t.changePct < 0).sort((a, b) => a.changePct - b.changePct);
  if (gains.length) {
    const t = gains[0];
    add('sessions', 'Sessions', 'good', `${t.type} is your fastest-improving session`,
      `Average pace moved from ${formatPace(t.previousPace)} to ${formatPace(t.recentPace)} /km (${t.recentCount} recent runs).`);
  } else if (comparable.length) {
    add('sessions', 'Sessions', 'neutral', 'No session type is getting faster right now', 'A lighter week or two can help if you have been training hard.');
  }

  // 4. Consistency
  const c = consistencyScore(ws, today, profile.daysPerWeek || 4);
  if (c) {
    const weakest = [...c.parts].sort((a, b) => a.points / a.max - b.points / b.max)[0];
    const tips = [
      'Aim for at least one run every week, even a short one.',
      `Fix ${profile.daysPerWeek || 4} run days in your calendar and keep the extra ones easy.`,
      'Keep weekly distance closer together instead of alternating big and small weeks.',
    ];
    add('consistency', 'Consistency', c.score >= 75 ? 'good' : 'neutral', `Consistency score: ${c.score} out of 100`,
      c.score >= 90 ? 'Your routine is very regular. Keep it up.' : tips[c.parts.indexOf(c.parts.find((p) => p.label === weakest.label))]);
  }
  const last = oldestFirst(ws).at(-1);
  if (last && diffDays(today, last.date) >= 10) {
    add('gap', 'Consistency', 'warn', `No run logged for ${diffDays(today, last.date)} days`, 'Restart with a short easy run rather than picking up where you left off.');
  }

  // 5. Sudden increases
  const load = loadAnalysis(ws, today);
  const ratio = Math.max(load.distanceRatio ?? 0, load.loadRatio ?? 0);
  if (load.distanceRatio === null) {
    add('spike', 'Training load', 'neutral', 'Load check needs more history', 'It compares your last 7 days with the 4 weeks before them.');
  } else if (ratio > 1.3) {
    add('spike', 'Training load', ratio > 1.5 ? 'alert' : 'warn', 'Sudden increase in training',
      `Last 7 days: ${load.acuteKm} km (usual ${load.chronicKm} km), load ${load.acuteLoad} (usual ${load.chronicLoad}). Consider an easier few days.`);
  } else {
    add('spike', 'Training load', 'good', 'No sudden jump in training',
      `Last 7 days: ${load.acuteKm} km against a usual ${load.chronicKm} km per week.`);
  }
  return insights;
}

/** Progress of one goal as of `today`. */
export function goalProgress(goal, ws, today) {
  if (goal.kind === 'weekly_distance' || goal.kind === 'monthly_workouts') {
    const weekly = goal.kind === 'weekly_distance';
    const period = weekly ? weekStart(today) : monthKey(today);
    const inPeriod = ws.filter((w) => w.date <= today && (weekly ? weekStart(w.date) : monthKey(w.date)) === period);
    const current = weekly ? summarize(inPeriod).distanceKm : inPeriod.length;
    return { current, target: goal.target, period, pct: Math.min(100, (current / goal.target) * 100), achieved: current >= goal.target - 1e-9 };
  }
  const distance = Number(goal.kind.split('_')[1]);
  const runs = ws.filter((w) => matchesDistance(w, distance));
  const pb = best(runs, (a, b) => a.durationSec < b.durationSec);
  const current = pb?.durationSec ?? null;
  return {
    distance, current, target: goal.target, period: 'all',
    pct: current ? Math.min(100, (goal.target / current) * 100) : 0,
    achieved: current !== null && current <= goal.target,
    predicted: predictRaces(ws, today, [distance])[0].seconds,
  };
}

export function goalTitle(goal) {
  if (goal.kind === 'weekly_distance') return `Run ${goal.target} km every week`;
  if (goal.kind === 'monthly_workouts') return `Complete ${goal.target} workouts every month`;
  return `${goal.kind.split('_')[1]}K in ${formatDuration(goal.target)} or faster`;
}
