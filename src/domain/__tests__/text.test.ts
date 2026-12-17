import { formatTime, leadLabel, ordinal, parseCount, parseTime, splitLead } from '../text';

describe('ordinal', () => {
  it('adds the right ending', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '30th', '31st',
    ]);
  });
});

describe('time of day', () => {
  it('writes minutes as a time', () => {
    expect(formatTime(540)).toBe('9:00 AM');
    expect(formatTime(0)).toBe('12:00 AM');
    expect(formatTime(12 * 60 + 5)).toBe('12:05 PM');
    expect(formatTime(21 * 60 + 15)).toBe('9:15 PM');
  });

  it('reads what people type', () => {
    expect(parseTime('9')).toBe(540);
    expect(parseTime('9am')).toBe(540);
    expect(parseTime('9:30 PM')).toBe(21 * 60 + 30);
    expect(parseTime('930')).toBe(570);
    expect(parseTime('21:15')).toBe(21 * 60 + 15);
    expect(parseTime('12 am')).toBe(0);
    expect(parseTime('12pm')).toBe(720);
    expect(parseTime('7.45 a.m.')).toBe(465);
  });

  it('reads its own writing back', () => {
    for (const minutes of [0, 5, 540, 720, 1439]) expect(parseTime(formatTime(minutes))).toBe(minutes);
  });

  it('rejects what is not a time', () => {
    for (const bad of ['', 'noon', '25', '9:75', '13pm', '0am', '9:3']) expect(parseTime(bad)).toBeNull();
  });
});

describe('lead times', () => {
  it('names them', () => {
    expect([0, 1, 3, 7, 14, 10, 30].map(leadLabel)).toEqual([
      'On the day', '1 day before', '3 days before', '1 week before', '2 weeks before', '10 days before', '1 month before',
    ]);
  });
  it('splits them into the largest whole unit', () => {
    expect(splitLead(0)).toEqual({ amount: 0, unit: 'days' });
    expect(splitLead(21)).toEqual({ amount: 3, unit: 'weeks' });
    expect(splitLead(90)).toEqual({ amount: 3, unit: 'months' });
    expect(splitLead(10)).toEqual({ amount: 10, unit: 'days' });
  });
  it('reads a count', () => {
    expect(parseCount('10')).toBe(10);
    expect(parseCount(' 3 days')).toBe(3);
    expect(parseCount('soon')).toBeNull();
  });
});

test('a short name fits one line and a long one does not', () => {
  const { fitsOneLine } = require('../text');
  expect(fitsOneLine('Priya Nair', 12.5, 80)).toBe(true);
  expect(fitsOneLine('Bartholomew Featherstonehaugh', 12.5, 80)).toBe(false);
});

test('a clock time beside an AM/PM switch', () => {
  const { formatClock, parseClock } = require('../text');
  expect(formatClock(540)).toBe('9:00');
  expect(formatClock(13 * 60 + 5)).toBe('1:05');
  expect(formatClock(0)).toBe('12:00');
  expect(parseClock('9', false)).toBe(9 * 60);
  expect(parseClock('9:30', true)).toBe(21 * 60 + 30);
  expect(parseClock('12', false)).toBe(0);
  expect(parseClock('12', true)).toBe(12 * 60);
  expect(parseClock('9pm', false)).toBe(21 * 60);
  expect(parseClock('7 am', true)).toBe(7 * 60);
  expect(parseClock('21:15', false)).toBe(21 * 60 + 15);
  expect(parseClock('nope', true)).toBeNull();
});
