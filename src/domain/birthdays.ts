import { z } from 'zod';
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

/** A calendar day in a month. With no year, 29 February is allowed. */
const dayRule = z
  .object({ month: z.number().int().min(1).max(12).nullable(), day: z.number().int().min(1).max(31), year: z.number().int().nullable() })
  .refine((v) => v.month === null || v.day <= daysInMonth(v.year ?? 2024, v.month));

/** Is this text a day that exists, given the month and year chosen so far (either may be unknown)? */
export function isDayText(text: string, month: number | null, year: number | null): boolean {
  return /^\d{1,2}$/.test(text.trim()) && dayRule.safeParse({ month, day: Number(text), year }).success;
}

/** Is this text a birth year: four digits, from 1900 up to this year? */
export function isYearText(text: string, thisYear: number): boolean {
  return z.string().regex(/^\d{4}$/).safeParse(text.trim()).success && z.number().int().min(1900).max(thisYear).safeParse(Number(text)).success;
}
