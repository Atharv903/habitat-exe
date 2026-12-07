/**
 * Local calendar date utilities for HABITAT.EXE.
 * All stored dates are `YYYY-MM-DD` strings in the user's local calendar,
 * using UTC noon arithmetic for day deltas so DST changes never cause off-by-one errors.
 */

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * Adds `deltaDays` to a `YYYY-MM-DD` string safely across DST boundaries.
 */
export function addDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0);
  const next = new Date(utc + deltaDays * 86_400_000);
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(
    next.getUTCDate()
  )}`;
}

/**
 * Signed number of calendar days from `fromStr` to `toStr`.
 */
export function diffDays(fromStr: string, toStr: string): number {
  const [fy, fm, fd] = fromStr.split('-').map(Number);
  const [ty, tm, td] = toStr.split('-').map(Number);
  const a = Date.UTC(fy, (fm || 1) - 1, fd || 1, 12, 0, 0);
  const b = Date.UTC(ty, (tm || 1) - 1, td || 1, 12, 0, 0);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Computes the effective habit day given the current local time and `rolloverHour`.
 * Example: with rolloverHour = 4, 02:30 AM on Dec 6 resolves to 2026-12-05.
 */
export function getEffectiveDate(now: Date = new Date(), rolloverHour = 4): string {
  const calendarDate = formatLocalDate(now);
  if (now.getHours() < rolloverHour) {
    return addDays(calendarDate, -1);
  }
  return calendarDate;
}

export function getWeekday(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0)).getUTCDay();
}

export function getDayOfMonth(dateStr: string): number {
  return Number(dateStr.split('-')[2]) || 1;
}

/**
 * Returns the `YYYY-MM-DD` of the first day of the week containing `dateStr`.
 */
export function getWeekStart(dateStr: string, weekStartsOn: 0 | 1 = 1): string {
  const dow = getWeekday(dateStr);
  const offset = (dow - weekStartsOn + 7) % 7;
  return addDays(dateStr, -offset);
}

/**
 * Returns 42 `YYYY-MM-DD` strings (6 weeks) for rendering a calendar month grid.
 */
export function getMonthGridDays(
  year: number,
  monthIndex: number,
  weekStartsOn: 0 | 1 = 1
): string[] {
  const firstOfMonth = `${year}-${pad2(monthIndex + 1)}-01`;
  const gridStart = getWeekStart(firstOfMonth, weekStartsOn);
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(addDays(gridStart, i));
  }
  return days;
}

export function formatHumanDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getTimezoneInfo(now: Date = new Date()): {
  timeZone: string;
  offsetMinutes: number;
  offsetLabel: string;
} {
  let timeZone = 'local';
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
  } catch {
    timeZone = 'local';
  }
  const offsetMinutes = -now.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = pad2(Math.floor(abs / 60));
  const mm = pad2(abs % 60);
  return {
    timeZone,
    offsetMinutes,
    offsetLabel: `UTC${sign}${hh}:${mm}`,
  };
}
