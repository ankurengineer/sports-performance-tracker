
import { addDays, weekStart, estimateCalories } from '../../shared/metrics.js';
import { insertWorkout } from './repository.js';
import { transaction } from './db.js';

function random(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

export function sampleWorkouts(today, weightKg = 68) {
  const rnd = random(4211);
  const weeks = 34;

  const plan = [
    { day: 1, type: 'Easy Run', km: 5, pace: 372, effort: 3 },
    { day: 2, type: 'Interval', km: 6, pace: 338, effort: 8 },
    { day: 3, type: 'Tempo Run', km: 7, pace: 342, effort: 7 },
    { day: 5, type: 'Easy Run', km: 5, pace: 370, effort: 3 },
    { day: 6, type: 'Long Run', km: 11, pace: 385, effort: 5 },
  ];

  const out = [];

  for (let i = 0; i < weeks; i++) {
    const start = addDays(weekStart(today), -7 * (weeks - 1 - i));
    const progress = i / (weeks - 1);
    const recovery = i % 4 === 3 ? 0.82 : 1;

    for (const s of plan) {
      const date = addDays(start, s.day);
      const skip = rnd() < 0.1;

      if (date > today || skip) continue;

      let km = s.km * (0.85 + 0.35 * progress) * recovery * (0.94 + rnd() * 0.12);
      let pace = s.pace * (1 - 0.085 * progress) * (0.975 + rnd() * 0.05);
      let type = s.type;

      if (s.day === 6 && i % 6 === 5) {
        km = [5.0, 10.02, 5.01, 10.0, 15.03][Math.floor(i / 6) % 5];
        pace = (km > 12 ? 335 : km > 7 ? 320 : 305) * (1 - 0.085 * progress);
        type = 'Tempo Run';
      }

      if (s.day === 2 && i % 5 === 4) {
        type = 'Sprint';
        km = 2 + rnd();
        pace = 265 * (1 - 0.06 * progress);
      }

      km = Math.round(km * 100) / 100;

      out.push({
        date,
        type,
        distanceKm: km,
        durationSec: Math.round(km * pace),
        calories: estimateCalories(km, weightKg),
        caloriesEstimated: true,
        effort: s.effort,
        notes: '',
      });
    }
  }

  return out;
}

export async function loadSampleData(db, userId, today, weightKg) {
  return transaction(db, async (client) => {
    await client.query(
      'DELETE FROM workouts WHERE user_id = $1 AND is_sample = TRUE',
      [userId]
    );

    const rows = sampleWorkouts(today, weightKg);

    for (const w of rows) {
      await insertWorkout(client, userId, w, true);
    }

    for (const [kind, target] of [
      ['weekly_distance', 35],
      ['monthly_workouts', 18],
      ['race_5', 1410],
      ['race_10', 2940],
      ['race_15', 4500],
    ]) {
      await client.query(
        `INSERT INTO goals (user_id, kind, target)
         VALUES ($1,$2,$3)
         ON CONFLICT (user_id, kind) DO NOTHING`,
        [userId, kind, target]
      );
    }

    return rows.length;
  });
}
