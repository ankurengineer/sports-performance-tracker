// Creates (or refreshes) a password-based sample account: npm run seed
import { openDatabase } from './db.js';
import { hashPassword } from './auth.js';
import { loadSampleData } from './sampleData.js';
import { localToday } from '../../shared/metrics.js';
import { syncNotifications } from './repository.js';

const email = process.env.SEED_EMAIL || 'athlete@example.com';
const password = process.env.SEED_PASSWORD || 'RunFaster2026!';
const db = openDatabase();
let id = db.prepare('SELECT id FROM users WHERE email = ?').get(email)?.id;
if (!id) {
  id = Number(db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?,?,?)')
    .run(email, await hashPassword(password), 'Sam Athlete').lastInsertRowid);
}
const count = loadSampleData(db, id, localToday(), 70);
syncNotifications(db, id, localToday());
console.log(`Loaded ${count} sample workouts for ${email} (password for a new account: ${password})`);
