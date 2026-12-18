import { DEFAULT_ALERT_SETTINGS, MAX_ALERTS, planAlerts } from '../alerts';
import { ageOn, birthdayInYear, nextBirthday } from '../birthdays';
import { Clock } from '../clock';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);
const empty = { people: [], clocks: [], holidays: [], settings: DEFAULT_ALERT_SETTINGS };

describe('birthdays', () => {
  test('next birthday is this year if still ahead, otherwise next year', () => {
    const b = { month: 3, day: 10, year: null };
    expect(nextBirthday(b, '2026-03-10')).toBe('2026-03-10');
    expect(nextBirthday(b, '2026-03-11')).toBe('2027-03-10');
  });
  test('29 February is observed on 28 February in non-leap years', () => {
    const b = { month: 2, day: 29, year: 2000 };
    expect(birthdayInYear(b, 2027)).toBe('2027-02-28');
    expect(birthdayInYear(b, 2028)).toBe('2028-02-29');
  });
  test('age needs a birth year', () => {
    expect(ageOn({ month: 5, day: 1, year: 1996 }, '2026-05-01')).toBe(30);
    expect(ageOn({ month: 5, day: 1, year: null }, '2026-05-01')).toBeNull();
  });
});

describe('planAlerts', () => {
  test('a birthday gets one alert per lead time, at the alert time', () => {
    const alerts = planAlerts(
      { ...empty, people: [{ id: 'p1', name: 'Ana', birthday: { month: 3, day: 10, year: 1996 } }] },
      at(2026, 1, 1),
    );
    const firstTwo = alerts.slice(0, 2);
    expect(firstTwo.map((a) => a.fireAt)).toEqual([at(2026, 3, 3, 9), at(2026, 3, 10, 9)]);
    expect(firstTwo[0].title).toBe("Ana's birthday is in 7 days");
    expect(firstTwo[1].title).toBe("Ana's birthday is today");
    expect(firstTwo[1].body).toBe('Birthday (turning 30)');
  });

  test('alerts already in the past are skipped and next year is planned instead', () => {
    const alerts = planAlerts(
      { ...empty, people: [{ id: 'p1', name: 'Ana', birthday: { month: 3, day: 10, year: null } }] },
      at(2026, 3, 5),
    );
    // The 7-days-before alert for 2026 has passed; the on-the-day one has not.
    expect(alerts.map((a) => a.fireAt)).toEqual([at(2026, 3, 10, 9), at(2027, 3, 3, 9)]);
  });

  test('nothing beyond twelve months is planned', () => {
    const alerts = planAlerts(
      { ...empty, people: [{ id: 'p1', name: 'Ana', birthday: { month: 3, day: 10, year: null } }] },
      at(2026, 3, 10, 10),
    );
    expect(alerts.map((a) => a.fireAt)).toEqual([at(2027, 3, 3, 9), at(2027, 3, 10, 9)]);
  });

  test('holiday alerts follow the setting and note sundown starts', () => {
    const holidays = [{ name: 'Hanukkah', day: '2026-12-04', beginsAtSundown: true }];
    const on = planAlerts({ ...empty, holidays }, at(2026, 11, 1));
    expect(on).toHaveLength(1);
    expect(on[0].title).toBe('Hanukkah begins at sundown today');
    expect(on[0].fireAt).toEqual(at(2026, 12, 4, 9));
    const off = planAlerts(
      { ...empty, holidays, settings: { ...DEFAULT_ALERT_SETTINGS, holidayAlerts: false } },
      at(2026, 11, 1),
    );
    expect(off).toHaveLength(0);
  });

  const clock = (over: Partial<Clock> = {}): Clock => ({
    duration: { amount: 3, unit: 'weeks' },
    mode: 'stayGray',
    cycleStart: '2026-01-01',
    satisfiedOn: null,
    previous: null,
    ...over,
  });
  const withClock = (c: Clock, alertLeads: number[] = [0]) => ({
    ...empty,
    clocks: [{ personId: 'p1', name: 'Ana', clock: c, alertLeads }],
  });

  test('clocks are silent unless the alert is turned on', () => {
    expect(planAlerts(withClock(clock(), []), at(2026, 1, 2))).toHaveLength(0);
  });

  test('a clock alerts on its due day, or earlier with a lead time', () => {
    expect(planAlerts(withClock(clock()), at(2026, 1, 2))[0].fireAt).toEqual(at(2026, 1, 21, 9));
    const early = planAlerts(withClock(clock(), [2]), at(2026, 1, 2))[0];
    expect(early.fireAt).toEqual(at(2026, 1, 19, 9));
    expect(early.body).toBe('In 2 days');
  });

  test('a clock can alert several times, but never with notice as long as its period', () => {
    const fires = planAlerts(withClock(clock(), [0, 7, 21, 30]), at(2026, 1, 2)).map((a) => a.fireAt);
    expect(fires).toEqual([at(2026, 1, 14, 9), at(2026, 1, 21, 9)]);
  });

  test('an overdue clock does not nag', () => {
    expect(planAlerts(withClock(clock()), at(2026, 2, 10))).toHaveLength(0);
  });

  test('a satisfied clock alerts for the cycle after this one', () => {
    const alerts = planAlerts(withClock(clock({ satisfiedOn: '2026-01-05' })), at(2026, 1, 6));
    expect(alerts[0].fireAt).toEqual(at(2026, 2, 11, 9));
  });

  test('the plan is nearest-first and capped under the alarm limit', () => {
    const people = Array.from({ length: 300 }, (_, i) => ({
      id: `p${i}`,
      name: `P${i}`,
      birthday: { month: (i % 12) + 1, day: (i % 28) + 1, year: null },
    }));
    const alerts = planAlerts({ ...empty, people }, at(2026, 1, 1));
    expect(alerts).toHaveLength(MAX_ALERTS);
    for (let i = 1; i < alerts.length; i++) {
      expect(alerts[i].fireAt.getTime()).toBeGreaterThanOrEqual(alerts[i - 1].fireAt.getTime());
    }
  });
});

test('an alert\'s key says where a tap on it leads', () => {
  const { alertTarget } = require('../alerts');
  expect(alertTarget('birthday:abc-1:2026-12-19:0')).toEqual({ person: 'abc-1' });
  expect(alertTarget('clock:abc-1:2026-12-19:3')).toEqual({ person: 'abc-1' });
  expect(alertTarget('holiday:Purim:2027-03-23:0')).toBe('calendar');
  expect(alertTarget('something else')).toBeNull();
});

describe('alerts for a task with a loop', () => {
  const weekly: Clock = { duration: { amount: 1, unit: 'weeks' }, mode: 'stayGray', cycleStart: '2026-12-15', satisfiedOn: null, previous: null };
  const gym = { id: 't1', name: 'Go to the gym', clock: weekly, alertLeads: [0, 1] };

  test('it is named for the task, and counts back from the last day of the period', () => {
    const alerts = planAlerts({ ...empty, tasks: [gym] }, at(2026, 12, 17));
    expect(alerts.map((a) => [a.key, a.title, a.body, a.fireAt])).toEqual([
      ['task:t1:2026-12-21:1', 'Go to the gym', 'Tomorrow', at(2026, 12, 20, 9)],
      ['task:t1:2026-12-21:0', 'Go to the gym', 'Today', at(2026, 12, 21, 9)],
    ]);
  });

  test('none while it is past its last day, and none without alert times', () => {
    expect(planAlerts({ ...empty, tasks: [gym] }, at(2026, 12, 25))).toEqual([]);
    expect(planAlerts({ ...empty, tasks: [{ ...gym, alertLeads: [] }] }, at(2026, 12, 17))).toEqual([]);
  });

  test('once done for the period, the alerts are for the next one', () => {
    const alerts = planAlerts({ ...empty, tasks: [{ ...gym, clock: { ...weekly, satisfiedOn: '2026-12-16' }, alertLeads: [0] }] }, at(2026, 12, 17));
    expect(alerts.map((a) => a.key)).toEqual(['task:t1:2026-12-28:0']);
  });

  test('a tap on one opens the task', () => {
    const { alertTarget } = require('../alerts');
    expect(alertTarget('task:t1:2026-12-21:0')).toEqual({ task: 't1' });
  });
});
