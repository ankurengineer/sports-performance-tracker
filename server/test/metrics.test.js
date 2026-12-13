import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../../shared/metrics.js';
import * as a from '../../shared/analytics.js';

const run = (id, date, distanceKm, durationSec, type = 'Easy Run') => ({ id, date, type, distanceKm, durationSec, calories: 100 });

test('pace and speed', () => {
  assert.equal(m.paceMinPerKm(5, 1500), 5);
  assert.equal(m.speedKmh(5, 1500), 12);
  assert.equal(m.paceMinPerKm(0, 1500), null);
});

test('formatting never shows 60 seconds', () => {
  assert.equal(m.formatPace(4.9999), '5:00');
  assert.equal(m.formatDuration(3725), '1:02:05');
});

test('duration parsing', () => {
  assert.equal(m.parseDuration('25:30'), 1530);
  assert.equal(m.parseDuration('1:05:00'), 3900);
  assert.equal(m.parseDuration('30'), 1800);
  assert.equal(m.parseDuration('25:75'), null);
  assert.equal(m.parseDuration('abc'), null);
});

test('calendar helpers', () => {
  assert.equal(m.weekStart('2026-12-13'), '2026-12-07'); // Sunday belongs to the week before
  assert.equal(m.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(m.addMonths('2026-01', -1), '2025-12');
  assert.equal(m.isValidDate('2026-02-30'), false);
});

test('average pace is distance weighted', () => {
  const s = a.summarize([run(1, '2026-01-01', 1, 240), run(2, '2026-01-02', 9, 3240)]);
  assert.equal(s.pace, 5.8); // 3480 s / 10 km, not the 5.0 mean of two paces
});

test('records and new-record detection', () => {
  const before = [run(1, '2026-01-01', 5, 1600)];
  const after = [...before, run(2, '2026-01-08', 5.02, 1550)];
  assert.equal(a.personalRecords(after).find((r) => r.key === '5k').workout.id, 2);
  assert.ok(a.newRecords(before, after, 2).some((r) => r.key === '5k'));
  assert.equal(a.newRecords(before, [...before, run(3, '2026-01-09', 5, 1600)], 3).length, 0); // a tie
});

test('Riegel prediction', () => {
  const [p] = a.predictRaces([run(1, '2026-12-01', 5, 1500)], '2026-12-13', [10]);
  assert.equal(p.seconds, Math.round(1500 * 2 ** 1.06));
  assert.equal(a.predictRaces([run(1, '2026-01-01', 5, 1500)], '2026-12-13', [10])[0].seconds, null); // too old
});

test('sudden volume increase is flagged', () => {
  const today = '2026-12-13';
  const ws = [8, 15, 22, 29].map((n, i) => run(i + 1, m.addDays(today, -n), 10, 3600));
  ws.push(run(9, today, 20, 7200));
  assert.equal(a.loadAnalysis(ws, today).distanceRatio, 2);
  assert.equal(a.buildInsights(ws, today).find((x) => x.id === 'spike').tone, 'alert');
});

test('consistency score is 100 for a perfectly regular athlete', () => {
  const today = '2026-12-13';
  let id = 0;
  const ws = [];
  for (let w = 1; w <= 8; w++) for (let d = 0; d < 4; d++) ws.push(run(++id, m.addDays('2026-12-07', -7 * w + d), 5, 1800));
  assert.equal(a.consistencyScore(ws, today, 4).score, 100);
  assert.equal(a.consistencyScore([], today), null);
});

test('goal progress', () => {
  const ws = [run(1, '2026-12-08', 12, 4000), run(2, '2026-12-06', 30, 10000)];
  const p = a.goalProgress({ kind: 'weekly_distance', target: 24 }, ws, '2026-12-13');
  assert.equal(p.current, 12);
  assert.equal(p.pct, 50);
});
