import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { type ClockRow, getClock, saveClock } from '../db/repo';
import { changed } from '../db/store';
import { type Clock, canUndo, checkIn, keepRestart, stateOf, undo } from '../domain/clock';

/** How long a restart waits, showing its undo, before it is taken as meant. */
export const HOLD_MS = 8000;
/** How long after that the person's page still offers to undo it. */
export const REMEMBER_MS = 60_000;
/** Long enough for the list to reload after a save. */
const RELOAD_MS = 1500;

/** When each person's last restart went through, for the undo on their page. Kept only while the app is open. */
const restartedAt = new Map<string, number>();

/**
 * Restarts being held, by person. Shared by every screen, so a hold begun on the list is the same hold on the
 * person's page, and it runs out on its own whichever screen is showing.
 */
const holds = new Map<string, { timer: ReturnType<typeof setTimeout>; clock: Clock; db: SQLiteDatabase }>();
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
async function saveAhead(db: SQLiteDatabase, row: ClockRow, next: Clock) {
  const mark = {};
  ahead.set(row.personId, { clock: next, mark });
  holds.delete(row.personId);
  tell();
  await saveClock(db, row.personId, next, row);
  changed();
  setTimeout(() => {
    if (ahead.get(row.personId)?.mark !== mark) return;
    ahead.delete(row.personId);
    tell();
  }, RELOAD_MS);
}

/** A held restart is taken as meant: save it. Settings changed during the hold (period, mode) are kept. */
async function settle(personId: string) {
  const hold = holds.get(personId);
  if (!hold) return;
  clearTimeout(hold.timer);
  const row = await getClock(hold.db, personId);
  if (holds.get(personId) !== hold) return;
  restartedAt.set(personId, Date.now());
  if (row) await saveAhead(hold.db, row, keepRestart(row.clock, hold.clock));
  else {
    holds.delete(personId);
    tell();
  }
}
// Leaving the app ends every hold at once, so a restart is not lost if the app is then closed.
AppState.addEventListener('change', (state) => {
  if (state !== 'active') for (const personId of [...holds.keys()]) void settle(personId);
});

/** Can this check's last restart still be undone from the person's page? */
export function canStillUndo(row: ClockRow, nowMs: number): boolean {
  const at = restartedAt.get(row.personId);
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
      for (const [personId, at] of restartedAt) if (now - at >= REMEMBER_MS) restartedAt.delete(personId);
      tick((n) => n + 1);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const tap = useCallback(
    async (row: ClockRow) => {
      const waiting = holds.get(row.personId);
      if (waiting) {
        // Undo: the restart never happened. An undo has now been used, so the person's page stops offering
        // one for an earlier restart as well.
        restartedAt.delete(row.personId);
        clearTimeout(waiting.timer);
        holds.delete(row.personId);
        tell();
        return;
      }
      const state = stateOf(row.clock, new Date());
      if (row.clock.mode === 'instantReset' || state === 'overdue') {
        holds.set(row.personId, { timer: setTimeout(() => void settle(row.personId), HOLD_MS), clock: checkIn(row.clock, new Date()), db });
        tell();
        return;
      }
      await saveAhead(db, row, checkIn(row.clock, new Date()));
    },
    [db],
  );

  /** Take back the last restart, from the person's page. */
  const undoLast = useCallback(
    async (row: ClockRow) => {
      restartedAt.delete(row.personId);
      await saveAhead(db, row, undo(row.clock));
    },
    [db],
  );

  return {
    tap,
    undoLast,
    isHeld: (personId: string) => held.includes(personId),
    /** True for the moment after a tap changed this check, while it travels to its new place. */
    justChanged: (personId: string) => personId in early,
    /** The check as it stands after any tap not yet reloaded. Sort and draw from this. */
    current: <R extends ClockRow>(row: R): R => (early[row.personId] ? { ...row, clock: early[row.personId] } : row),
  };
}
