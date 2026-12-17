/**
 * The Hebrew calendar, worked out by arithmetic. Nothing here knows about holidays: it answers one
 * question, which civil day a Hebrew date falls on.
 *
 * The calendar is fixed by rule. A year begins at the new moon of Tishrei, counted forward from a
 * starting moon in steps of one average month, and is then put off by a day or two so that certain
 * holidays never land on certain weekdays. That makes a year one of six lengths, and the length says
 * how long its two variable months are.
 */
import { type Day, makeDay } from './days';

export type HebrewMonth =
  | 'tishrei' | 'cheshvan' | 'kislev' | 'tevet' | 'shevat' | 'adar'
  | 'nisan' | 'iyar' | 'sivan' | 'tammuz' | 'av' | 'elul';

/** A civil day as a count of days, so days can be added and compared as numbers. Day 0 is 1 January 1970. */
export type DayNumber = number;

/** 1 Tishrei of year 1, as a day number. */
const EPOCH: DayNumber = -2092590;

/** Seven years in every nineteen have a thirteenth month. */
export function isLeapYear(year: number): boolean {
  return (7 * year + 1) % 19 < 7;
}

/** Days from the calendar's start to the new moon that opens the year, before the year-length fix below. */
function daysBefore(year: number): number {
  const months = Math.floor((235 * year - 234) / 19);
  // A month is 29 days and 13753 parts, of 25920 parts to a day; the first moon came 12084 parts into its day.
  const parts = 12084 + 13753 * months;
  const days = 29 * months + Math.floor(parts / 25920);
  // The new year is never a Sunday, Wednesday or Friday.
  return (3 * (days + 1)) % 7 < 3 ? days + 1 : days;
}

/** The day number of 1 Tishrei. */
export function newYear(year: number): DayNumber {
  const before = daysBefore(year - 1);
  const here = daysBefore(year);
  const after = daysBefore(year + 1);
  // Two more postponements keep every year to one of its six allowed lengths.
  const fix = after - here === 356 ? 2 : here - before === 382 ? 1 : 0;
  return EPOCH + here + fix;
}

/** The day number of a Hebrew date. In a leap year "adar" is the second Adar, the one the holidays are kept in. */
export function hebrewDate(year: number, month: HebrewMonth, day: number): DayNumber {
  const start = newYear(year);
  const length = newYear(year + 1) - start;
  const months: [HebrewMonth | 'adar1', number][] = [
    ['tishrei', 30],
    // The two months that take up the slack: both long in a full year, both short in a deficient one.
    ['cheshvan', length % 10 === 5 ? 30 : 29],
    ['kislev', length % 10 === 3 ? 29 : 30],
    ['tevet', 29],
    ['shevat', 30],
    ...(isLeapYear(year) ? ([['adar1', 30]] as [HebrewMonth | 'adar1', number][]) : []),
    ['adar', 29],
    ['nisan', 30],
    ['iyar', 29],
    ['sivan', 30],
    ['tammuz', 29],
    ['av', 30],
    ['elul', 29],
  ];
  let at = start;
  for (const [name, days] of months) {
    if (name === month) return at + day - 1;
    at += days;
  }
  return at;
}

/** 0 is Sunday, 6 is Saturday. */
export function weekday(n: DayNumber): number {
  return (((n + 4) % 7) + 7) % 7;
}

export function toDayNumber(day: Day): DayNumber {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function fromDayNumber(n: DayNumber): Day {
  const date = new Date(n * 86_400_000);
  return makeDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}
