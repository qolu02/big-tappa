import { Day, daysInMonth, makeDay, parts } from './days';

export interface Birthday {
  month: number;
  day: number;
  /** Optional: often the day is known but not the year. */
  year: number | null;
}

/** The day a birthday is observed in a given year (29 Feb falls on 28 Feb in non-leap years). */
export function birthdayInYear(b: Birthday, year: number): Day {
  return makeDay(year, b.month, Math.min(b.day, daysInMonth(year, b.month)));
}

/** The next observance on or after the given day. */
export function nextBirthday(b: Birthday, from: Day): Day {
  const year = parts(from).year;
  const thisYear = birthdayInYear(b, year);
  return thisYear >= from ? thisYear : birthdayInYear(b, year + 1);
}

/** Age reached on the given observance, or null when the birth year is unknown. */
export function ageOn(b: Birthday, occurrence: Day): number | null {
  return b.year === null ? null : parts(occurrence).year - b.year;
}
