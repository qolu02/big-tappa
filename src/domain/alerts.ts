import { Birthday, ageOn, nextBirthday } from './birthdays';
import { Clock, dueDay, nextStart, normalize, stateOf } from './clock';
import { Day, addDays, addMonths, atTime, diffDays, toDay } from './days';

export interface AlertSettings {
  /** Days before a birthday to alert; 0 means on the day. */
  birthdayLeads: number[];
  holidayAlerts: boolean;
  holidayLeads: number[];
  /** Days before a check's period ends to alert, for checks without alerts of their own. Empty: none. */
  checkLeads: number[];
  /** Time of day alerts fire. */
  hour: number;
  minute: number;
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  birthdayLeads: [0, 7],
  holidayAlerts: true,
  holidayLeads: [0],
  checkLeads: [],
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
  /** Days before the due day to alert; 0 means on the due day. Empty: no alerts. */
  alertLeads: number[];
}

/** A task that has a loop. */
export interface AlertTask {
  id: string;
  name: string;
  clock: Clock;
  /** Days before the due day to alert; 0 means on the due day. Empty: no alerts. */
  alertLeads: number[];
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
 * The alerts one loop should have now: the last day of the period they count back from, and how many days
 * before it each comes. Null when it should have none.
 */
function loopAlerts(stored: Clock, alertLeads: number[], now: Date): { due: Day; leads: number[] } | null {
  if (alertLeads.length === 0) return null;
  const state = stateOf(stored, now);
  if (state === 'overdue') return null; // no nagging while overdue
  let clock = normalize(stored, now);
  if (state === 'satisfied') {
    // Already checked in: the next alerts belong to the cycle that starts when this one ends.
    clock = { ...clock, cycleStart: nextStart(clock), satisfiedOn: null };
  }
  const due = dueDay(clock);
  const period = diffDays(clock.cycleStart, due) + 1;
  // Notice that is as long as the period itself, or longer, would come before the period had begun.
  return { due, leads: [...new Set(alertLeads)].filter((lead) => lead === 0 || lead < period) };
}

/**
 * Work out every alert that should be pending right now: those firing after
 * `now` and within the next 12 months, nearest first, capped under the limit.
 */
export function planAlerts(
  input: { people: AlertPerson[]; clocks: AlertClock[]; tasks?: AlertTask[]; holidays: AlertHoliday[]; settings: AlertSettings },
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

  const when = (lead: number) => (lead === 0 ? 'Today' : inDays(lead).replace(/^./, (l) => l.toUpperCase()));

  for (const c of clocks) {
    const planned = loopAlerts(c.clock, c.alertLeads, now);
    if (!planned) continue;
    for (const lead of planned.leads) add(`clock:${c.personId}:${planned.due}:${lead}`, planned.due, lead, `Check in with ${c.name}`, when(lead));
  }

  // A task's alert is its own name: there is no one to check in with.
  for (const task of input.tasks ?? []) {
    const planned = loopAlerts(task.clock, task.alertLeads, now);
    if (!planned) continue;
    for (const lead of planned.leads) add(`task:${task.id}:${planned.due}:${lead}`, planned.due, lead, task.name, when(lead));
  }

  out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  return out.slice(0, MAX_ALERTS);
}

/**
 * Where tapping an alert should take someone, read from the alert's key: a birthday or a check opens
 * that person's page, a task's loop opens the task, a holiday opens the calendar. Null for a key this app
 * did not make.
 */
export function alertTarget(key: string): { person: string } | { task: string } | 'calendar' | null {
  const [kind, id] = key.split(':');
  if ((kind === 'birthday' || kind === 'clock') && id) return { person: id };
  if (kind === 'task' && id) return { task: id };
  if (kind === 'holiday') return 'calendar';
  return null;
}
