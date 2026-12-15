import { Day, Duration, addDuration, endOf, startOf, toDay } from './days';

export type ClockMode = 'stayGray' | 'instantReset';
export type ClockState = 'counting' | 'satisfied' | 'overdue';

/** What a clock looked like before its most recent check-in, for undo. */
export interface ClockSnapshot {
  cycleStart: Day;
  satisfiedOn: Day | null;
}

export interface Clock {
  duration: Duration;
  mode: ClockMode;
  /** First day of the current cycle. */
  cycleStart: Day;
  /** Day the user checked in this cycle (stay-gray mode only), else null. */
  satisfiedOn: Day | null;
  /** State before the most recent check-in; null when there is nothing to undo. */
  previous: ClockSnapshot | null;
}

/** How soon a second tap counts as "maybe a mistake" rather than a new check-in. */
export const UNDO_WINDOW_MS = 10_000;

export function dueDay(clock: Clock): Day {
  return addDuration(clock.cycleStart, clock.duration);
}

/**
 * Bring a stored clock up to date. A satisfied clock whose due day has passed
 * starts a new cycle at that due day. Only one cycle is rolled forward, so a
 * clock left alone for longer than a further cycle shows as overdue.
 */
export function normalize(clock: Clock, now: Date): Clock {
  const due = dueDay(clock);
  if (clock.satisfiedOn !== null && toDay(now) > due) {
    return { ...clock, cycleStart: due, satisfiedOn: null, previous: null };
  }
  return clock;
}

export function stateOf(clock: Clock, now: Date): ClockState {
  const c = normalize(clock, now);
  if (c.satisfiedOn !== null) return 'satisfied';
  return toDay(now) > dueDay(c) ? 'overdue' : 'counting';
}

/** Apply a check-in tap. The state before it is kept so it can be undone. */
export function checkIn(clock: Clock, now: Date): Clock {
  const c = normalize(clock, now);
  const today = toDay(now);
  const previous: ClockSnapshot = { cycleStart: c.cycleStart, satisfiedOn: c.satisfiedOn };
  const state = stateOf(c, now);

  if (state === 'satisfied') return { ...c, satisfiedOn: null, previous };
  if (state === 'overdue') return { ...c, cycleStart: today, satisfiedOn: null, previous };
  if (c.mode === 'stayGray') return { ...c, satisfiedOn: today, previous };
  return { ...c, cycleStart: today, satisfiedOn: null, previous };
}

export function canUndo(clock: Clock): boolean {
  return clock.previous !== null;
}

/** Restore the state from before the most recent check-in. */
export function undo(clock: Clock): Clock {
  if (!clock.previous) return clock;
  return { ...clock, ...clock.previous, previous: null };
}

/** What the screen remembers about the last tap on one clock (not stored). */
export interface TapMemory {
  /** When the last check-in tap happened, in ms. */
  checkedInAt: number | null;
  /** True right after an undo: the next tap is intentional, no prompt. */
  afterUndo: boolean;
}

export const NO_TAPS: TapMemory = { checkedInAt: null, afterUndo: false };

/**
 * Decide what a tap means. A second tap shortly after a check-in offers undo
 * instead of acting. That happens once: after an undo, the next tap is taken
 * as intentional.
 */
export function tapIntent(memory: TapMemory, nowMs: number): 'checkIn' | 'offerUndo' {
  if (memory.afterUndo || memory.checkedInAt === null) return 'checkIn';
  return nowMs - memory.checkedInAt < UNDO_WINDOW_MS ? 'offerUndo' : 'checkIn';
}

/** Share of the cycle still remaining, from 1 (just started) down to 0 (due day over). */
export function fractionRemaining(clock: Clock, now: Date): number {
  const c = normalize(clock, now);
  const start = startOf(c.cycleStart).getTime();
  const end = endOf(dueDay(c)).getTime();
  const f = (end - now.getTime()) / (end - start);
  return Math.max(0, Math.min(1, f));
}

/** Ring color: green when full, through yellow, to red when empty. Gray when satisfied. */
export function ringColor(state: ClockState, fraction: number): string {
  if (state === 'satisfied') return '#9aa0a6';
  if (state === 'overdue') return 'hsl(0, 78%, 48%)';
  return `hsl(${Math.round(120 * fraction)}, 70%, 42%)`;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/**
 * One-unit time label. "11 days" or "8 hours" until the due day ends;
 * "+3 days" or "+5 hours" once overdue.
 */
export function timeLabel(clock: Clock, now: Date): string {
  const c = normalize(clock, now);
  const delta = endOf(dueDay(c)).getTime() - now.getTime();
  if (delta > 0) {
    if (delta >= DAY) return plural(Math.floor(delta / DAY), 'day');
    return plural(Math.max(1, Math.ceil(delta / HOUR)), 'hour');
  }
  const over = -delta;
  if (over >= DAY) return `+${plural(Math.floor(over / DAY), 'day')}`;
  return `+${plural(Math.max(1, Math.floor(over / HOUR)), 'hour')}`;
}

const ORDER: Record<ClockState, number> = { overdue: 0, counting: 1, satisfied: 2 };

/**
 * Most urgent first: overdue (longest overdue on top), then counting (soonest
 * due first), then satisfied (soonest reset first). Ties keep their name order.
 */
export function sortByUrgency<T extends { clock: Clock; name: string }>(items: T[], now: Date): T[] {
  return [...items].sort((a, b) => {
    const sa = ORDER[stateOf(a.clock, now)];
    const sb = ORDER[stateOf(b.clock, now)];
    if (sa !== sb) return sa - sb;
    const da = dueDay(normalize(a.clock, now));
    const db = dueDay(normalize(b.clock, now));
    if (da !== db) return da < db ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}
