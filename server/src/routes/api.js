
import { Router } from 'express';
import { HttpError, validateWorkout, validateGoal, validateProfile } from '../validation.js';
import * as repo from '../repository.js';
import { loadSampleData } from '../sampleData.js';
import {
  newRecords,
  buildInsights,
  predictRaces,
  consistencyScore,
  loadAnalysis,
  paceByType,
} from '../../../shared/analytics.js';
import {
  paceMinPerKm,
  speedKmh,
  formatPace,
  formatDuration,
} from '../../../shared/metrics.js';

const csvCell = (value) => {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export default function apiRoutes(db) {
  const router = Router();

  const sync = (req) =>
    repo.syncNotifications(db, req.userId, repo.clientToday(req));

  const weight = async (req) =>
    (await repo.getProfile(db, req.userId)).weightKg;

  router.get('/workouts', async (req, res) => {
    res.json(await repo.listWorkouts(db, req.userId));
  });

  router.post('/workouts', async (req, res) => {
    const data = validateWorkout(req.body, await weight(req));
    const before = await repo.listWorkouts(db, req.userId);

    const id = await repo.insertWorkout(db, req.userId, data);
    const after = await repo.listWorkouts(db, req.userId);

    res.status(201).json({
      workout: after.find((w) => w.id === id),
      records: newRecords(before, after, id).map((r) => `${r.label}: ${r.value}`),
      goalsReached: await sync(req),
    });
  });

  router.put('/workouts/:id', async (req, res) => {
    const id = Number(req.params.id);
    const data = validateWorkout(req.body, await weight(req));
    const before = await repo.listWorkouts(db, req.userId);

    if (!await repo.updateWorkout(db, req.userId, id, data)) {
      throw new HttpError(404, 'Workout not found.');
    }

    const after = await repo.listWorkouts(db, req.userId);

    res.json({
      workout: after.find((w) => w.id === id),
      records: newRecords(before, after, id).map((r) => `${r.label}: ${r.value}`),
      goalsReached: await sync(req),
    });
  });

  router.delete('/workouts/:id', async (req, res) => {
    const result = await db.query(
      'DELETE FROM workouts WHERE id = $1 AND user_id = $2',
      [Number(req.params.id), req.userId]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Workout not found.');
    }

    await sync(req);
    res.status(204).end();
  });

  router.get('/export.csv', async (req, res) => {
    const head = [
      'Date',
      'Type',
      'Distance (km)',
      'Time',
      'Pace (min/km)',
      'Speed (km/h)',
      'Calories',
      'Calories estimated',
      'Effort',
      'Notes',
    ];

    const rows = (await repo.listWorkouts(db, req.userId)).map((w) => [
      w.date,
      w.type,
      w.distanceKm,
      formatDuration(w.durationSec),
      formatPace(paceMinPerKm(w.distanceKm, w.durationSec)),
      speedKmh(w.distanceKm, w.durationSec).toFixed(2),
      w.calories,
      w.caloriesEstimated ? 'yes' : 'no',
      w.effort ?? '',
      w.notes,
    ]);

    res.type('text/csv; charset=utf-8').attachment('workout-history.csv');
    res.send([head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n'));
  });

  router.post('/sample-data', async (req, res) => {
    const count = await loadSampleData(
      db,
      req.userId,
      repo.clientToday(req),
      await weight(req)
    );

    await sync(req);
    res.status(201).json({ count });
  });

  router.delete('/sample-data', async (req, res) => {
    const result = await db.query(
      'DELETE FROM workouts WHERE user_id = $1 AND is_sample = TRUE',
      [req.userId]
    );

    await sync(req);
    res.json({ count: result.rowCount });
  });

  router.delete('/all-workouts', async (req, res) => {
    const result = await db.query(
      'DELETE FROM workouts WHERE user_id = $1',
      [req.userId]
    );

    await sync(req);
    res.json({ count: result.rowCount });
  });

  router.get('/goals', async (req, res) => {
    res.json(await repo.listGoals(db, req.userId));
  });

  router.put('/goals', async (req, res) => {
    const { kind, target } = validateGoal(req.body);

    await db.query(
      `INSERT INTO goals (user_id, kind, target)
       VALUES ($1,$2,$3)
       ON CONFLICT (user_id, kind)
       DO UPDATE SET target = EXCLUDED.target`,
      [req.userId, kind, target]
    );

    await db.query(
      `DELETE FROM notifications
       WHERE goal_id = (
         SELECT id FROM goals WHERE user_id = $1 AND kind = $2
       )`,
      [req.userId, kind]
    );

    res.json({ goalsReached: await sync(req) });
  });

  router.delete('/goals/:id', async (req, res) => {
    const result = await db.query(
      'DELETE FROM goals WHERE id = $1 AND user_id = $2',
      [Number(req.params.id), req.userId]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Goal not found.');
    }

    res.status(204).end();
  });

  router.get('/notifications', async (req, res) => {
    await sync(req);

    const result = await db.query(
      `SELECT id, message, is_read AS "isRead",
       created_at AS "createdAt"
       FROM notifications
       WHERE user_id = $1
       ORDER BY id DESC LIMIT 30`,
      [req.userId]
    );

    res.json(result.rows);
  });

  router.post('/notifications/read', async (req, res) => {
    await db.query(
      'UPDATE notifications SET is_read = TRUE WHERE user_id = $1',
      [req.userId]
    );

    res.status(204).end();
  });

  router.put('/profile', async (req, res) => {
    await repo.saveProfile(
      db,
      req.userId,
      validateProfile(req.body)
    );

    res.json(await repo.getProfile(db, req.userId));
  });

  router.get('/insights', async (req, res) => {
    const today = repo.clientToday(req);
    const workouts = await repo.listWorkouts(db, req.userId);
    const profile = await repo.getProfile(db, req.userId);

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
