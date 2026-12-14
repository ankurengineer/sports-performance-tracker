
import { DatabaseSync } from 'node:sqlite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, initializeDatabase } from './db.js';

const here = dirname(fileURLToPath(import.meta.url));
const sqlitePath = resolve(here, '../data/tracker.db');

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required.');
  }

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  const pg = openDatabase();

  try {
    await initializeDatabase(pg);

    const tables = ['users', 'workouts', 'goals', 'notifications'];

    // Refuse to overwrite existing Neon data.
    for (const table of tables) {
      const result = await pg.query(`SELECT COUNT(*) FROM ${table}`);
      if (Number(result.rows[0].count) > 0) {
        throw new Error(
          `Neon table "${table}" is not empty. Migration stopped to protect existing data.`
        );
      }
    }

    const users = sqlite.prepare('SELECT * FROM users').all();
    const workouts = sqlite.prepare('SELECT * FROM workouts').all();
    const goals = sqlite.prepare('SELECT * FROM goals').all();
    const notifications = sqlite.prepare('SELECT * FROM notifications').all();

    const client = await pg.connect();

    try {
      await client.query('BEGIN');

      for (const u of users) {
        await client.query(
          `INSERT INTO users
          (id,email,password_hash,name,age,sport,experience,weight_kg,
           fitness_goals,days_per_week,preferred_time,preferred_types,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            u.id, u.email, u.password_hash, u.name, u.age, u.sport,
            u.experience, u.weight_kg, u.fitness_goals, u.days_per_week,
            u.preferred_time, u.preferred_types, u.created_at
          ]
        );
      }

      for (const w of workouts) {
        await client.query(
          `INSERT INTO workouts
          (id,user_id,date,type,distance_km,duration_sec,calories,
           calories_estimated,effort,notes,is_sample,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            w.id, w.user_id, w.date, w.type, w.distance_km,
            w.duration_sec, w.calories, Boolean(w.calories_estimated),
            w.effort, w.notes, Boolean(w.is_sample), w.created_at
          ]
        );
      }

      for (const g of goals) {
        await client.query(
          `INSERT INTO goals (id,user_id,kind,target)
           VALUES ($1,$2,$3,$4)`,
          [g.id, g.user_id, g.kind, g.target]
        );
      }

      for (const n of notifications) {
        await client.query(
          `INSERT INTO notifications
          (id,user_id,goal_id,period,message,is_read,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            n.id, n.user_id, n.goal_id, n.period,
            n.message, Boolean(n.is_read), n.created_at
          ]
        );
      }

      for (const table of ['users', 'workouts', 'goals', 'notifications']) {
        const result = await client.query(`SELECT MAX(id) AS max_id FROM ${table}`);
        const maxId = result.rows[0].max_id;

        if (maxId !== null) {
          await client.query(
            `SELECT setval(pg_get_serial_sequence($1, 'id'), $2, true)`,
            [table, maxId]
          );
        }
      }

      await client.query('COMMIT');

      console.log('Migration completed successfully!');
      console.log(`Users: ${users.length}`);
      console.log(`Workouts: ${workouts.length}`);
      console.log(`Goals: ${goals.length}`);
      console.log(`Notifications: ${notifications.length}`);
      console.log('Old sessions were not transferred. Please log in again.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    sqlite.close();
    await pg.end();
  }
}

migrate().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
});
