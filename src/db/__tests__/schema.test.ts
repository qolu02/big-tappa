/** @jest-environment node */
import type { SQLiteDatabase } from 'expo-sqlite';
import { BACKUP_FORMAT, type Backup, parseBackup, restoreBackup } from '../backup';
import { SCHEMA_VERSION, migrate } from '../schema';

jest.mock('../photos', () => ({ photoFromBase64: jest.fn(), photoToBase64: jest.fn(), removePhoto: jest.fn() }));

// Node's own SQLite, so the real statements run. Loaded this way because the project has no Node typings.
interface Raw {
  exec(sql: string): void;
  prepare(sql: string): { get(): unknown; all(): unknown[]; run(...params: (string | number | null)[]): void };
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
    getFirstAsync: async (sql: string) => raw.prepare(sql).get() ?? null,
    getAllAsync: async (sql: string) => raw.prepare(sql).all(),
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
