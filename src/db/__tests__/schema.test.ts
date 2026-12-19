/** @jest-environment node */
import type { SQLiteDatabase } from 'expo-sqlite';
import { BACKUP_FORMAT, type Backup, parseBackup, restoreBackup } from '../backup';
import { createOccasion, deleteOccasion, getOccasion, listOccasions, setOccasionPersonDone } from '../occasions';
import { SCHEMA_VERSION, migrate } from '../schema';
import { clearDoneTasks, getTask, listTaskLoops, listTasks, removeTaskLoop, saveTask, saveTaskLoop, setTaskDone } from '../tasks';

jest.mock('../photos', () => ({ photoFromBase64: jest.fn(), photoToBase64: jest.fn(), removePhoto: jest.fn() }));

// Node's own SQLite, so the real statements run. Loaded this way because the project has no Node typings.
interface Raw {
  exec(sql: string): void;
  prepare(sql: string): { get(...params: (string | number | null)[]): unknown; all(...params: (string | number | null)[]): unknown[]; run(...params: (string | number | null)[]): void };
}
const { DatabaseSync } = jest.requireActual('node:sqlite') as { DatabaseSync: new (path: string) => Raw };

/** A real SQLite database in memory, behind the few calls the app makes. `failOn` breaks any statement containing it. */
function open(failOn?: { text: string }) {
  const raw = new DatabaseSync(':memory:');
  const check = (sql: string) => {
    if (failOn && sql.includes(failOn.text)) throw new Error('cut short');
  };
  const db = {
    execAsync: async (sql: string) => {
      // Statement by statement, as on the phone, so a failure can land in the middle of an upgrade.
      for (const one of sql.split(';').map((s) => s.trim()).filter(Boolean)) {
        check(one);
        raw.exec(one);
      }
    },
    getFirstAsync: async (sql: string, params: (string | number | null)[] = []) => raw.prepare(sql).get(...params) ?? null,
    getAllAsync: async (sql: string, params: (string | number | null)[] = []) => raw.prepare(sql).all(...params),
    runAsync: async (sql: string, params: (string | number | null)[] = []) => {
      check(sql);
      raw.prepare(sql).run(...params);
    },
    withTransactionAsync: async (work: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await work();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const version = () => (raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  const columns = (table: string) => (raw.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  return { db: db as unknown as SQLiteDatabase, raw, version, columns };
}

describe('upgrading the database', () => {
  it('builds a new database at the current version', async () => {
    const { db, version, columns } = open();
    await migrate(db);
    expect(version()).toBe(SCHEMA_VERSION);
    expect(columns('clocks')).toEqual(expect.arrayContaining(['alert_custom', 'alert_leads']));
    expect(columns('people')).toEqual(expect.arrayContaining(['avatar_color', 'avatar_icon']));
    expect(columns('groups')).toContain('color');
    expect(columns('tasks')).toEqual(expect.arrayContaining(['name', 'done_at', 'has_loop', 'cycle_start', 'alert_leads']));
  });

  it('adds tasks to a database from before them, and leaves its loops as they were', async () => {
    const { db, raw, version, columns } = open();
    await migrate(db);
    // As version 6 left it: no tasks table, no colors on groups, and someone with a loop.
    raw.exec('DROP TABLE tasks');
    raw.exec('ALTER TABLE groups DROP COLUMN color');
    raw.exec('PRAGMA user_version = 6');
    raw.exec("INSERT INTO people (id, first_name, created_at, updated_at) VALUES ('p1', 'Ana', 1, 1)");
    raw.exec("INSERT INTO clocks (person_id, amount, unit, mode, cycle_start) VALUES ('p1', 2, 'weeks', 'stayGray', '2026-12-01')");
    const before = raw.prepare('SELECT * FROM clocks').all();

    await migrate(db);
    expect(version()).toBe(SCHEMA_VERSION);
    expect(columns('tasks')).toContain('has_loop');
    expect(columns('groups')).toContain('color');
    expect(raw.prepare('SELECT * FROM clocks').all()).toEqual(before);
  });

  it('does nothing to a database that is already current', async () => {
    const { db, version } = open();
    await migrate(db);
    await migrate(db);
    expect(version()).toBe(SCHEMA_VERSION);
  });

  it('leaves nothing behind when cut short, and finishes on the next try', async () => {
    const failOn = { text: 'alert_leads' };
    const { db, version, columns } = open(failOn);
    await expect(migrate(db)).rejects.toThrow('cut short');
    // Not a half-upgraded database: the earlier steps were undone too.
    expect(version()).toBe(0);
    expect(columns('people')).toEqual([]);

    failOn.text = 'nothing fails now';
    await migrate(db);
    expect(version()).toBe(SCHEMA_VERSION);
    expect(columns('clocks')).toContain('alert_leads');
  });
});

describe('importing a backup', () => {
  const person = { id: 'p1', first_name: 'Ana', last_name: '', photo_uri: null, notes: '', created_at: 1, updated_at: 1 };
  const oldClock = { person_id: 'p1', amount: 2, unit: 'weeks', mode: 'stayGray', cycle_start: '2026-01-01', satisfied_on: null, has_prev: 0 };
  const backup = (clock: Record<string, string | number | null>): Backup => ({
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    tables: { people: [person], groups: [], person_groups: [], fields: [], field_values: [], clocks: [clock], settings: [] },
    photos: {},
  });
  const imported = async (clock: Record<string, string | number | null>) => {
    const { db, raw } = open();
    await migrate(db);
    await restoreBackup(db, backup(clock));
    return raw.prepare('SELECT alert_custom, alert_enabled, alert_lead_days, alert_leads FROM clocks').get();
  };

  it('keeps a check\'s own alert from a backup made before checks could follow the usual alerts', async () => {
    expect(await imported({ ...oldClock, alert_enabled: 1, alert_lead_days: 2 })).toMatchObject({ alert_custom: 1, alert_enabled: 1, alert_lead_days: 2 });
  });

  it('leaves a check without an alert following the usual ones', async () => {
    expect(await imported({ ...oldClock, alert_enabled: 0, alert_lead_days: 0 })).toMatchObject({ alert_custom: 0 });
  });

  it('takes a newer backup as written', async () => {
    expect(await imported({ ...oldClock, alert_enabled: 1, alert_lead_days: 7, alert_custom: 0, alert_leads: '[7,1]' })).toMatchObject({ alert_custom: 0, alert_leads: '[7,1]' });
  });

  it('keeps what was there when an import fails partway', async () => {
    const failOn = { text: 'never' };
    const { db, raw } = open(failOn);
    await migrate(db);
    await restoreBackup(db, backup({ ...oldClock, alert_enabled: 0, alert_lead_days: 0 }));
    failOn.text = 'INSERT INTO clocks';
    await expect(restoreBackup(db, backup({ ...oldClock, amount: 9, alert_enabled: 0, alert_lead_days: 0 }))).rejects.toThrow('cut short');
    expect(raw.prepare('SELECT amount FROM clocks').get()).toMatchObject({ amount: 2 });
  });
});

it('upgrades once when asked twice at the same moment', async () => {
  const { db } = open();
  await migrate(db);
  await db.execAsync('DROP TABLE tasks; ALTER TABLE groups DROP COLUMN color; PRAGMA user_version = 6');
  await Promise.all([migrate(db), migrate(db)]);
  expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(SCHEMA_VERSION);
  expect(await listTasks(db)).toEqual([]);
});

describe('tasks', () => {
  const weekly = { duration: { amount: 1, unit: 'weeks' as const }, mode: 'stayGray' as const, cycleStart: '2026-12-15', satisfiedOn: null, previous: null };
  const plain = { id: 't1', name: 'Renew passport', icon: null, color: null, notes: '', loop: null };
  const fresh = async () => {
    const made = open();
    await migrate(made.db);
    return made;
  };

  it('keeps a task as it was saved', async () => {
    const { db } = await fresh();
    await saveTask(db, { ...plain, icon: 'plane', color: 'accent', notes: 'Photos first' });
    expect(await getTask(db, 't1')).toMatchObject({ name: 'Renew passport', icon: 'plane', color: 'accent', notes: 'Photos first', doneAt: null, loop: null });
  });

  it('keeps a loop on a task, with its alerts', async () => {
    const { db } = await fresh();
    await saveTask(db, { ...plain, name: 'Go to the gym', loop: { clock: weekly, alertCustom: true, alertLeads: [0, 1] } });
    expect((await getTask(db, 't1'))?.loop).toEqual({ clock: weekly, alertCustom: true, alertLeads: [0, 1] });
    expect(await listTaskLoops(db)).toMatchObject([{ taskId: 't1', name: 'Go to the gym', clock: weekly }]);
  });

  it('stores a check on a task\'s loop, and what to go back to', async () => {
    const { db } = await fresh();
    await saveTask(db, { ...plain, loop: { clock: weekly, alertCustom: false, alertLeads: [] } });
    const checked = { ...weekly, satisfiedOn: '2026-12-17', previous: { cycleStart: '2026-12-15', satisfiedOn: null } };
    await saveTaskLoop(db, 't1', checked, { alertCustom: false, alertLeads: [] });
    expect((await getTask(db, 't1'))?.loop?.clock).toEqual(checked);
  });

  it('stores the check even when handed the whole row from before it, as a tap does', async () => {
    const { db } = await fresh();
    await saveTask(db, { ...plain, loop: { clock: weekly, alertCustom: true, alertLeads: [1] } });
    const [row] = await listTaskLoops(db);
    const checked = { ...weekly, satisfiedOn: '2026-12-17', previous: { cycleStart: '2026-12-15', satisfiedOn: null } };
    await saveTaskLoop(db, 't1', checked, row);
    expect((await getTask(db, 't1'))?.loop).toEqual({ clock: checked, alertCustom: true, alertLeads: [1] });
  });

  it('does not give a loop back to a task that lost it while a check was on its way', async () => {
    const { db } = await fresh();
    await saveTask(db, { ...plain, loop: { clock: weekly, alertCustom: false, alertLeads: [] } });
    await removeTaskLoop(db, 't1');
    await saveTaskLoop(db, 't1', weekly, { alertCustom: false, alertLeads: [] });
    expect((await getTask(db, 't1'))?.loop).toBeNull();
  });

  it('ticks a task off and back, and keeps the day it was added through an edit', async () => {
    const { db } = await fresh();
    await saveTask(db, plain);
    const added = (await getTask(db, 't1'))?.createdAt;
    await setTaskDone(db, 't1', 5000);
    expect((await getTask(db, 't1'))?.doneAt).toBe(5000);
    await saveTask(db, { ...plain, name: 'Renew the passport' });
    expect(await getTask(db, 't1')).toMatchObject({ name: 'Renew the passport', doneAt: 5000, createdAt: added });
    await setTaskDone(db, 't1', null);
    expect((await getTask(db, 't1'))?.doneAt).toBeNull();
  });

  it('a ticked-off task given a loop is no longer finished', async () => {
    const { db } = await fresh();
    await saveTask(db, plain);
    await setTaskDone(db, 't1', 5000);
    await saveTask(db, { ...plain, loop: { clock: weekly, alertCustom: false, alertLeads: [] } });
    expect((await getTask(db, 't1'))?.doneAt).toBeNull();
  });

  it('clears only what has been ticked off', async () => {
    const { db } = await fresh();
    await saveTask(db, plain);
    await saveTask(db, { ...plain, id: 't2', name: 'Fix the bike light' });
    await saveTask(db, { ...plain, id: 't3', name: 'Go to the gym', loop: { clock: weekly, alertCustom: false, alertLeads: [] } });
    await setTaskDone(db, 't1', 5000);
    await clearDoneTasks(db);
    expect((await listTasks(db)).map((t) => t.id)).toEqual(['t2', 't3']);
  });

  it('travels in a backup, and a backup from before tasks still imports', async () => {
    const tables = { people: [], groups: [], person_groups: [], fields: [], field_values: [], clocks: [], settings: [] };
    const { db } = await fresh();
    await saveTask(db, { ...plain, loop: { clock: weekly, alertCustom: true, alertLeads: [2] } });
    const rows = await db.getAllAsync<Record<string, string | number | null>>('SELECT * FROM tasks');

    const other = await fresh();
    await restoreBackup(other.db, { format: BACKUP_FORMAT, version: 3, exportedAt: '', tables: { ...tables, tasks: rows }, photos: {} });
    expect(await getTask(other.db, 't1')).toMatchObject({ name: 'Renew passport', loop: { clock: weekly, alertCustom: true, alertLeads: [2] } });

    // An older backup has no tasks: importing it replaces everything, so the tasks go too.
    const old = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 2, exportedAt: '', tables, photos: {} }));
    expect(old.ok).toBe(true);
    if (old.ok) await restoreBackup(other.db, old.backup);
    expect(await listTasks(other.db)).toEqual([]);
  });
});

describe('occasions', () => {
  const fresh = async () => {
    const made = open();
    await migrate(made.db);
    for (const id of ['p1', 'p2']) made.raw.exec(`INSERT INTO people (id, first_name, created_at, updated_at) VALUES ('${id}', 'Ana', 1, 1)`);
    return made;
  };
  const christmas = { name: 'Christmas Day', day: '2026-12-25' };
  const start = (db: SQLiteDatabase, holiday: typeof christmas | null, personIds = ['p1', 'p2']) =>
    createOccasion(db, { holiday, startedDay: '2026-12-18', personIds, now: 100 });

  it('gives a new database a Family group, and leaves an older one as it was', async () => {
    const made = open();
    await migrate(made.db);
    expect(made.raw.prepare('SELECT name FROM groups').all()).toEqual([{ name: 'Family' }]);

    const older = open();
    await migrate(older.db);
    older.raw.exec('DELETE FROM groups; DROP TABLE occasion_people; DROP TABLE occasions; PRAGMA user_version = 8');
    await migrate(older.db);
    expect(older.raw.prepare('SELECT name FROM groups').all()).toEqual([]);
    expect(await listOccasions(older.db)).toEqual([]);
  });

  it('keeps who is on it and who is ticked', async () => {
    const { db } = await fresh();
    const id = await start(db, christmas);
    await setOccasionPersonDone(db, id, 'p2', 5000);
    expect(await getOccasion(db, id)).toEqual({
      id,
      holidayName: 'Christmas Day',
      holidayDay: '2026-12-25',
      startedDay: '2026-12-18',
      createdAt: 100,
      people: [{ personId: 'p1', doneAt: null }, { personId: 'p2', doneAt: 5000 }],
    });
    await setOccasionPersonDone(db, id, 'p2', null);
    expect((await getOccasion(db, id))?.people[1].doneAt).toBeNull();
  });

  it('has one per holiday date, and any number without a holiday', async () => {
    const { db } = await fresh();
    const first = await start(db, christmas);
    expect(await start(db, christmas, ['p1'])).toBe(first);
    expect(await start(db, { ...christmas, day: '2027-12-25' })).not.toBe(first);
    await start(db, null);
    await start(db, null);
    expect(await listOccasions(db)).toHaveLength(4);
  });

  it('loses a person who is deleted, and goes once nobody is left on it', async () => {
    const { db, raw } = await fresh();
    const id = await start(db, null);
    raw.exec("DELETE FROM people WHERE id = 'p1'");
    expect((await getOccasion(db, id))?.people).toEqual([{ personId: 'p2', doneAt: null }]);
    raw.exec("DELETE FROM people WHERE id = 'p2'");
    expect(await getOccasion(db, id)).toBeNull();
    expect(await listOccasions(db)).toEqual([]);
    expect(raw.prepare('SELECT * FROM occasions').all()).toEqual([]);
  });

  it('is deleted with its ticks', async () => {
    const { db, raw } = await fresh();
    const id = await start(db, null);
    await deleteOccasion(db, id);
    expect(await listOccasions(db)).toEqual([]);
    expect(raw.prepare('SELECT * FROM occasion_people').all()).toEqual([]);
  });

  it('travels in a backup, and a backup from before occasions still imports', async () => {
    const { db } = await fresh();
    const id = await start(db, christmas);
    await setOccasionPersonDone(db, id, 'p1', 7);
    const dump = async (table: string) => db.getAllAsync<Record<string, string | number | null>>(`SELECT * FROM ${table}`);
    const tables = { people: await dump('people'), groups: [], person_groups: [], fields: [], field_values: [], clocks: [], settings: [] };

    const other = await fresh();
    await restoreBackup(other.db, {
      format: BACKUP_FORMAT,
      version: 4,
      exportedAt: '',
      tables: { ...tables, tasks: [], occasions: await dump('occasions'), occasion_people: await dump('occasion_people') },
      photos: {},
    });
    expect((await getOccasion(other.db, id))?.people).toEqual([{ personId: 'p1', doneAt: 7 }, { personId: 'p2', doneAt: null }]);

    // An older backup has no occasions: importing it replaces everything, so the occasions go too.
    const old = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 3, exportedAt: '', tables: { ...tables, tasks: [] }, photos: {} }));
    expect(old.ok).toBe(true);
    if (old.ok) await restoreBackup(other.db, old.backup);
    expect(await listOccasions(other.db)).toEqual([]);
  });
});

describe('backups from before the app was renamed', () => {
  const tables = { groups: [], people: [], person_groups: [], fields: [], field_values: [], clocks: [], settings: [] };
  const file = (format: string) => JSON.stringify({ format, version: 1, exportedAt: '2026-12-16T00:00:00.000Z', tables, photos: {} });

  test('one marked habbit-backup is still read', () => {
    expect(parseBackup(file('habbit-backup')).ok).toBe(true);
  });
  test('one marked with the current name is read', () => {
    expect(parseBackup(file(BACKUP_FORMAT)).ok).toBe(true);
  });
  test('any other file is turned away', () => {
    expect(parseBackup(file('something-else')).ok).toBe(false);
  });
});
