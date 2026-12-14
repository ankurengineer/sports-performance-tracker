
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import {
  hashPassword,
  verifyPassword,
  startSession,
  endSession,
  rateLimit,
  requireAuth,
} from '../auth.js';
import { HttpError, validateCredentials } from '../validation.js';
import { getProfile, clientToday, syncNotifications } from '../repository.js';
import { loadSampleData } from '../sampleData.js';

export const DEMO_EMAIL = 'demo@example.com';

export default function authRoutes(db, { demoEnabled }) {
  const router = Router();
  const limiter = rateLimit({ max: 30 });

  const findByEmail = async (email) => {
    const result = await db.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );
    return result.rows[0];
  };

  const createUser = async (email, hash, name) => {
    const result = await db.query(
      'INSERT INTO users (email, password_hash, name) VALUES ($1,$2,$3) RETURNING id',
      [email, hash, name]
    );
    return result.rows[0].id;
  };

  router.post('/register', limiter, async (req, res) => {
    const { email, password } = validateCredentials(req.body);
    const name = String(req.body.name ?? '').trim().slice(0, 80);

    if (!name) {
      throw new HttpError(400, 'Name is required.', {
        name: 'Name is required.',
      });
    }

    const hash = await hashPassword(password);

    if (await findByEmail(email)) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    let id;

    try {
      id = await createUser(email, hash, name);
    } catch (err) {
      if (err.code === '23505') {
        throw new HttpError(409, 'An account with this email already exists.');
      }
      throw err;
    }

    if (req.body.sampleData) {
      await loadSampleData(db, id, clientToday(req), 70);
      await syncNotifications(db, id, clientToday(req));
    }

    await startSession(db, res, id);
    res.status(201).json(await getProfile(db, id));
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password } = validateCredentials(req.body);
    const user = await findByEmail(email);

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw new HttpError(401, 'Email or password is incorrect.');
    }

    await startSession(db, res, user.id);
    res.json(await getProfile(db, user.id));
  });

  router.post('/demo', limiter, async (req, res) => {
    if (!demoEnabled) {
      throw new HttpError(403, 'The demo account is turned off.');
    }

    let user = await findByEmail(DEMO_EMAIL);

    if (!user) {
      const hash = await hashPassword(randomBytes(24).toString('hex'));

      try {
        const id = await createUser(DEMO_EMAIL, hash, 'Alex Rivera');
        user = await findByEmail(DEMO_EMAIL);

        await db.query(
          `UPDATE users SET age=21, experience='Intermediate',
           weight_kg=68,
           fitness_goals='Break 23:30 for 5K before the inter-college meet.',
           days_per_week=4
           WHERE id=$1`,
          [id]
        );

        await loadSampleData(db, id, clientToday(req), 68);
        await syncNotifications(db, id, clientToday(req));
      } catch (err) {
        if (err.code !== '23505') throw err;
        user = await findByEmail(DEMO_EMAIL);
      }
    }

    await startSession(db, res, user.id);
    res.json(await getProfile(db, user.id));
  });

  router.post('/logout', async (req, res) => {
    await endSession(db, req, res);
    res.status(204).end();
  });

  router.get('/me', requireAuth(db), async (req, res) => {
    res.json(await getProfile(db, req.userId));
  });

  router.put('/password', requireAuth(db), limiter, async (req, res) => {
    const result = await db.query(
      'SELECT * FROM users WHERE id = $1',
      [req.userId]
    );
    const user = result.rows[0];

    if (user.email === DEMO_EMAIL) {
      throw new HttpError(403, 'The demo account password cannot be changed.');
    }

    const { password } = validateCredentials({
      email: user.email,
      password: req.body.newPassword,
    });

    if (!(await verifyPassword(String(req.body.currentPassword ?? ''), user.password_hash))) {
      throw new HttpError(400, 'Current password is incorrect.');
    }

    await db.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [await hashPassword(password), req.userId]
    );

    await db.query(
      'DELETE FROM sessions WHERE user_id = $1',
      [req.userId]
    );

    await startSession(db, res, req.userId);
    res.status(204).end();
  });

  router.delete('/account', requireAuth(db), async (req, res) => {
    await db.query('DELETE FROM users WHERE id = $1', [req.userId]);
    await endSession(db, req, res);
    res.status(204).end();
  });

  return router;
}
