import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { type ClockRow, getClock, saveClock } from '../db/repo';
import { changed } from '../db/store';
import { type TaskLoopRow, getTaskLoop, saveTaskLoop } from '../db/tasks';
import { type Clock, canUndo, checkIn, keepRestart, stateOf, undo } from '../domain/clock';

/** How long a restart waits, showing its undo, before it is taken as meant. */
export const HOLD_MS = 8000;
/** How long after that the person's page still offers to undo it. */
export const REMEMBER_MS = 60_000;
/** Long enough for the list to reload after a save. */
const RELOAD_MS = 1500;

/** A loop that can be tapped: a person's, or a task's. */
type LoopRow = ClockRow | TaskLoopRow;
/** Whose loop it is. */
type Owner = { personId: string } | { taskId: string };

/** What a task's loop goes by here. A person's loop goes by the person's id, which never looks like this. */
export const taskKey = (taskId: string) => `task:${taskId}`;
const keyOf = (owner: Owner) => ('taskId' in owner ? taskKey(owner.taskId) : owner.personId);
const load = (db: SQLiteDatabase, owner: Owner): Promise<LoopRow | null> =>
  'taskId' in owner ? getTaskLoop(db, owner.taskId) : getClock(db, owner.personId);
const store = (db: SQLiteDatabase, row: LoopRow, clock: Clock) =>
  'taskId' in row ? saveTaskLoop(db, row.taskId, clock, row) : saveClock(db, row.personId, clock, row);

/** When each person's last restart went through, for the undo on their page. Kept only while the app is open. */
const restartedAt = new Map<string, number>();

/**
 * Restarts being held, by person. Shared by every screen, so a hold begun on the list is the same hold on the
 * person's page, and it runs out on its own whichever screen is showing.
 */
const holds = new Map<string, { timer: ReturnType<typeof setTimeout>; clock: Clock; db: SQLiteDatabase; owner: Owner }>();
/** Checks as just changed by a tap, used in place of the stored ones until the stored ones catch up. */
const ahead = new Map<string, { clock: Clock; mark: object }>();
let seen = { held: [] as string[], ahead: {} as Record<string, Clock> };
const watchers = new Set<() => void>();
/** One redraw for everything that changed together: a hold ending and the check's new state arrive as one. */
function tell() {
  seen = { held: [...holds.keys()], ahead: Object.fromEntries([...ahead, ...holds].map(([id, a]) => [id, a.clock])) };
  for (const watcher of watchers) watcher();
}
function watch(watcher: () => void) {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}
/** Show a check as changed now, save it, and let go of the early copy once the reload has had time to land. */
async function saveAhead(db: SQLiteDatabase, row: LoopRow, next: Clock) {
  const key = keyOf(row);
  const mark = {};
  ahead.set(key, { clock: next, mark });
  holds.delete(key);
  tell();
  await store(db, row, next);
  changed();
  setTimeout(() => {
    if (ahead.get(key)?.mark !== mark) return;
    ahead.delete(key);
    tell();
  }, RELOAD_MS);
}

/** A held restart is taken as meant: save it. Settings changed during the hold (period, mode) are kept. */
async function settle(key: string) {
  const hold = holds.get(key);
  if (!hold) return;
  clearTimeout(hold.timer);
  const row = await load(hold.db, hold.owner);
  if (holds.get(key) !== hold) return;
  restartedAt.set(key, Date.now());
  if (row) await saveAhead(hold.db, row, keepRestart(row.clock, hold.clock));
  else {
    holds.delete(key);
    tell();
  }
}
// Leaving the app ends every hold at once, so a restart is not lost if the app is then closed.
AppState.addEventListener('change', (state) => {
  if (state !== 'active') for (const key of [...holds.keys()]) void settle(key);
});

/** Can this check's last restart still be undone from the person's page? */
export function canStillUndo(row: LoopRow, nowMs: number): boolean {
  const at = restartedAt.get(keyOf(row));
  return at !== undefined && nowMs - at < REMEMBER_MS && canUndo(row.clock);
}

/**
 * What a tap on a check does.
 *
 * A check that waits for its period, and is not overdue, is simply switched:
 * done, or not done again. The screen is given the changed check at once,
 * ahead of the save, so its new look and its new place in the list arrive in
 * the same instant.
 *
 * A tap that restarts a period (a restarting check, or an overdue one of either
 * kind) is held first. The check is shown as restarted at once, so it goes to
 * its new place in the list, and there its face offers undo while its ring runs
 * down. Undo in that time and it goes back, nothing having happened; otherwise
 * the restart is saved.
 */
export function useCheckTap() {
  const db = useSQLiteContext();
  const { held, ahead: early } = useSyncExternalStore(watch, () => seen);
  const [, tick] = useState(0);

  useEffect(() => {
    // Redrawn every few seconds while a restart can still be undone, so that undo goes away when its minute is
    // up. With nothing to undo there is nothing to redraw.
    const timer = setInterval(() => {
      if (restartedAt.size === 0) return;
      const now = Date.now();
      for (const [key, at] of restartedAt) if (now - at >= REMEMBER_MS) restartedAt.delete(key);
      tick((n) => n + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const tap = useCallback(
    async (row: LoopRow) => {
      const key = keyOf(row);
      const waiting = holds.get(key);
      if (waiting) {
        // Undo: the restart never happened. An undo has now been used, so the person's page stops offering
        // one for an earlier restart as well.
        restartedAt.delete(key);
        clearTimeout(waiting.timer);
        holds.delete(key);
        tell();
        return;
      }
      const state = stateOf(row.clock, new Date());
      if (row.clock.mode === 'instantReset' || state === 'overdue') {
        const owner: Owner = 'taskId' in row ? { taskId: row.taskId } : { personId: row.personId };
        holds.set(key, { timer: setTimeout(() => void settle(key), HOLD_MS), clock: checkIn(row.clock, new Date()), db, owner });
        tell();
        return;
      }
      await saveAhead(db, row, checkIn(row.clock, new Date()));
    },
    [db],
  );

  /** Take back the last restart, from the person's page. */
  const undoLast = useCallback(
    async (row: LoopRow) => {
      restartedAt.delete(keyOf(row));
      await saveAhead(db, row, undo(row.clock));
    },
    [db],
  );

  return {
    tap,
    undoLast,
    /** These two take a person's id, or `taskKey(id)` for a task's loop. */
    isHeld: (key: string) => held.includes(key),
    /** True for the moment after a tap changed this check, while it travels to its new place. */
    justChanged: (key: string) => key in early,
    /** The check as it stands after any tap not yet reloaded. Sort and draw from this. */
    current: <R extends LoopRow>(row: R): R => (early[keyOf(row)] ? { ...row, clock: early[keyOf(row)] } : row),
  };
}
