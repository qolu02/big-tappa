import type { SQLiteDatabase } from 'expo-sqlite';
import type { Day } from '../domain/days';
import type { Occasion } from '../domain/occasions';
import { newId } from './repo';

// The only code that reads the occasions tables.

interface OccasionDbRow {
  id: string;
  holiday_name: string | null;
  holiday_day: string | null;
  started_day: string;
  created_at: number;
}

async function read(db: SQLiteDatabase, rows: OccasionDbRow[]): Promise<Occasion[]> {
  const links = await db.getAllAsync<{ occasion_id: string; person_id: string; done_at: number | null }>(
    'SELECT occasion_id, person_id, done_at FROM occasion_people',
  );
  return rows.map((r) => ({
    id: r.id,
    holidayName: r.holiday_name,
    holidayDay: r.holiday_day as Day | null,
    startedDay: r.started_day as Day,
    createdAt: r.created_at,
    people: links.filter((l) => l.occasion_id === r.id).map((l) => ({ personId: l.person_id, doneAt: l.done_at })),
  }));
}

/** Every open occasion, in the order started. One left with nobody on it (its people were all deleted) is removed. */
export async function listOccasions(db: SQLiteDatabase): Promise<Occasion[]> {
  await db.runAsync('DELETE FROM occasions WHERE id NOT IN (SELECT occasion_id FROM occasion_people)');
  return read(db, await db.getAllAsync<OccasionDbRow>('SELECT * FROM occasions ORDER BY created_at, id'));
}

export async function getOccasion(db: SQLiteDatabase, id: string): Promise<Occasion | null> {
  const row = await db.getFirstAsync<OccasionDbRow>('SELECT * FROM occasions WHERE id = ?', [id]);
  const found = row ? (await read(db, [row]))[0] : null;
  return found && found.people.length > 0 ? found : null;
}

/**
 * Start an occasion with these people on it, and return its id. A holiday on a date has at most one: asking
 * for a second returns the one already open.
 */
export async function createOccasion(
  db: SQLiteDatabase,
  from: { holiday: { name: string; day: Day } | null; startedDay: Day; personIds: string[]; now: number },
): Promise<string> {
  if (from.holiday) {
    const open = await db.getFirstAsync<{ id: string }>(
      `SELECT o.id FROM occasions o WHERE o.holiday_name = ? AND o.holiday_day = ?
       AND EXISTS (SELECT 1 FROM occasion_people op WHERE op.occasion_id = o.id)`,
      [from.holiday.name, from.holiday.day],
    );
    if (open) return open.id;
  }
  const id = newId();
  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT INTO occasions (id, holiday_name, holiday_day, started_day, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      from.holiday?.name ?? null,
      from.holiday?.day ?? null,
      from.startedDay,
      from.now,
    ]);
    for (const personId of from.personIds) {
      await db.runAsync('INSERT INTO occasion_people (occasion_id, person_id, done_at) VALUES (?, ?, NULL)', [id, personId]);
    }
  });
  return id;
}

/** Tick someone off (`doneAt` in ms) or untick them (null). */
export const setOccasionPersonDone = (db: SQLiteDatabase, occasionId: string, personId: string, doneAt: number | null) =>
  db.runAsync('UPDATE occasion_people SET done_at = ? WHERE occasion_id = ? AND person_id = ?', [doneAt, occasionId, personId]);

export const deleteOccasion = (db: SQLiteDatabase, id: string) => db.runAsync('DELETE FROM occasions WHERE id = ?', [id]);
