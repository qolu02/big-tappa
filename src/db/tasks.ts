import type { SQLiteDatabase } from 'expo-sqlite';
import type { Clock, ClockMode } from '../domain/clock';
import type { DurationUnit } from '../domain/days';

/** A task's loop: where it is in its period, and its alerts. The same parts as a person's loop. */
export interface TaskLoop {
  clock: Clock;
  /** False: this loop follows the default alert in Settings, and `alertLeads` is ignored. */
  alertCustom: boolean;
  /** Days before the period ends to alert, when the loop has alerts of its own. */
  alertLeads: number[];
}

export interface Task {
  id: string;
  name: string;
  /** An icon from the picker, by its name in the icon set. */
  icon: string | null;
  /** The disc behind the icon: a theme tone, a hex color, or null for a tone from the task's id. */
  color: string | null;
  notes: string;
  /** When it was added, in ms. */
  createdAt: number;
  /** When a task without a loop was ticked off, in ms; null while it is still to do. */
  doneAt: number | null;
  loop: TaskLoop | null;
}

/** A task's loop with what is needed to draw and tap it. `taskId` marks it apart from a person's loop. */
export interface TaskLoopRow extends TaskLoop {
  taskId: string;
  name: string;
  icon: string | null;
  color: string | null;
}

interface TaskDbRow {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  notes: string;
  done_at: number | null;
  created_at: number;
  has_loop: number;
  amount: number | null;
  unit: DurationUnit | null;
  mode: ClockMode | null;
  cycle_start: string | null;
  satisfied_on: string | null;
  has_prev: number;
  prev_cycle_start: string | null;
  prev_satisfied_on: string | null;
  alert_custom: number;
  alert_leads: string;
}

function readLeads(stored: string): number[] {
  try {
    const leads: unknown = JSON.parse(stored);
    return Array.isArray(leads) ? leads.filter((n): n is number => Number.isInteger(n) && n >= 0) : [];
  } catch {
    // Unreadable: treated as empty.
    return [];
  }
}

function toLoop(r: TaskDbRow): TaskLoop | null {
  if (r.has_loop !== 1 || r.amount === null || r.unit === null || r.mode === null || r.cycle_start === null) return null;
  return {
    clock: {
      duration: { amount: r.amount, unit: r.unit },
      mode: r.mode,
      cycleStart: r.cycle_start,
      satisfiedOn: r.satisfied_on,
      previous: r.has_prev === 1 && r.prev_cycle_start !== null ? { cycleStart: r.prev_cycle_start, satisfiedOn: r.prev_satisfied_on } : null,
    },
    alertCustom: r.alert_custom === 1,
    alertLeads: readLeads(r.alert_leads),
  };
}

const toTask = (r: TaskDbRow): Task => ({
  id: r.id,
  name: r.name,
  icon: r.icon,
  color: r.color,
  notes: r.notes,
  createdAt: r.created_at,
  doneAt: r.done_at,
  loop: toLoop(r),
});

export async function listTasks(db: SQLiteDatabase): Promise<Task[]> {
  return (await db.getAllAsync<TaskDbRow>('SELECT * FROM tasks ORDER BY created_at, id')).map(toTask);
}

export async function getTask(db: SQLiteDatabase, id: string): Promise<Task | null> {
  const row = await db.getFirstAsync<TaskDbRow>('SELECT * FROM tasks WHERE id = ?', [id]);
  return row ? toTask(row) : null;
}

const toLoopRow = (task: Task): TaskLoopRow | null =>
  task.loop ? { taskId: task.id, name: task.name, icon: task.icon, color: task.color, ...task.loop } : null;

/** Every task's loop, for the Loops screen and for alerts. */
export async function listTaskLoops(db: SQLiteDatabase): Promise<TaskLoopRow[]> {
  return (await listTasks(db)).map(toLoopRow).filter((row): row is TaskLoopRow => row !== null);
}

export async function getTaskLoop(db: SQLiteDatabase, taskId: string): Promise<TaskLoopRow | null> {
  const task = await getTask(db, taskId);
  return task ? toLoopRow(task) : null;
}

/** What a loop is stored as, in column order: has_loop, then the loop itself. */
const loopValues = (loop: TaskLoop | null) => [
  loop ? 1 : 0,
  loop?.clock.duration.amount ?? null,
  loop?.clock.duration.unit ?? null,
  loop?.clock.mode ?? null,
  loop?.clock.cycleStart ?? null,
  loop?.clock.satisfiedOn ?? null,
  loop?.clock.previous ? 1 : 0,
  loop?.clock.previous?.cycleStart ?? null,
  loop?.clock.previous?.satisfiedOn ?? null,
  loop?.alertCustom ? 1 : 0,
  JSON.stringify(loop?.alertLeads ?? []),
];

const LOOP_SET = `has_loop = ?, amount = ?, unit = ?, mode = ?, cycle_start = ?, satisfied_on = ?,
  has_prev = ?, prev_cycle_start = ?, prev_satisfied_on = ?, alert_custom = ?, alert_leads = ?`;

/** Add a task, or change what the form holds: its name, look, notes and loop. A task given a loop is no longer ticked off. */
export async function saveTask(db: SQLiteDatabase, task: Pick<Task, 'id' | 'name' | 'icon' | 'color' | 'notes' | 'loop'>): Promise<void> {
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO tasks (id, name, icon, color, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, icon = excluded.icon, color = excluded.color, notes = excluded.notes, updated_at = excluded.updated_at`,
      [task.id, task.name, task.icon, task.color, task.notes, now, now],
    );
    await db.runAsync(`UPDATE tasks SET ${LOOP_SET} WHERE id = ?`, [...loopValues(task.loop), task.id]);
    if (task.loop) await db.runAsync('UPDATE tasks SET done_at = NULL WHERE id = ?', [task.id]);
  });
}

/** Store a task's loop as it now stands. Does nothing for a task that has since lost its loop or been deleted. */
export async function saveTaskLoop(db: SQLiteDatabase, taskId: string, clock: Clock, alert: { alertCustom: boolean; alertLeads: number[] }): Promise<void> {
  // Only the alert's two parts are taken from `alert`: callers pass a whole row, which carries the loop as it was.
  const loop = { clock, alertCustom: alert.alertCustom, alertLeads: alert.alertLeads };
  await db.runAsync(`UPDATE tasks SET ${LOOP_SET} WHERE id = ? AND has_loop = 1`, [...loopValues(loop), taskId]);
}

/** Take the loop off a task. The task stays, as something still to do. */
export const removeTaskLoop = (db: SQLiteDatabase, taskId: string) =>
  db.runAsync(`UPDATE tasks SET ${LOOP_SET} WHERE id = ?`, [...loopValues(null), taskId]);

/** Tick a task off, or with null put it back among the things to do. */
export const setTaskDone = (db: SQLiteDatabase, id: string, doneAt: number | null) =>
  db.runAsync('UPDATE tasks SET done_at = ? WHERE id = ? AND has_loop = 0', [doneAt, id]);

/** Remove every task that has been ticked off. */
export const clearDoneTasks = (db: SQLiteDatabase) => db.runAsync('DELETE FROM tasks WHERE done_at IS NOT NULL AND has_loop = 0');

export const deleteTask = (db: SQLiteDatabase, id: string) => db.runAsync('DELETE FROM tasks WHERE id = ?', [id]);
