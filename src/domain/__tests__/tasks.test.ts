import type { Clock } from '../clock';
import { NAME_MAX, isTaskName, loopWords, orderTasks } from '../tasks';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const weekly = (cycleStart: string, satisfiedOn: string | null = null): Clock => ({
  duration: { amount: 1, unit: 'weeks' },
  mode: 'stayGray',
  cycleStart,
  satisfiedOn,
  previous: null,
});
const task = (name: string, over: { createdAt?: number; doneAt?: number | null; clock?: Clock | null } = {}) => ({
  name,
  createdAt: over.createdAt ?? 0,
  doneAt: over.doneAt ?? null,
  clock: over.clock ?? null,
});

describe('a task name', () => {
  test('needs something in it', () => {
    expect(isTaskName('Go to the gym')).toBe(true);
    expect(isTaskName('')).toBe(false);
    expect(isTaskName('   ')).toBe(false);
  });
  test('cannot run past the longest allowed', () => {
    expect(isTaskName('a'.repeat(NAME_MAX))).toBe(true);
    expect(isTaskName('a'.repeat(NAME_MAX + 1))).toBe(false);
  });
});

describe('the order of the Tasks list', () => {
  const now = at(2026, 12, 17);

  test('loops come first, the most urgent on top', () => {
    const { loops } = orderTasks(
      [
        task('Later', { clock: weekly('2026-12-16') }),
        task('Past', { clock: weekly('2026-12-01') }),
        task('Sooner', { clock: weekly('2026-12-12') }),
        task('Resting', { clock: weekly('2026-12-15', '2026-12-16') }),
      ],
      now,
    );
    expect(loops.map((t) => t.name)).toEqual(['Past', 'Sooner', 'Later', 'Resting']);
  });

  test('things still to do keep the order they were added in', () => {
    const { todo } = orderTasks([task('Second', { createdAt: 2 }), task('First', { createdAt: 1 }), task('Third', { createdAt: 3 })], now);
    expect(todo.map((t) => t.name)).toEqual(['First', 'Second', 'Third']);
  });

  test('ticked-off ones are apart, the latest on top', () => {
    const { todo, done } = orderTasks([task('Old', { doneAt: 10 }), task('Open'), task('New', { doneAt: 20 })], now);
    expect(todo.map((t) => t.name)).toEqual(['Open']);
    expect(done.map((t) => t.name)).toEqual(['New', 'Old']);
  });

  test('a task with a loop is never among the finished, whatever it was before', () => {
    const { loops, done } = orderTasks([task('Gym', { doneAt: 5, clock: weekly('2026-12-16') })], now);
    expect(loops.map((t) => t.name)).toEqual(['Gym']);
    expect(done).toEqual([]);
  });
});

describe('a loop in words', () => {
  test('counting: the time left and the last day', () => {
    expect(loopWords(weekly('2026-12-15'), at(2026, 12, 17))).toEqual({ headline: '4 days left', detail: 'Every week · until Dec 21' });
  });
  test('done for this period: when it starts again', () => {
    expect(loopWords(weekly('2026-12-15', '2026-12-16'), at(2026, 12, 17))).toEqual({ headline: 'Done', detail: 'Every week · restarts Dec 22' });
  });
  test('done in a period that has since ended: the new period, not the old dates', () => {
    expect(loopWords(weekly('2026-12-08', '2026-12-09'), at(2026, 12, 16))).toEqual({ headline: '5 days left', detail: 'Every week · until Dec 21' });
  });
  test('past its last day', () => {
    expect(loopWords(weekly('2026-12-01'), at(2026, 12, 10))).toEqual({ headline: '2 days past', detail: 'Every week' });
  });
  test('a period of several units is counted out', () => {
    const clock: Clock = { ...weekly('2026-12-15'), duration: { amount: 2, unit: 'months' } };
    expect(loopWords(clock, at(2026, 12, 17)).detail).toBe('Every 2 months · until Feb 14');
  });
});
