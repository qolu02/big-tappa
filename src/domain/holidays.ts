import { HebrewCalendar, flags } from '@hebcal/core';
import Holidays from 'date-holidays';
import { Day, addDays, parts, startOf, toDay } from './days';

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
  beginsAtSundown: boolean;
}

export interface HolidayList {
  days: HolidayDay[];
  starts: HolidayStart[];
}

/** The Jewish holidays shown, keyed by Hebcal's base name, with the name displayed. */
const JEWISH: Record<string, string> = {
  'Rosh Hashana': 'Rosh Hashanah',
  'Yom Kippur': 'Yom Kippur',
  Sukkot: 'Sukkot',
  'Shmini Atzeret': 'Shmini Atzeret',
  'Simchat Torah': 'Simchat Torah',
  Chanukah: 'Hanukkah',
  'Tu BiShvat': 'Tu BiShvat',
  Purim: 'Purim',
  Pesach: 'Passover',
  'Lag BaOmer': 'Lag BaOmer',
  Shavuot: 'Shavuot',
  "Tish'a B'Av": "Tisha B'Av",
};

function jewishHolidays(from: Day, to: Day): HolidayList {
  // Look a little either side so a holiday that straddles the range keeps its eve.
  const events = HebrewCalendar.calendar({
    start: startOf(addDays(from, -10)),
    end: startOf(addDays(to, 10)),
    il: false, // diaspora schedule
    noMinorFast: true,
    noRoshChodesh: true,
    noSpecialShabbat: true,
    noModern: true,
  });

  // Gather each holiday's days. Occurrences of the same holiday are a year apart,
  // so days of one name within a month of each other belong together.
  const runs: { name: string; days: Day[]; eve: Day | null }[] = [];
  for (const e of events) {
    const name = JEWISH[e.basename()];
    if (!name) continue;
    const day = toDay(e.greg());
    let run = runs.find((r) => r.name === name && Math.abs(startOf(day).getTime() - startOf(r.days[0]).getTime()) < 30 * 86_400_000);
    if (!run) {
      run = { name, days: [], eve: null };
      runs.push(run);
    }
    if (!run.days.includes(day)) run.days.push(day);
    if (e.getFlags() & flags.EREV) run.eve = day;
  }

  const days: HolidayDay[] = [];
  const starts: HolidayStart[] = [];
  for (const run of runs) {
    run.days.sort();
    // Every Jewish holiday begins the evening before its first day.
    const eve = run.eve ?? addDays(run.days[0], -1);
    const all = run.days.includes(eve) ? run.days : [eve, ...run.days];
    for (const day of all) {
      days.push({ set: 'jewish', name: run.name, day, beginsAtSundown: day === eve });
    }
    starts.push({ set: 'jewish', name: run.name, day: eve, beginsAtSundown: true });
  }
  return { days, starts };
}

function usHolidays(from: Day, to: Day): HolidayList {
  const lib = new Holidays('US');
  const days: HolidayDay[] = [];
  const starts: HolidayStart[] = [];
  for (let year = parts(from).year; year <= parts(to).year; year++) {
    for (const h of lib.getHolidays(year)) {
      if (h.type !== 'public' || h.name.includes('substitute')) continue;
      const day: Day = h.date.slice(0, 10);
      const name = h.name.replace(/’/g, "'");
      days.push({ set: 'us', name, day, beginsAtSundown: false });
      starts.push({ set: 'us', name, day, beginsAtSundown: false });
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
