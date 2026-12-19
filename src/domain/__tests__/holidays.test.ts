import { listHolidays } from '../holidays';

const both = { jewish: true, us: true };

describe('holidays', () => {
  test('Hanukkah 2026 spans its days and starts at sundown on 4 December', () => {
    const { days, starts } = listHolidays({ jewish: true, us: false }, '2026-12-01', '2026-12-31');
    const hanukkah = days.filter((d) => d.name === 'Hanukkah');
    expect(hanukkah.map((d) => d.day)).toEqual([
      '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08',
      '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12',
    ]);
    expect(hanukkah.filter((d) => d.beginsAtSundown).map((d) => d.day)).toEqual(['2026-12-04']);
    // One alert anchor for the whole holiday, on the eve.
    expect(starts.filter((s) => s.name === 'Hanukkah')).toEqual([
      { set: 'jewish', name: 'Hanukkah', day: '2026-12-04', lastDay: '2026-12-12', beginsAtSundown: true },
    ]);
  });

  test('Passover 2027 begins at sundown on the eve', () => {
    const { days, starts } = listHolidays({ jewish: true, us: false }, '2027-04-01', '2027-04-30');
    expect(starts.find((s) => s.name === 'Passover')?.day).toBe('2027-04-21');
    expect(days.filter((d) => d.name === 'Passover')).toHaveLength(9);
  });

  test('a holiday with no eve event still gets its eve marked', () => {
    const { days, starts } = listHolidays({ jewish: true, us: false }, '2027-01-01', '2027-01-31');
    expect(days.filter((d) => d.name === 'Tu BiShvat').map((d) => [d.day, d.beginsAtSundown])).toEqual([
      ['2027-01-22', true],
      ['2027-01-23', false],
    ]);
    expect(starts.find((s) => s.name === 'Tu BiShvat')?.day).toBe('2027-01-22');
  });

  test('US public holidays only, without observances or substitute days', () => {
    const { days } = listHolidays({ jewish: false, us: true }, '2027-01-01', '2027-12-31');
    const names = days.map((d) => d.name);
    expect(names).toContain('Thanksgiving Day');
    expect(names).toContain("New Year's Day");
    expect(names).not.toContain("Valentine's Day");
    expect(names.some((n) => n.includes('substitute'))).toBe(false);
    expect(days.find((d) => d.name === 'Independence Day')?.day).toBe('2027-07-04');
  });

  test('sets can be turned off and the range is respected', () => {
    expect(listHolidays({ jewish: false, us: false }, '2027-01-01', '2027-12-31').days).toHaveLength(0);
    const { days } = listHolidays(both, '2027-07-01', '2027-07-31');
    expect(days.every((d) => d.day >= '2027-07-01' && d.day <= '2027-07-31')).toBe(true);
  });
});

// What two established calendar libraries gave for every year from 2000 to 2075, recorded before this app
// stopped using them. Our own arithmetic has to agree with all of it, day for day and in the same order.
describe('holidays against the recorded calendars', () => {
  const recorded: Record<string, { days: string[]; starts: string[] }> = require('./fixtures/holidays-2000-2075.json');
  const write = (x: { set: string; name: string; day: string; beginsAtSundown: boolean }) =>
    `${x.set[0]}|${x.name}|${x.day.slice(5)}${x.beginsAtSundown ? '|eve' : ''}`;

  test.each(Object.keys(recorded))('%s', (year) => {
    const ours = listHolidays(both, `${year}-01-01`, `${year}-12-31`);
    expect(ours.days.map(write)).toEqual(recorded[year].days);
    expect(ours.starts.map(write)).toEqual(recorded[year].starts);
  });
});
