// Small date/time helpers. The API works with plain calendar days
// ("2026-12-05") and 24h clock times ("09:30") as strings, and stores
// the day as a PostgreSQL DATE. All comparisons use UTC so the result
// does not depend on the server's timezone.

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function isValidTimeString(value: string): boolean {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return !!m;
}

export function parseDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Day of week for a YYYY-MM-DD date: 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(value: string): number {
  return parseDate(value).getUTCDay();
}

export function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isPastDate(value: string): boolean {
  return value < todayString();
}

export function isToday(value: string): boolean {
  return value === todayString();
}

/** "09:30" -> 570 (minutes since midnight). */
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

/** 570 -> "09:30". */
export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Current time as "HH:MM" (UTC). */
export function nowTimeString(): string {
  const now = new Date();
  return `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
}
