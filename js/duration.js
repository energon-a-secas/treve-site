// Durations are plain seconds everywhere. Pure functions, no DOM.

export const MINUTE = 60;
export const HOUR = 3600;
export const DAY = 86400;
export const WEEK = 7 * DAY;

export const UNITS = { h: HOUR, d: DAY, w: WEEK };

const WORDS = {
  s: 1, sec: 1, secs: 1, second: 1, seconds: 1,
  m: MINUTE, min: MINUTE, mins: MINUTE, minute: MINUTE, minutes: MINUTE,
  h: HOUR, hr: HOUR, hrs: HOUR, hour: HOUR, hours: HOUR,
  d: DAY, day: DAY, days: DAY,
  w: WEEK, week: WEEK, weeks: WEEK,
};

/** "7 days", "3d", "12h", "2 weeks 1 day" to seconds; null when it is not one. */
export function parseFriendly(text) {
  const s = String(text).trim().toLowerCase();
  if (!/^(\d+(\.\d+)?\s*[a-z]+[\s,]*)+$/.test(s)) return null;
  let total = 0;
  for (const [, n, unit] of s.matchAll(/(\d+(?:\.\d+)?)\s*([a-z]+)/g)) {
    if (!Object.hasOwn(WORDS, unit)) return null;
    total += Number(n) * WORDS[unit];
  }
  return total;
}

/** "P7D", "PT72H", "P1W" to seconds. Calendar months and years are refused. */
export function parseIso(text) {
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(text).trim());
  if (!m || m.slice(1).every(part => part === undefined)) return null;
  const [w, d, h, min, s] = m.slice(1).map(part => Number(part || 0));
  return w * WEEK + d * DAY + h * HOUR + min * MINUTE + s;
}

/** A calendar date or timestamp, which some tools accept instead of an age. */
export function isDate(text) {
  return /^\d{4}-\d{2}-\d{2}([T ].*)?$/.test(String(text).trim());
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Whole units when it divides evenly, one decimal when it does not. */
export function describe(seconds) {
  if (seconds === 0) return 'no wait';
  if (seconds % DAY === 0 && seconds < 365 * DAY) return plural(seconds / DAY, 'day');
  if (seconds >= 365 * DAY) return `about ${trim(seconds / (365 * DAY))} years`;
  if (seconds >= 2 * DAY) return `about ${trim(seconds / DAY)} days`;
  if (seconds % HOUR === 0) return plural(seconds / HOUR, 'hour');
  if (seconds >= HOUR) return `about ${trim(seconds / HOUR)} hours`;
  if (seconds % MINUTE === 0) return plural(seconds / MINUTE, 'minute');
  return seconds >= MINUTE ? `about ${trim(seconds / MINUTE)} minutes` : plural(trim(seconds), 'second');
}

function trim(n) {
  return Number(n.toFixed(1));
}

/** "7 days" or "36 hours": the longest unit that stays whole. */
export function words(seconds) {
  if (seconds % DAY === 0) return plural(seconds / DAY, 'day');
  return plural(Math.ceil(seconds / HOUR), 'hour');
}

/** "7d" or "36h", for tools that take a compact duration. */
export function compact(seconds) {
  return seconds % DAY === 0 ? `${seconds / DAY}d` : `${Math.ceil(seconds / HOUR)}h`;
}

/** "P7D" or "PT36H". */
export function iso(seconds) {
  return seconds % DAY === 0 ? `P${seconds / DAY}D` : `PT${Math.ceil(seconds / HOUR)}H`;
}

/** Rounding down would shorten the wait, so whole-day tools always round up. */
export function wholeDays(seconds) {
  return Math.ceil(seconds / DAY);
}
