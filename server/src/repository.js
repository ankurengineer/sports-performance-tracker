
import { goalProgress, goalTitle } from '../../shared/analytics.js';
import { isValidDate, localToday } from '../../shared/metrics.js';

const toWorkout = (r) => ({
  id: r.id,
  date: typeof r.date === 'string' ? r.date.slice(0, 10) : r.date.toISOString().slice(0, 10),
  type: r.type,
  distanceKm: Number(r.distance_km),
  durationSec: r.duration_sec,
  calories: r.calories,
  caloriesEstimated: r.calories_estimated,
  effort: r.effort,
  notes: r.notes,
  isSample: r.is_sample,
});

export async function listWorkouts(db, userId) {
  const result = await db.query(
    `SELECT *, date::text AS date_text
     FROM workouts
     WHERE user_id = $1
     ORDER BY workouts.date DESC, workouts.id DESC`,
    [userId]
  );

  return result.rows.map((row) =>
    toWorkout({ ...row, date: row.date_text })
  );
}
export async function insertWorkout(db, userId, w, isSample = false) {
  const result = await db.query(
    `INSERT INTO workouts
    (user_id,date,type,distance_km,duration_sec,calories,calories_estimated,effort,notes,is_sample)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    RETURNING id`,
    [userId, w.date, w.type, w.distanceKm, w.durationSec, w.calories,
      Boolean(w.caloriesEstimated), w.effort, w.notes, Boolean(isSample)]
  );
  return result.rows[0].id;
}

export async function updateWorkout(db, userId, id, w) {
  const result = await db.query(
    `UPDATE workouts SET
    date=$1,type=$2,distance_km=$3,duration_sec=$4,calories=$5,
    calories_estimated=$6,effort=$7,notes=$8,is_sample=FALSE
    WHERE id=$9 AND user_id=$10`,
    [w.date, w.type, w.distanceKm, w.durationSec, w.calories,
      Boolean(w.caloriesEstimated), w.effort, w.notes, id, userId]
  );
  return result.rowCount;
}

export async function listGoals(db, userId) {
  const result = await db.query(
    'SELECT id, kind, target FROM goals WHERE user_id = $1 ORDER BY id',
    [userId]
  );
  return result.rows.map((r) => ({ ...r, target: Number(r.target) }));
}

export async function getProfile(db, userId) {
  const result = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
  const r = result.rows[0];
  if (!r) return null;

  return {
    email: r.email,
    name: r.name,
    age: r.age,
    sport: r.sport,
    experience: r.experience,
    weightKg: Number(r.weight_kg),
    fitnessGoals: r.fitness_goals,
    daysPerWeek: r.days_per_week,
    preferredTime: r.preferred_time,
    preferredTypes: JSON.parse(r.preferred_types),
  };
}

export async function saveProfile(db, userId, p) {
  await db.query(
    `UPDATE users SET
    name=$1,age=$2,sport=$3,experience=$4,weight_kg=$5,
    fitness_goals=$6,days_per_week=$7,preferred_time=$8,preferred_types=$9
    WHERE id=$10`,
    [p.name, p.age, p.sport, p.experience, p.weightKg,
      p.fitnessGoals, p.daysPerWeek, p.preferredTime,
      JSON.stringify(p.preferredTypes), userId]
  );
}

/** The athlete's local calendar date, sent by the browser. */
export const clientToday = (req) =>
  isValidDate(req.get('x-local-date')) ? req.get('x-local-date') : localToday();

/**
 * Keep notifications in step with the data.
 */
export async function syncNotifications(db, userId, today) {
  const workouts = await listWorkouts(db, userId);
  const goals = await listGoals(db, userId);
  const fresh = [];

  for (const goal of goals) {
    const p = goalProgress(goal, workouts, today);

    if (p.achieved) {
      const message = `Goal reached: ${goalTitle(goal)}`;
      const result = await db.query(
        `INSERT INTO notifications (user_id, goal_id, period, message)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (goal_id, period) DO NOTHING
         RETURNING id`,
        [userId, goal.id, p.period, message]
      );
      if (result.rowCount) fresh.push(message);
    } else {
      await db.query(
        'DELETE FROM notifications WHERE goal_id = $1 AND period = $2',
        [goal.id, p.period]
      );
    }
  }

  return fresh;
}
