
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDatabase, initializeDatabase } from '../src/db.js';
import { localToday } from '../../shared/metrics.js';

let server, base, db;
const testToday = localToday();

before(async () => {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL is missing. Check the root .env file.');
  }

  // Connect only to the separate test database.
  const originalUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

  try {
    db = openDatabase();
  } finally {
    if (originalUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalUrl;
    }
  }

  await initializeDatabase(db);

  // Clear only the test database before running tests.
  await db.query(
    'TRUNCATE TABLE notifications, workouts, goals, sessions, users RESTART IDENTITY CASCADE'
  );

  await new Promise((done) => {
    server = createApp(db).listen(0, '127.0.0.1', done);
  });

  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((err) => err ? reject(err) : resolve());
    });
  }

  if (db) await db.end();
});

function client() {
  let cookie = '';
  return async (method, path, body, headers = { 'X-Requested-With': 'spt' }) => {
    const res = await fetch(base + path, {
      method,
      body: body && JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        'X-Local-Date': testToday,
        cookie,
        ...headers,
      },
    });

    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];

    const type = res.headers.get('content-type') || '';
    return {
      status: res.status,
      set,
      body: type.includes('json') ? await res.json() : await res.text(),
    };
  };
}

const alice = client();
const bob = client();

const workout = {
 date: testToday,
  type: 'Easy Run',
  distanceKm: 5,
  durationSec: 1500,
  notes: '=HYPERLINK("x")',
};

test('protected routes need a session', async () => {
  assert.equal((await alice('GET', '/workouts')).status, 401);
});

test('register sets a hardened cookie', async () => {
  const r = await alice('POST', '/auth/register', {
    name: 'A',
    email: 'a@x.io',
    password: 'password123',
  });

  assert.equal(r.status, 201);
  assert.match(r.set, /HttpOnly/);
  assert.match(r.set, /SameSite=Strict/);

  await bob('POST', '/auth/register', {
    name: 'B',
    email: 'b@x.io',
    password: 'password123',
  });

  assert.equal(
    (await client()('POST', '/auth/login', {
      email: 'a@x.io',
      password: 'wrong-password',
    })).status,
    401
  );
});

test('writes without the CSRF header are refused', async () => {
  assert.equal((await alice('POST', '/workouts', workout, {})).status, 403);
});

test('invalid input is rejected', async () => {
  for (const bad of [
    { distanceKm: -1 },
    { durationSec: 0 },
    { date: '2999-01-01' },
    { type: 'Swim' },
    { effort: 11 },
  ]) {
    assert.equal(
      (await alice('POST', '/workouts', { ...workout, ...bad })).status,
      400,
      JSON.stringify(bad)
    );
  }
});

test('create, update, goal notification, export, delete', async () => {
  await alice('PUT', '/goals', { kind: 'weekly_distance', target: 8 });

  const first = await alice('POST', '/workouts', workout);
  assert.equal(first.status, 201);
  assert.equal(first.body.workout.calories, 350);
  assert.equal(first.body.goalsReached.length, 0);

  const id = first.body.workout.id;

  const updated = await alice('PUT', `/workouts/${id}`, {
    ...workout,
    distanceKm: 10,
    durationSec: 3000,
  });

  
  assert.equal(updated.body.goalsReached.length, 1);
  assert.equal((await alice('GET', '/notifications')).body.length, 1);

  const csv = await alice('GET', '/export.csv');
  assert.match(csv.body, /10,50:00,5:00,12\.00/);
  assert.ok(csv.body.includes(`"'=HYPERLINK`), 'formula is neutralised');

  assert.equal((await bob('GET', '/workouts')).body.length, 0);
  assert.equal((await bob('PUT', `/workouts/${id}`, workout)).status, 404);
  assert.equal((await bob('DELETE', `/workouts/${id}`)).status, 404);

  assert.equal((await alice('DELETE', `/workouts/${id}`)).status, 204);
  assert.equal((await alice('GET', '/notifications')).body.length, 0);
});

test('sample data, insights and logout', async () => {
  assert.ok((await alice('POST', '/sample-data')).body.count > 100);

  const insights = (await alice('GET', '/insights')).body;
  assert.ok(insights.insights.length >= 5);
  assert.ok(insights.predictions.every((p) => p.seconds > 0));

  await alice('POST', '/auth/logout');
  assert.equal((await alice('GET', '/workouts')).status, 401);
});
