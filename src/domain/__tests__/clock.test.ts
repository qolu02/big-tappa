import {
  Clock,
  NO_TAPS,
  UNDO_WINDOW_MS,
  canUndo,
  checkIn,
  dueDay,
  fractionRemaining,
  keepRestart,
  normalize,
  sortByUrgency,
  stateOf,
  tapIntent,
  timeLabel,
  undo,
} from '../clock';
import { addDays, addMonths, diffDays } from '../days';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

const clock = (over: Partial<Clock> = {}): Clock => ({
  duration: { amount: 3, unit: 'weeks' },
  mode: 'stayGray',
  cycleStart: '2026-01-01',
  satisfiedOn: null,
  previous: null,
  ...over,
});

describe('days', () => {
  test('month addition clamps to the end of the month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
  });
  test('day addition and difference cross month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(diffDays('2026-12-30', '2027-01-02')).toBe(3);
  });
});

describe('clock state', () => {
  test('the due day is the last day of the period', () => {
    expect(dueDay(clock())).toBe('2026-01-21');
    expect(dueDay(clock({ duration: { amount: 1, unit: 'days' }, cycleStart: '2026-01-15' }))).toBe('2026-01-15');
    expect(dueDay(clock({ duration: { amount: 1, unit: 'months' }, cycleStart: '2026-01-15' }))).toBe('2026-02-14');
  });

  test('counting through the end of the due day, overdue from the next midnight', () => {
    expect(stateOf(clock(), at(2026, 1, 10))).toBe('counting');
    expect(stateOf(clock(), at(2026, 1, 21, 23, 59))).toBe('counting');
    expect(stateOf(clock(), at(2026, 1, 22, 0, 0))).toBe('overdue');
  });

  test('stay-gray: a tap satisfies, and it stays gray through the due day', () => {
    const c = checkIn(clock(), at(2026, 1, 5));
    expect(c.satisfiedOn).toBe('2026-01-05');
    expect(c.cycleStart).toBe('2026-01-01');
    expect(stateOf(c, at(2026, 1, 21, 23))).toBe('satisfied');
  });

  test('stay-gray: a satisfied clock starts a new cycle the day after its due day', () => {
    const c = checkIn(clock(), at(2026, 1, 5));
    const later = normalize(c, at(2026, 1, 22));
    expect(later.cycleStart).toBe('2026-01-22');
    expect(later.satisfiedOn).toBeNull();
    expect(stateOf(c, at(2026, 1, 22))).toBe('counting');
  });

  test('only one cycle rolls forward: long neglect shows overdue', () => {
    const c = checkIn(clock(), at(2026, 1, 5));
    expect(stateOf(c, at(2026, 3, 1))).toBe('overdue');
  });

  test('stay-gray: tapping a satisfied clock toggles it back', () => {
    const c = checkIn(checkIn(clock(), at(2026, 1, 5)), at(2026, 1, 6));
    expect(c.satisfiedOn).toBeNull();
    expect(stateOf(c, at(2026, 1, 6))).toBe('counting');
  });

  test('instant-reset: a tap starts a new cycle today', () => {
    const c = checkIn(clock({ mode: 'instantReset' }), at(2026, 1, 5));
    expect(c.cycleStart).toBe('2026-01-05');
    expect(stateOf(c, at(2026, 1, 5))).toBe('counting');
  });

  test('tapping an overdue clock starts a fresh countdown in either mode', () => {
    for (const mode of ['stayGray', 'instantReset'] as const) {
      const c = checkIn(clock({ mode }), at(2026, 2, 10));
      expect(c.cycleStart).toBe('2026-02-10');
      expect(stateOf(c, at(2026, 2, 10))).toBe('counting');
    }
  });
});

describe('undo', () => {
  test('undo restores exactly what was there before the check-in', () => {
    const overdue = clock();
    const tapped = checkIn(overdue, at(2026, 2, 10));
    expect(canUndo(tapped)).toBe(true);
    const back = undo(tapped);
    expect(back).toEqual(overdue);
    expect(stateOf(back, at(2026, 2, 10))).toBe('overdue');
    expect(canUndo(back)).toBe(false);
  });

  test('a second tap soon after a check-in offers undo; a later one checks in', () => {
    const memory = { checkedInAt: 1_000, afterUndo: false };
    expect(tapIntent(NO_TAPS, 1_000)).toBe('checkIn');
    expect(tapIntent(memory, 1_000 + UNDO_WINDOW_MS - 1)).toBe('offerUndo');
    expect(tapIntent(memory, 1_000 + UNDO_WINDOW_MS)).toBe('checkIn');
  });

  test('after an undo the next tap is intentional', () => {
    expect(tapIntent({ checkedInAt: 1_000, afterUndo: true }, 1_500)).toBe('checkIn');
  });

  test('undo is gone once the cycle rolls over', () => {
    const c = checkIn(clock(), at(2026, 1, 5));
    expect(canUndo(normalize(c, at(2026, 1, 23)))).toBe(false);
  });
});

describe('a restart that waited for undo', () => {
  it('keeps settings changed while it waited, and the restart itself', () => {
    const before = clock({ mode: 'instantReset', cycleStart: '2026-01-01' });
    const restarted = checkIn(before, at(2026, 1, 10));
    const edited = { ...before, duration: { amount: 1, unit: 'months' as const }, mode: 'stayGray' as const };
    const saved = keepRestart(edited, restarted);
    expect(saved.duration).toEqual({ amount: 1, unit: 'months' });
    expect(saved.mode).toBe('stayGray');
    expect(saved.cycleStart).toBe(restarted.cycleStart);
    expect(saved.previous).toEqual(restarted.previous);
  });
});

describe('ring and label', () => {
  test('fraction runs from 1 at cycle start to 0 when the due day ends', () => {
    expect(fractionRemaining(clock(), at(2026, 1, 1, 0, 0))).toBe(1);
    expect(fractionRemaining(clock(), at(2026, 1, 22, 0, 0))).toBe(0);
    expect(fractionRemaining(clock(), at(2026, 3, 1))).toBe(0);
    expect(fractionRemaining(clock(), at(2026, 1, 11, 12, 0))).toBeCloseTo(0.5, 5);
    // One day, with five hours of it left.
    expect(fractionRemaining(clock({ duration: { amount: 1, unit: 'days' } }), at(2026, 1, 1, 19, 0))).toBeCloseTo(5 / 24, 5);
  });

  test('label uses one unit', () => {
    expect(timeLabel(clock(), at(2026, 1, 10, 12))).toBe('11 days');
    expect(timeLabel(clock(), at(2026, 1, 20, 12))).toBe('1 day');
    expect(timeLabel(clock(), at(2026, 1, 21, 16))).toBe('8 hours');
    expect(timeLabel(clock(), at(2026, 1, 21, 23, 30))).toBe('1 hour');
  });

  test('overdue label has a plus sign', () => {
    expect(timeLabel(clock(), at(2026, 1, 22, 5))).toBe('+5 hours');
    expect(timeLabel(clock(), at(2026, 1, 22, 0, 10))).toBe('+1 hour');
    expect(timeLabel(clock(), at(2026, 1, 25, 3))).toBe('+3 days');
  });
});

describe('sorting', () => {
  test('overdue first (longest on top), then soonest due, satisfied last', () => {
    const now = at(2026, 1, 25);
    const items = [
      { name: 'Satisfied', clock: checkIn(clock({ cycleStart: '2026-01-20' }), at(2026, 1, 21)) },
      { name: 'DueLater', clock: clock({ cycleStart: '2026-01-24' }) },
      { name: 'OverdueRecent', clock: clock({ cycleStart: '2026-01-02' }) },
      { name: 'DueSoon', clock: clock({ cycleStart: '2026-01-10' }) },
      { name: 'OverdueLong', clock: clock({ cycleStart: '2025-12-01' }) },
    ];
    expect(sortByUrgency(items, now).map((i) => i.name)).toEqual([
      'OverdueLong',
      'OverdueRecent',
      'DueSoon',
      'DueLater',
      'Satisfied',
    ]);
  });
});
