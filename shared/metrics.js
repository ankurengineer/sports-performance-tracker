// Pure calculations used by BOTH the server and the browser, so the live
// preview in the form and the stored/analysed values can never disagree.

export const RUN_TYPES = ['Easy Run', 'Long Run', 'Interval', 'Tempo Run', 'Sprint'];
export const RACE_DISTANCES = [5, 10, 15];
/** Default effort (session-RPE, 1-10) when the athlete does not enter one. */
export const DEFAULT_EFFORT = { 'Easy Run': 3, 'Long Run': 4, 'Tempo Run': 7, Interval: 8, Sprint: 9 };

/** Minutes per km (decimal). Returns null when it cannot be computed. */
export const paceMinPerKm = (km, sec) => (km > 0 && sec > 0 ? sec / 60 / km : null);
export const speedKmh = (km, sec) => (km > 0 && sec > 0 ? km / (sec / 3600) : null);
/** Approximation: running costs about 1 kcal per kg of body mass per km. */
export const estimateCalories = (km, weightKg) => Math.round(km * weightKg * 1.0);
/** Foster session-RPE load: duration (min) x effort (1-10). */
export const sessionLoad = (w) => (w.durationSec / 60) * (w.effort || DEFAULT_EFFORT[w.type]);

const pad = (n) => String(n).padStart(2, '0');

export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return '–';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** 5.5 min/km -> "5:30". Rounds whole seconds first so "4:60" cannot occur. */
export function formatPace(minPerKm) {
  if (minPerKm == null || !Number.isFinite(minPerKm)) return '–';
  const s = Math.round(minPerKm * 60);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** Accepts "mm:ss", "h:mm:ss" or plain minutes. Returns seconds or null. */
export function parseDuration(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(Number(t) * 60) || null;
  const m = t.match(/^(?:(\d+):)?(\d{1,3}):(\d{2})$/);
  if (!m) return null;
  const [, h, min, s] = m;
  if (Number(s) > 59 || (h !== undefined && Number(min) > 59)) return null;
  return Number(h || 0) * 3600 + Number(min) * 60 + Number(s) || null;
}

// ---- Calendar-date helpers. Dates are 'YYYY-MM-DD' strings handled in UTC so
// that time zones and daylight saving can never shift a run to another day.
const toUTC = (d) => new Date(`${d}T00:00:00Z`);
const iso = (date) => date.toISOString().slice(0, 10);

export const isValidDate = (d) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(toUTC(d).getTime()) && iso(toUTC(d)) === d;
export const addDays = (d, n) => iso(new Date(toUTC(d).getTime() + n * 86400000));
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / 86400000);
/** Monday of the week containing d. */
export const weekStart = (d) => addDays(d, -((toUTC(d).getUTCDay() + 6) % 7));
export const monthKey = (d) => d.slice(0, 7);
export function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
}
export function localToday(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDate = (d) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
export const longDate = (d) => `${shortDate(d)} ${d.slice(0, 4)}`;
export const monthLabel = (k) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;
