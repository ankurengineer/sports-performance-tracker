import { RUN_TYPES, isValidDate, addDays, localToday, estimateCalories } from '../../shared/metrics.js';

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

const fail = (fields) => {
  if (Object.keys(fields).length) throw new HttpError(400, Object.values(fields)[0], fields);
};
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const text = (v, max) => String(v ?? '').trim().slice(0, max);

export function validateWorkout(body = {}, weightKg) {
  const errors = {};
  const distanceKm = num(body.distanceKm);
  const durationSec = num(body.durationSec);
  // One day of slack covers athletes whose clock is ahead of the server's.
  if (!isValidDate(body.date) || body.date < '1970-01-01') errors.date = 'Enter a valid date.';
  else if (body.date > addDays(localToday(), 1)) errors.date = 'Date cannot be in the future.';
  if (!RUN_TYPES.includes(body.type)) errors.type = 'Choose a training type.';
  if (!inRange(distanceKm, 0.05, 500)) errors.distanceKm = 'Distance must be between 0.05 and 500 km.';
  if (!Number.isInteger(durationSec) || !inRange(durationSec, 5, 360000)) errors.durationSec = 'Enter a time between 0:05 and 100 hours.';
  else if (distanceKm > 0 && durationSec / distanceKm < 120) errors.durationSec = 'That is faster than 2:00 /km. Check distance and time.';

  const hasCalories = body.calories !== '' && body.calories !== null && body.calories !== undefined;
  const calories = hasCalories ? Math.round(num(body.calories)) : estimateCalories(distanceKm, weightKg);
  if (hasCalories && !inRange(calories, 0, 50000)) errors.calories = 'Calories must be between 0 and 50000.';

  const effort = body.effort ? num(body.effort) : null;
  if (effort !== null && !(Number.isInteger(effort) && inRange(effort, 1, 10))) errors.effort = 'Effort is a whole number from 1 to 10.';
  fail(errors);
  return {
    date: body.date, type: body.type, distanceKm: Math.round(distanceKm * 1000) / 1000, durationSec,
    calories, caloriesEstimated: hasCalories ? 0 : 1, effort, notes: text(body.notes, 500),
  };
}

export function validateGoal(body = {}) {
  const target = num(body.target);
  const limits = {
    weekly_distance: [1, 500, 'Weekly distance must be 1 to 500 km.'],
    monthly_workouts: [1, 100, 'Monthly workouts must be 1 to 100.'],
    race_5: [600, 14400, '5K time must be between 10:00 and 4 hours.'],
    race_10: [1200, 28800, '10K time must be between 20:00 and 8 hours.'],
    race_15: [1800, 43200, '15K time must be between 30:00 and 12 hours.'],
  };
  const rule = limits[body.kind];
  if (!rule) fail({ kind: 'Unknown goal type.' });
  if (!inRange(target, rule[0], rule[1])) fail({ target: rule[2] });
  if (body.kind !== 'weekly_distance' && !Number.isInteger(target)) fail({ target: 'Use a whole number.' });
  return { kind: body.kind, target };
}

export function validateCredentials(body = {}) {
  const email = text(body.email, 254).toLowerCase();
  const password = String(body.password ?? '');
  const errors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (password.length < 8 || password.length > 128) errors.password = 'Password must be 8 to 128 characters.';
  fail(errors);
  return { email, password };
}

export function validateProfile(body = {}) {
  const errors = {};
  const name = text(body.name, 80);
  const age = body.age === '' || body.age == null ? null : num(body.age);
  const weightKg = num(body.weightKg);
  const daysPerWeek = num(body.daysPerWeek);
  if (!name) errors.name = 'Name is required.';
  if (age !== null && !(Number.isInteger(age) && inRange(age, 10, 100))) errors.age = 'Age must be 10 to 100.';
  if (!inRange(weightKg, 25, 300)) errors.weightKg = 'Weight must be 25 to 300 kg.';
  if (!(Number.isInteger(daysPerWeek) && inRange(daysPerWeek, 1, 7))) errors.daysPerWeek = 'Choose 1 to 7 days.';
  if (!['Beginner', 'Intermediate', 'Advanced', 'Competitive'].includes(body.experience)) errors.experience = 'Choose an experience level.';
  if (!['Morning', 'Afternoon', 'Evening', 'Any time'].includes(body.preferredTime)) errors.preferredTime = 'Choose a preferred time.';
  fail(errors);
  const preferredTypes = Array.isArray(body.preferredTypes) ? RUN_TYPES.filter((t) => body.preferredTypes.includes(t)) : [];
  return {
    name, age, weightKg, daysPerWeek, experience: body.experience, preferredTime: body.preferredTime, preferredTypes,
    sport: text(body.sport, 60) || 'Running', fitnessGoals: text(body.fitnessGoals, 1000),
  };
}
