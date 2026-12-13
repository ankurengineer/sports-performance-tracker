import { Router } from 'express';
import { HttpError, validateWorkout, validateGoal, validateProfile } from '../validation.js';
import * as repo from '../repository.js';
import { loadSampleData } from '../sampleData.js';
import { newRecords, buildInsights, predictRaces, consistencyScore, loadAnalysis, paceByType } from '../../../shared/analytics.js';
import { paceMinPerKm, speedKmh, formatPace, formatDuration } from '../../../shared/metrics.js';

const csvCell = (value) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheets running formulas
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export default function apiRoutes(db) {
  const router = Router();
  const sync = (req) => repo.syncNotifications(db, req.userId, repo.clientToday(req));
  const weight = (req) => repo.getProfile(db, req.userId).weightKg;

  router.get('/workouts', (req, res) => res.json(repo.listWorkouts(db, req.userId)));

  router.post('/workouts', (req, res) => {
    const data = validateWorkout(req.body, weight(req));
    const before = repo.listWorkouts(db, req.userId);
    const id = repo.insertWorkout(db, req.userId, data);
    const after = repo.listWorkouts(db, req.userId);
    res.status(201).json({
      workout: after.find((w) => w.id === id),
      records: newRecords(before, after, id).map((r) => `${r.label}: ${r.value}`),
      goalsReached: sync(req),
    });
  });

  router.put('/workouts/:id', (req, res) => {
    const id = Number(req.params.id);
    const data = validateWorkout(req.body, weight(req));
    const before = repo.listWorkouts(db, req.userId);
    if (!repo.updateWorkout(db, req.userId, id, data)) throw new HttpError(404, 'Workout not found.');
    const after = repo.listWorkouts(db, req.userId);
    res.json({
      workout: after.find((w) => w.id === id),
      records: newRecords(before, after, id).map((r) => `${r.label}: ${r.value}`),
      goalsReached: sync(req),
    });
  });

  router.delete('/workouts/:id', (req, res) => {
    const r = db.prepare('DELETE FROM workouts WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.userId);
    if (!r.changes) throw new HttpError(404, 'Workout not found.');
    sync(req);
    res.status(204).end();
  });

  router.get('/export.csv', (req, res) => {
    const head = ['Date', 'Type', 'Distance (km)', 'Time', 'Pace (min/km)', 'Speed (km/h)', 'Calories', 'Calories estimated', 'Effort', 'Notes'];
    const rows = repo.listWorkouts(db, req.userId).map((w) => [
      w.date, w.type, w.distanceKm, formatDuration(w.durationSec), formatPace(paceMinPerKm(w.distanceKm, w.durationSec)),
      speedKmh(w.distanceKm, w.durationSec).toFixed(2), w.calories, w.caloriesEstimated ? 'yes' : 'no', w.effort ?? '', w.notes,
    ]);
    res.type('text/csv; charset=utf-8').attachment('workout-history.csv');
    res.send([head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n'));
  });

  router.post('/sample-data', (req, res) => {
    const count = loadSampleData(db, req.userId, repo.clientToday(req), weight(req));
    sync(req);
    res.status(201).json({ count });
  });

  router.delete('/sample-data', (req, res) => {
    const r = db.prepare('DELETE FROM workouts WHERE user_id = ? AND is_sample = 1').run(req.userId);
    sync(req);
    res.json({ count: Number(r.changes) });
  });

  router.delete('/all-workouts', (req, res) => {
    const r = db.prepare('DELETE FROM workouts WHERE user_id = ?').run(req.userId);
    sync(req);
    res.json({ count: Number(r.changes) });
  });

  router.get('/goals', (req, res) => res.json(repo.listGoals(db, req.userId)));

  router.put('/goals', (req, res) => {
    const { kind, target } = validateGoal(req.body);
    db.prepare(`INSERT INTO goals (user_id, kind, target) VALUES (?,?,?)
      ON CONFLICT (user_id, kind) DO UPDATE SET target = excluded.target`).run(req.userId, kind, target);
    // A changed target is a new challenge: forget old notifications for it.
    db.prepare('DELETE FROM notifications WHERE goal_id = (SELECT id FROM goals WHERE user_id = ? AND kind = ?)').run(req.userId, kind);
    res.json({ goalsReached: sync(req) });
  });

  router.delete('/goals/:id', (req, res) => {
    const r = db.prepare('DELETE FROM goals WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.userId);
    if (!r.changes) throw new HttpError(404, 'Goal not found.');
    res.status(204).end();
  });

  router.get('/notifications', (req, res) => {
    sync(req);
    res.json(db.prepare('SELECT id, message, is_read AS isRead, created_at AS createdAt FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30').all(req.userId));
  });

  router.post('/notifications/read', (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.userId);
    res.status(204).end();
  });

  router.put('/profile', (req, res) => {
    repo.saveProfile(db, req.userId, validateProfile(req.body));
    res.json(repo.getProfile(db, req.userId));
  });

  router.get('/insights', (req, res) => {
    const today = repo.clientToday(req);
    const workouts = repo.listWorkouts(db, req.userId);
    const profile = repo.getProfile(db, req.userId);
    res.json({
      method: 'rule-based statistics (no AI model or external API)',
      insights: workouts.length ? buildInsights(workouts, today, profile) : [],
      predictions: predictRaces(workouts, today),
      consistency: consistencyScore(workouts, today, profile.daysPerWeek),
      load: loadAnalysis(workouts, today),
      paceByType: paceByType(workouts, today),
    });
  });

  return router;
}
