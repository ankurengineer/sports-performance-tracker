# Sports Performance Tracker

A full-stack running log with goals, interactive analytics and rule-based performance insights.

**Stack:** React 19, Tailwind CSS 4, Recharts, Vite · Node.js, Express 5 · SQLite (`node:sqlite`)

## Run it

You need **Node.js 22.13 or newer** (`node -v`). No database server is needed.

```bash
npm install
npm run dev          # API on :4000, web app on http://localhost:5173
```

Open http://localhost:5173 and choose **Open the demo athlete**, or create an account.

Frontend and backend separately, in two terminals:

```bash
npm run dev -w server
npm run dev -w client
```

Single-server production build:

```bash
npm run build
npm start            # everything on http://localhost:4000
```

Optional password-based sample account: `npm run seed`
(signs in as `athlete@example.com` / `RunFaster2026!`). Local demonstration only.

## Architecture

```
React SPA  ──/api (JSON, cookie session)──>  Express  ──SQL──>  SQLite file
     └────────────── shared/ (pure calculations) ──────────────┘
```

```
shared/
  metrics.js       pace, speed, calories, load, date helpers
  analytics.js     totals, buckets, records, predictions, insights, goals
server/src/
  index.js         starts the server
  app.js           middleware, security headers, error handling
  db.js            schema and transactions
  auth.js          password hashing, sessions, rate limiting
  validation.js    input rules
  repository.js    SQL for workouts, goals, profile, notifications
  sampleData.js    repeatable demonstration data
  seed.js          command-line seeding
  routes/auth.js   register, sign in, demo, password, delete account
  routes/api.js    workouts, goals, profile, insights, export
server/test/       calculation and API tests
client/src/
  App.jsx          layout, sidebar, routing, notifications
  store.jsx        shared data and messages
  api.js           fetch wrapper
  components/      cards, form, charts, weekly track ring
  pages/           one file per screen
```

`shared/` is imported by both sides, so the live pace preview and the server's analysis cannot drift apart.

## Database

SQLite stores everything in `server/data/tracker.db`, created on first start. Delete that file (and its `-wal` / `-shm` companions) while the server is stopped to reset.

| Table | Contents |
|---|---|
| `users` | account, password hash, athlete profile |
| `sessions` | hashed session tokens with expiry |
| `workouts` | date, type, distance, duration, calories, effort, notes, sample flag |
| `goals` | one per user and goal type |
| `notifications` | one per goal per week, month or race goal |

Pace and speed are **not stored**. They are derived from distance and time, so they can never be stale.

## How the numbers are calculated

| Figure | Method |
|---|---|
| Pace / speed | time ÷ distance, distance ÷ time |
| Average pace | total time ÷ total distance (not the mean of paces) |
| Calories (if not entered) | 1 kcal × body weight (kg) × km. An approximation |
| Personal best 5/10/15K | fastest run between 99.5% and 103% of the distance |
| Race prediction | Riegel: `T2 = T1 × (D2/D1)^1.06`, steady runs of 3 km+ from the last 90 days |
| Training load | minutes × effort (1–10); a default per run type if blank |
| Sudden increase | last 7 days more than 30% above the weekly average of the previous 28 (50% = strong warning) |
| Pace trend | last 6 weeks vs the 6 before, within each run type, 3+ runs in each |
| Consistency (0–100) | active weeks (50) + frequency vs target (30) + evenness of weekly distance (20), last 8 complete weeks |

Predictions are estimates, not guaranteed results. Training runs are rarely all-out and Riegel gets less reliable far beyond the source distance. The load warning is a heuristic, not an injury predictor or medical advice.

## Security

- Passwords hashed with salted scrypt
- Random session tokens in `HttpOnly`, `SameSite=Strict` cookies; only their hash is stored
- Every query is parameterised and scoped to the signed-in user
- Custom-header CSRF check, Helmet headers, rate limiting on sign-in
- CSV export neutralises spreadsheet formulas

Before putting it on the internet: serve it over HTTPS, set `COOKIE_SECURE=true` and `ENABLE_DEMO=false` (the demo account is shared by anyone who clicks it), add HSTS at the proxy, set `TRUST_PROXY=1` if behind one, and back up the database.

## Testing

```bash
npm test
```

18 tests cover the calculations, the API (auth, CSRF, validation, CRUD, user isolation, goals, export) and the manifest and icons.

Manual check:
1. Open the demo athlete.
2. In Running Tracker enter 5 km and `20:00`. The preview shows 4:00 /km and 15.00 km/h.
3. Save. A personal record message appears.
4. Refresh. The run is still there.
5. Edit and delete it in Workout History; the dashboard and charts follow.
6. Export CSV and open it.
7. Narrow the window to phone width and use the Menu button.

## Install as an app (PWA)

The service worker runs only in the production build, not under `npm run dev`:

```bash
npm run build
npm start          # open http://localhost:4000 in Chrome or Edge, then use the install icon in the address bar
```

| File | Purpose |
|---|---|
| `client/public/manifest.json` | name, icons, colors, standalone display, shortcuts, screenshots |
| `client/public/sw.js` | caching; the build fills in the file list and a version hash |
| `client/public/icons/` | 192 and 512 px icons, maskable versions, Apple touch icon |

**Offline:** all screens open and show the data saved at the last online visit, with a banner saying so. Adding, editing, deleting and CSV export need a connection; nothing is queued. Signing out (while online) removes the saved data from the device. Saved data stays readable offline even if the session has since expired, so sign out on shared devices.

### Packaging with PWA Builder

PWA Builder reads a **public HTTPS address**; it cannot reach `localhost`. Deploy to a host that runs Node.js 22.13+ and keeps files between restarts (a static-only host cannot run the API).

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment: `HOST=0.0.0.0`, `COOKIE_SECURE=true`, `ENABLE_DEMO=false`, `TRUST_PROXY=1`, `DATABASE_FILE=<path on the persistent disk>/tracker.db`
- Most hosts set `PORT` for you

Then enter the address at https://www.pwabuilder.com and choose a platform.

For Android, PWA Builder also gives you an `assetlinks.json`. Save it as `client/public/.well-known/assetlinks.json`, rebuild and redeploy, or the app will show a browser address bar. Keep the signing key from the download; you need it for updates.

## External services and limits

**No external API or key is required.** The "AI Insights" screen is statistics and fixed rules, and says so on screen. No AI model is connected.

Would need extra work:
- **Language-model coaching:** a provider API key, called from the server, with the computed figures as input
- **Garmin / Strava import:** developer accounts and OAuth
- **Email or push notifications, password reset:** an email or push service (notifications are in-app only today)

Current limits: running sessions only; kilometres only; the sign-in rate limit is held in memory, so it assumes one server process.

## Interview talking points

- Why pace is derived rather than stored, and why average pace is distance-weighted
- Comparing pace within run types, so a change in training mix is not mistaken for fitness
- One calculation module shared by browser and server
- Honest analytics: minimum sample sizes, "not enough data" states, labelled estimates
- What you would change to scale: PostgreSQL, server-side pagination and aggregation, a shared rate-limit store
