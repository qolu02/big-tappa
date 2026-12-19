import { Day, daysInMonth, makeDay, parts, startOf } from './days';
import { type HebrewMonth, fromDayNumber, hebrewDate, weekday } from './hebrew';

export type HolidaySet = 'jewish' | 'us';

/** One calendar marking. A multi-day holiday has one of these per day. */
export interface HolidayDay {
  set: HolidaySet;
  name: string;
  day: Day;
  /** True on the eve: the holiday begins at sundown on this day. */
  beginsAtSundown: boolean;
}

/** One holiday as a whole, for alerts: a single entry however many days it lasts. */
export interface HolidayStart {
  set: HolidaySet;
  name: string;
  /** The day alerts count back from: the eve for Jewish holidays, the day itself for US ones. */
  day: Day;
  /** The last day of the holiday; the same as `day` for one that lasts a day. */
  lastDay: Day;
  beginsAtSundown: boolean;
}

export interface HolidayList {
  days: HolidayDay[];
  starts: HolidayStart[];
}

/**
 * The Jewish holidays shown, on the schedule kept outside Israel: where each begins in the Hebrew calendar and
 * how many days it runs. In order through the Hebrew year.
 */
const JEWISH: { name: string; month: HebrewMonth; day: number; length: number }[] = [
  { name: 'Rosh Hashanah', month: 'tishrei', day: 1, length: 2 },
  { name: 'Yom Kippur', month: 'tishrei', day: 10, length: 1 },
  { name: 'Sukkot', month: 'tishrei', day: 15, length: 7 },
  { name: 'Shmini Atzeret', month: 'tishrei', day: 22, length: 1 },
  { name: 'Simchat Torah', month: 'tishrei', day: 23, length: 1 },
  { name: 'Hanukkah', month: 'kislev', day: 25, length: 8 },
  { name: 'Tu BiShvat', month: 'shevat', day: 15, length: 1 },
  { name: 'Purim', month: 'adar', day: 14, length: 1 },
  { name: 'Passover', month: 'nisan', day: 15, length: 8 },
  { name: 'Lag BaOmer', month: 'iyar', day: 18, length: 1 },
  { name: 'Shavuot', month: 'sivan', day: 6, length: 2 },
  { name: "Tisha B'Av", month: 'av', day: 9, length: 1 },
];

function jewishHolidays(from: Day, to: Day): HolidayList {
  const days: HolidayDay[] = [];
  const starts: HolidayStart[] = [];
  // A Hebrew year begins in the autumn of the civil year 3761 less than its number, and ends in the next.
  for (let year = parts(from).year + 3760; year <= parts(to).year + 3761; year++) {
    for (const h of JEWISH) {
      let first = hebrewDate(year, h.month, h.day);
      // The fast of Tisha B'Av is not kept on the Sabbath: it moves to the Sunday.
      if (h.name === "Tisha B'Av" && weekday(first) === 6) first += 1;
      // Every Jewish holiday begins the evening before its first day.
      const eve = fromDayNumber(first - 1);
      days.push({ set: 'jewish', name: h.name, day: eve, beginsAtSundown: true });
      for (let i = 0; i < h.length; i++) {
        days.push({ set: 'jewish', name: h.name, day: fromDayNumber(first + i), beginsAtSundown: false });
      }
      starts.push({ set: 'jewish', name: h.name, day: eve, lastDay: fromDayNumber(first + h.length - 1), beginsAtSundown: true });
    }
  }
  return { days, starts };
}

/** The nth (1 is the first) of a weekday in a month; n of -1 is the last. Weekday 0 is Sunday. */
function nthWeekday(year: number, month: number, day: number, n: number): Day {
  if (n > 0) {
    const first = startOf(makeDay(year, month, 1)).getDay();
    return makeDay(year, month, 1 + ((day - first + 7) % 7) + (n - 1) * 7);
  }
  const length = daysInMonth(year, month);
  const last = startOf(makeDay(year, month, length)).getDay();
  return makeDay(year, month, length - ((last - day + 7) % 7));
}

/** The United States' federal holidays, on the day itself (not the weekday taken off when one falls on a weekend). */
function usYear(year: number): { name: string; day: Day }[] {
  const list = [
    { name: "New Year's Day", day: makeDay(year, 1, 1) },
    ...(year >= 1986 ? [{ name: 'Martin Luther King Jr. Day', day: nthWeekday(year, 1, 1, 3) }] : []),
    { name: "Washington's Birthday", day: nthWeekday(year, 2, 1, 3) },
    { name: 'Memorial Day', day: nthWeekday(year, 5, 1, -1) },
    ...(year >= 2021 ? [{ name: 'Juneteenth', day: makeDay(year, 6, 19) }] : []),
    { name: 'Independence Day', day: makeDay(year, 7, 4) },
    { name: 'Labor Day', day: nthWeekday(year, 9, 1, 1) },
    { name: 'Columbus Day', day: nthWeekday(year, 10, 1, 2) },
    { name: 'Veterans Day', day: makeDay(year, 11, 11) },
    { name: 'Thanksgiving Day', day: nthWeekday(year, 11, 4, 4) },
    { name: 'Christmas Day', day: makeDay(year, 12, 25) },
  ];
  return list;
}

function usHolidays(from: Day, to: Day): HolidayList {
  const days: HolidayDay[] = [];
  const starts: HolidayStart[] = [];
  for (let year = parts(from).year; year <= parts(to).year; year++) {
    for (const { name, day } of usYear(year)) {
      days.push({ set: 'us', name, day, beginsAtSundown: false });
      starts.push({ set: 'us', name, day, lastDay: day, beginsAtSundown: false });
    }
  }
  return { days, starts };
}

/** Holidays for the enabled sets between two days (inclusive), computed on the device. */
export function listHolidays(sets: Record<HolidaySet, boolean>, from: Day, to: Day): HolidayList {
  const lists = [sets.jewish ? jewishHolidays(from, to) : null, sets.us ? usHolidays(from, to) : null];
  const inRange = <T extends { day: Day }>(x: T) => x.day >= from && x.day <= to;
  const byDay = <T extends { day: Day }>(a: T, b: T) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
  return {
    days: lists.flatMap((l) => l?.days ?? []).filter(inRange).sort(byDay),
    starts: lists.flatMap((l) => l?.starts ?? []).filter(inRange).sort(byDay),
  };
}
