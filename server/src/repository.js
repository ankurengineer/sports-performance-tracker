// All SQL for domain data. Every query is parameterised and scoped by user_id.
import { goalProgress, goalTitle } from '../../shared/analytics.js';
import { isValidDate, localToday } from '../../shared/metrics.js';

const toWorkout = (r) => ({
  id: r.id, date: r.date, type: r.type, distanceKm: r.distance_km, durationSec: r.duration_sec,
  calories: r.calories, caloriesEstimated: !!r.calories_estimated, effort: r.effort, notes: r.notes, isSample: !!r.is_sample,
});

export const listWorkouts = (db, userId) =>
  db.prepare('SELECT * FROM workouts WHERE user_id = ? ORDER BY date DESC, id DESC').all(userId).map(toWorkout);

export const insertWorkout = (db, userId, w, isSample = 0) =>
  Number(db.prepare(`INSERT INTO workouts (user_id,date,type,distance_km,duration_sec,calories,calories_estimated,effort,notes,is_sample)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(userId, w.date, w.type, w.distanceKm, w.durationSec, w.calories, w.caloriesEstimated, w.effort, w.notes, isSample).lastInsertRowid);

export const updateWorkout = (db, userId, id, w) =>
  db.prepare(`UPDATE workouts SET date=?,type=?,distance_km=?,duration_sec=?,calories=?,calories_estimated=?,effort=?,notes=?,is_sample=0
    WHERE id=? AND user_id=?`)
    .run(w.date, w.type, w.distanceKm, w.durationSec, w.calories, w.caloriesEstimated, w.effort, w.notes, id, userId).changes;

export const listGoals = (db, userId) => db.prepare('SELECT id, kind, target FROM goals WHERE user_id = ? ORDER BY id').all(userId);

export function getProfile(db, userId) {
  const r = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return {
    email: r.email, name: r.name, age: r.age, sport: r.sport, experience: r.experience, weightKg: r.weight_kg,
    fitnessGoals: r.fitness_goals, daysPerWeek: r.days_per_week, preferredTime: r.preferred_time,
    preferredTypes: JSON.parse(r.preferred_types),
  };
}

export function saveProfile(db, userId, p) {
  db.prepare(`UPDATE users SET name=?,age=?,sport=?,experience=?,weight_kg=?,fitness_goals=?,days_per_week=?,preferred_time=?,preferred_types=? WHERE id=?`)
    .run(p.name, p.age, p.sport, p.experience, p.weightKg, p.fitnessGoals, p.daysPerWeek, p.preferredTime, JSON.stringify(p.preferredTypes), userId);
}

/** The athlete's local calendar date, sent by the browser. */
export const clientToday = (req) => (isValidDate(req.get('x-local-date')) ? req.get('x-local-date') : localToday());

/**
 * Keep notifications in step with the data: create one the first time a goal is
 * met in a period, remove it if edits or deletions mean it is no longer met.
 * Returns the newly created messages.
 */
export function syncNotifications(db, userId, today) {
  const workouts = listWorkouts(db, userId);
  const fresh = [];
  for (const goal of listGoals(db, userId)) {
    const p = goalProgress(goal, workouts, today);
    if (p.achieved) {
      const message = `Goal reached: ${goalTitle(goal)}`;
      const r = db.prepare('INSERT OR IGNORE INTO notifications (user_id, goal_id, period, message) VALUES (?,?,?,?)')
        .run(userId, goal.id, p.period, message);
      if (r.changes) fresh.push(message);
    } else {
      db.prepare('DELETE FROM notifications WHERE goal_id = ? AND period = ?').run(goal.id, p.period);
    }
  }
  return fresh;
}
