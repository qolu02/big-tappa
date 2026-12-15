import { Birthday, ageOn, nextBirthday } from './birthdays';
import { Clock, dueDay, normalize, stateOf } from './clock';
import { Day, addDays, addMonths, atTime, toDay } from './days';

export interface AlertSettings {
  /** Days before a birthday to alert; 0 means on the day. */
  birthdayLeads: number[];
  holidayAlerts: boolean;
  holidayLeads: number[];
  /** Time of day alerts fire. */
  hour: number;
  minute: number;
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  birthdayLeads: [0, 7],
  holidayAlerts: true,
  holidayLeads: [0],
  hour: 9,
  minute: 0,
};

export interface AlertPerson {
  id: string;
  name: string;
  birthday: Birthday | null;
}

export interface AlertClock {
  personId: string;
  name: string;
  clock: Clock;
  alertEnabled: boolean;
  /** Days before the due day; 0 means on the due day. */
  alertLeadDays: number;
}

export interface AlertHoliday {
  name: string;
  /** The day the alert counts back from. */
  day: Day;
  /** True when the holiday begins at sundown on that day. */
  beginsAtSundown: boolean;
}

export interface PlannedAlert {
  key: string;
  fireAt: Date;
  title: string;
  body: string;
}

/** Android caps pending alarms per app at roughly 500; stay well under it. */
export const MAX_ALERTS = 400;
export const WINDOW_MONTHS = 12;

const inDays = (n: number) => (n === 1 ? 'tomorrow' : `in ${n} days`);

/**
 * Work out every alert that should be pending right now: those firing after
 * `now` and within the next 12 months, nearest first, capped under the limit.
 */
export function planAlerts(
  input: { people: AlertPerson[]; clocks: AlertClock[]; holidays: AlertHoliday[]; settings: AlertSettings },
  now: Date,
): PlannedAlert[] {
  const { people, clocks, holidays, settings } = input;
  const today = toDay(now);
  const horizon = addMonths(today, WINDOW_MONTHS);
  const out: PlannedAlert[] = [];

  const add = (key: string, eventDay: Day, lead: number, title: string, body: string) => {
    const fireAt = atTime(addDays(eventDay, -lead), settings.hour, settings.minute);
    if (fireAt.getTime() > now.getTime() && toDay(fireAt) <= horizon) out.push({ key, fireAt, title, body });
  };

  for (const p of people) {
    if (!p.birthday) continue;
    for (const lead of new Set(settings.birthdayLeads)) {
      // The alert for the nearest birthday may already have fired; look one year on as well.
      const first = nextBirthday(p.birthday, today);
      for (const occurrence of [first, nextBirthday(p.birthday, addDays(first, 1))]) {
        const age = ageOn(p.birthday, occurrence);
        const turning = age !== null && age > 0 ? ` (turning ${age})` : '';
        add(
          `birthday:${p.id}:${occurrence}:${lead}`,
          occurrence,
          lead,
          lead === 0 ? `${p.name}'s birthday is today` : `${p.name}'s birthday is ${inDays(lead)}`,
          `Birthday${turning}`,
        );
      }
    }
  }

  if (settings.holidayAlerts) {
    for (const h of holidays) {
      for (const lead of new Set(settings.holidayLeads)) {
        const when = h.beginsAtSundown
          ? lead === 0 ? 'begins at sundown today' : `begins at sundown ${inDays(lead)}`
          : lead === 0 ? 'is today' : `is ${inDays(lead)}`;
        add(`holiday:${h.name}:${h.day}:${lead}`, h.day, lead, `${h.name} ${when}`, 'Holiday');
      }
    }
  }

  for (const c of clocks) {
    if (!c.alertEnabled) continue;
    const state = stateOf(c.clock, now);
    if (state === 'overdue') continue; // one alert per cycle, no nagging while overdue
    let clock = normalize(c.clock, now);
    if (state === 'satisfied') {
      // Already checked in: the next alert belongs to the cycle that starts when this one ends.
      clock = { ...clock, cycleStart: dueDay(clock), satisfiedOn: null };
    }
    const due = dueDay(clock);
    add(
      `clock:${c.personId}:${due}`,
      due,
      c.alertLeadDays,
      `Check in with ${c.name}`,
      c.alertLeadDays === 0 ? 'Due today' : `Due ${inDays(c.alertLeadDays)}`,
    );
  }

  out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  return out.slice(0, MAX_ALERTS);
}
