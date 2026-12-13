import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword, startSession, endSession, rateLimit, requireAuth } from '../auth.js';
import { HttpError, validateCredentials } from '../validation.js';
import { getProfile, clientToday, syncNotifications } from '../repository.js';
import { loadSampleData } from '../sampleData.js';

export const DEMO_EMAIL = 'demo@example.com';

export default function authRoutes(db, { demoEnabled }) {
  const router = Router();
  const limiter = rateLimit({ max: 30 });
  const findByEmail = (email) => db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const createUser = (email, hash, name) =>
    Number(db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?,?,?)').run(email, hash, name).lastInsertRowid);

  router.post('/register', limiter, async (req, res) => {
    const { email, password } = validateCredentials(req.body);
    const name = String(req.body.name ?? '').trim().slice(0, 80);
    if (!name) throw new HttpError(400, 'Name is required.', { name: 'Name is required.' });
    const hash = await hashPassword(password);
    if (findByEmail(email)) throw new HttpError(409, 'An account with this email already exists.');
    const id = createUser(email, hash, name);
    if (req.body.sampleData) {
      loadSampleData(db, id, clientToday(req), 70);
      syncNotifications(db, id, clientToday(req));
    }
    startSession(db, res, id);
    res.status(201).json(getProfile(db, id));
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password } = validateCredentials(req.body);
    const user = findByEmail(email);
    if (!user || !(await verifyPassword(password, user.password_hash))) throw new HttpError(401, 'Email or password is incorrect.');
    startSession(db, res, user.id);
    res.json(getProfile(db, user.id));
  });

  // One-click demo for interviews. Turned off with ENABLE_DEMO=false.
  router.post('/demo', limiter, async (req, res) => {
    if (!demoEnabled) throw new HttpError(403, 'The demo account is turned off.');
    let id = findByEmail(DEMO_EMAIL)?.id;
    if (!id) {
      const hash = await hashPassword(randomBytes(24).toString('hex'));
      id = findByEmail(DEMO_EMAIL)?.id ?? createUser(DEMO_EMAIL, hash, 'Alex Rivera');
      db.prepare(`UPDATE users SET age=21, experience='Intermediate', weight_kg=68,
        fitness_goals='Break 23:30 for 5K before the inter-college meet.', days_per_week=4 WHERE id=?`).run(id);
      loadSampleData(db, id, clientToday(req), 68);
      syncNotifications(db, id, clientToday(req));
    }
    startSession(db, res, id);
    res.json(getProfile(db, id));
  });

  router.post('/logout', (req, res) => {
    endSession(db, req, res);
    res.status(204).end();
  });

  router.get('/me', requireAuth(db), (req, res) => res.json(getProfile(db, req.userId)));

  router.put('/password', requireAuth(db), limiter, async (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (user.email === DEMO_EMAIL) throw new HttpError(403, 'The demo account password cannot be changed.');
    const { password } = validateCredentials({ email: user.email, password: req.body.newPassword });
    if (!(await verifyPassword(String(req.body.currentPassword ?? ''), user.password_hash))) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), req.userId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.userId);
    startSession(db, res, req.userId);
    res.status(204).end();
  });

  router.delete('/account', requireAuth(db), (req, res) => {
    db.prepare('DELETE FROM users WHERE id = ?').run(req.userId);
    endSession(db, req, res);
    res.status(204).end();
  });

  return router;
}
