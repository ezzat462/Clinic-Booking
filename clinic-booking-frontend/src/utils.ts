// Small date helpers shared by the pages. Dates are plain YYYY-MM-DD
// strings, exactly what the API expects.

/** YYYY-MM-DD for a date `days` from today (UTC, like the API). */
export function datePlusDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Next `count` days starting tomorrow, as YYYY-MM-DD strings. */
export function nextDays(count: number): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) out.push(datePlusDays(i));
  return out;
}

/** "2026-12-07" -> "Mon, Dec 7" (or the Arabic equivalent) given the UI language. */
export function formatDate(dateStr: string, lang: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Short weekday label for a YYYY-MM-DD date, e.g. "Mon". */
export function shortWeekday(dateStr: string, lang: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  });
}
