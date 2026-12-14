
import { openDatabase, initializeDatabase } from './db.js';
import { hashPassword } from './auth.js';
import { loadSampleData } from './sampleData.js';
import { localToday } from '../../shared/metrics.js';
import { syncNotifications } from './repository.js';

const email = process.env.SEED_EMAIL || 'athlete@example.com';
const password = process.env.SEED_PASSWORD;

async function seed() {
  if (!password || password.length < 8) {
    throw new Error('Set SEED_PASSWORD to a password of at least 8 characters.');
  }

  const db = openDatabase();

  try {
    await initializeDatabase(db);

    let result = await db.query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    let id = result.rows[0]?.id;

    if (!id) {
      result = await db.query(
        `INSERT INTO users (email, password_hash, name)
         VALUES ($1,$2,$3) RETURNING id`,
        [email.toLowerCase(), await hashPassword(password), 'Sam Athlete']
      );

      id = result.rows[0].id;
    }

    const count = await loadSampleData(db, id, localToday(), 70);

    await syncNotifications(db, id, localToday());

    console.log(`Loaded ${count} sample workouts for ${email}.`);
  } finally {
    await db.end();
  }
}

seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exitCode = 1;
});
