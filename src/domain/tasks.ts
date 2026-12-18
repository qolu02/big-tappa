import { z } from 'zod';
import { type Clock, dueDay, nextStart, normalize, sortByUrgency, stateOf, timeLabel } from './clock';
import { parts } from './days';

/** The longest a task's name can be. */
export const NAME_MAX = 60;

/** Whether what was typed can be a task's name: something, and not too long. */
export const isTaskName = (text: string): boolean => z.string().trim().min(1).max(NAME_MAX).safeParse(text).success;

/** What the Tasks list needs to know about a task to put it in its place. */
export interface ListedTask {
  name: string;
  /** When it was added, in ms. */
  createdAt: number;
  /** When a task without a loop was ticked off, in ms; null while it is still to do. */
  doneAt: number | null;
  /** Its loop, when it has one. A task with a loop is never finished, so `doneAt` is ignored for it. */
  clock: Clock | null;
}

/**
 * The Tasks list, top to bottom: tasks with a loop, most urgent first; then the ones still to do, in the
 * order they were added; then the ones ticked off, the latest on top.
 */
export function orderTasks<T extends ListedTask>(tasks: T[], now: Date): { loops: T[]; todo: T[]; done: T[] } {
  const loops = sortByUrgency(
    tasks.filter((t): t is T & { clock: Clock } => t.clock !== null),
    now,
  );
  const plain = tasks.filter((t) => t.clock === null);
  return {
    loops,
    todo: plain.filter((t) => t.doneAt === null).sort((a, b) => a.createdAt - b.createdAt),
    done: plain.filter((t) => t.doneAt !== null).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)),
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const UNITS = { days: 'day', weeks: 'week', months: 'month' } as const;

/**
 * A loop in words. `headline` is where it stands ("3 days left", "2 days past", "Done"); `detail` is its
 * period and the day that matters next ("Every week · until Dec 29").
 */
export function loopWords(stored: Clock, now: Date): { headline: string; detail: string } {
  // As it stands now: a loop done in a period that has since ended has started again, whether or not that
  // has been saved yet.
  const clock = normalize(stored, now);
  const state = stateOf(clock, now);
  const { amount, unit } = clock.duration;
  const every = amount === 1 ? `Every ${UNITS[unit]}` : `Every ${amount} ${UNITS[unit]}s`;
  // Counting: the last day of the period. Done: the day the next one starts.
  const end = parts(state === 'satisfied' ? nextStart(clock) : dueDay(clock));
  const date = `${MONTHS[end.month - 1]} ${end.day}`;
  const label = timeLabel(clock, now);
  if (state === 'satisfied') return { headline: 'Done', detail: `${every} · restarts ${date}` };
  if (state === 'overdue') return { headline: `${label.replace('+', '')} past`, detail: every };
  return { headline: `${label} left`, detail: `${every} · until ${date}` };
}
