/**
 * Calendar-day helpers. A Day is a local calendar date written "YYYY-MM-DD".
 * All clock and birthday logic counts in whole local days.
 */
export type Day = string;

export type DurationUnit = 'days' | 'weeks' | 'months';
export interface Duration {
  amount: number;
  unit: DurationUnit;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function makeDay(year: number, month: number, day: number): Day {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function toDay(date: Date): Day {
  return makeDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function parts(day: Day): { year: number; month: number; day: number } {
  const [year, month, d] = day.split('-').map(Number);
  return { year, month, day: d };
}

/** Local midnight at the start of the given day. */
export function startOf(day: Day): Date {
  const p = parts(day);
  return new Date(p.year, p.month - 1, p.day);
}

/** Local midnight at the end of the given day (the start of the next one). */
export function endOf(day: Day): Date {
  return startOf(addDays(day, 1));
}

export function addDays(day: Day, n: number): Day {
  const p = parts(day);
  return toDay(new Date(p.year, p.month - 1, p.day + n));
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Calendar-month addition, clamped to the last day of the target month. */
export function addMonths(day: Day, n: number): Day {
  const p = parts(day);
  const zeroBased = p.month - 1 + n;
  const year = p.year + Math.floor(zeroBased / 12);
  const month = (((zeroBased % 12) + 12) % 12) + 1;
  return makeDay(year, month, Math.min(p.day, daysInMonth(year, month)));
}

export function addDuration(day: Day, d: Duration): Day {
  if (d.unit === 'months') return addMonths(day, d.amount);
  return addDays(day, d.unit === 'weeks' ? d.amount * 7 : d.amount);
}

/** Whole days from a to b (positive when b is later). */
export function diffDays(a: Day, b: Day): number {
  const pa = parts(a);
  const pb = parts(b);
  const ua = Date.UTC(pa.year, pa.month - 1, pa.day);
  const ub = Date.UTC(pb.year, pb.month - 1, pb.day);
  return Math.round((ub - ua) / 86_400_000);
}

/** The given day at a clock time, in local time. */
export function atTime(day: Day, hour: number, minute: number): Date {
  const p = parts(day);
  return new Date(p.year, p.month - 1, p.day, hour, minute);
}
