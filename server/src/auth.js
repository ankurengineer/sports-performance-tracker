
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './validation.js';

const scryptAsync = promisify(scrypt);
const SESSION_DAYS = 7;
const COOKIE = 'spt_session';

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':');
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), 64);
  const expected = Buffer.from(key, 'hex');

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const sha = (t) => createHash('sha256').update(t).digest('hex');

const readToken = (req) =>
  (req.headers.cookie || '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
});

export async function startSession(db, res, userId) {
  const token = randomBytes(32).toString('hex');
  const ttl = SESSION_DAYS * 86400000;

  await db.query('DELETE FROM sessions WHERE expires_at < $1', [Date.now()]);

  await db.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2,$3)',
    [sha(token), userId, Date.now() + ttl]
  );

  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: ttl });
}

export async function endSession(db, req, res) {
  const token = readToken(req);

  if (token) {
    await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha(token)]);
  }

  res.clearCookie(COOKIE, cookieOptions());
}

export const requireAuth = (db) => async (req, res, next) => {
  const token = readToken(req);

  const result = token
    ? await db.query(
        'SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > $2',
        [sha(token), Date.now()]
      )
    : { rows: [] };

  if (!result.rows.length) {
    throw new HttpError(401, 'Please sign in.');
  }

  req.userId = result.rows[0].user_id;
  next();
};

/** Small in-memory limiter for password endpoints. */
export function rateLimit({ max = 20, windowMs = 15 * 60000 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const entry = hits.get(req.ip);

    if (!entry || entry.reset < now) {
      hits.set(req.ip, { count: 1, reset: now + windowMs });
    } else if (++entry.count > max) {
      throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    }

    next();
  };
}
