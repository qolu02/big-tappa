import type { SQLiteDatabase } from 'expo-sqlite';

/** Bump when the tables change, and add a step to `migrate`. */
export const SCHEMA_VERSION = 9;

export const PREFABS: { key: string; label: string }[] = [
  { key: 'school', label: 'School' },
  { key: 'major', label: 'Major' },
  { key: 'work', label: 'Work' },
  { key: 'hobbies', label: 'Hobbies' },
  { key: 'location', label: 'Location' },
];

/** The upgrade in progress, if any. */
let upgrading: Promise<void> = Promise.resolve();

/**
 * Bring the database up to date. One at a time: when the app is mounted twice at once (Android can relaunch
 * the screen while it is starting), the second call waits for the first, and then finds nothing left to do.
 * Two upgrades at once would each open a transaction on the same connection, which SQLite refuses.
 */
export function migrate(db: SQLiteDatabase): Promise<void> {
  const next = upgrading.then(
    () => upgrade(db),
    () => upgrade(db),
  );
  upgrading = next;
  return next;
}

async function upgrade(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  // All or nothing: an upgrade that is cut short leaves the database exactly as it was, to be upgraded next time.
  await db.withTransactionAsync(async () => {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;

  if (version < 1) {
    await db.execAsync(`
      CREATE TABLE people (
        id TEXT PRIMARY KEY NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL DEFAULT '',
        photo_uri TEXT,
        bday_month INTEGER,
        bday_day INTEGER,
        bday_year INTEGER,
        notes TEXT NOT NULL DEFAULT '',
        city_name TEXT,
        city_region TEXT,
        lat REAL,
        lon REAL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE groups (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL UNIQUE
      );
      CREATE TABLE person_groups (
        person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        PRIMARY KEY (person_id, group_id)
      );
      CREATE TABLE fields (
        id TEXT PRIMARY KEY NOT NULL,
        label TEXT NOT NULL,
        kind TEXT NOT NULL,
        prefab_key TEXT,
        enabled INTEGER NOT NULL DEFAULT 0,
        sort INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE field_values (
        person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        field_id TEXT NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
        value TEXT NOT NULL,
        PRIMARY KEY (person_id, field_id)
      );
      CREATE TABLE clocks (
        person_id TEXT PRIMARY KEY NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL,
        unit TEXT NOT NULL,
        mode TEXT NOT NULL,
        cycle_start TEXT NOT NULL,
        satisfied_on TEXT,
        has_prev INTEGER NOT NULL DEFAULT 0,
        prev_cycle_start TEXT,
        prev_satisfied_on TEXT,
        alert_enabled INTEGER NOT NULL DEFAULT 0,
        alert_lead_days INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);
    let sort = 0;
    for (const p of PREFABS) {
      await db.runAsync(
        'INSERT INTO fields (id, label, kind, prefab_key, enabled, sort) VALUES (?, ?, ?, ?, 0, ?)',
        [`prefab-${p.key}`, p.label, 'prefab', p.key, sort++],
      );
    }
  }

  if (version < 2) {
    // The disc behind a person's initials: a theme tone, a hex color of their own, or null for a tone from their id.
    await db.execAsync('ALTER TABLE people ADD COLUMN avatar_color TEXT;');
  }

  if (version < 3) {
    // An icon name from the picker: beside a field's name, and in place of a person's initials.
    await db.execAsync('ALTER TABLE fields ADD COLUMN icon TEXT; ALTER TABLE people ADD COLUMN avatar_icon TEXT;');
  }

  if (version < 4) {
    // 0: the check follows the default alert in Settings. 1: it has its own. Alerts already on keep working as their own.
    await db.execAsync('ALTER TABLE clocks ADD COLUMN alert_custom INTEGER NOT NULL DEFAULT 0; UPDATE clocks SET alert_custom = 1 WHERE alert_enabled = 1;');
  }

  if (version < 5) {
    // A check's own alert no longer has an off switch: its own alert is on, otherwise it follows the default.
    await db.execAsync('UPDATE clocks SET alert_custom = 0 WHERE alert_enabled = 0;');
  }

  if (version < 6) {
    // A check's own alerts: a JSON list of days before. alert_enabled and alert_lead_days are kept in step for old backups.
    await db.execAsync("ALTER TABLE clocks ADD COLUMN alert_leads TEXT NOT NULL DEFAULT '[]';");
  }

  if (version < 7) {
    // Tasks are their own thing, apart from people. A task's loop is kept on the task itself: has_loop says
    // whether it has one, and the columns after it are that loop, in the same terms as the clocks table.
    // done_at is when a task without a loop was ticked off.
    // IF NOT EXISTS: before upgrades were run one at a time, two at once could leave this table made and the
    // version not moved on.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        icon TEXT,
        color TEXT,
        notes TEXT NOT NULL DEFAULT '',
        done_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        has_loop INTEGER NOT NULL DEFAULT 0,
        amount INTEGER,
        unit TEXT,
        mode TEXT,
        cycle_start TEXT,
        satisfied_on TEXT,
        has_prev INTEGER NOT NULL DEFAULT 0,
        prev_cycle_start TEXT,
        prev_satisfied_on TEXT,
        alert_custom INTEGER NOT NULL DEFAULT 0,
        alert_leads TEXT NOT NULL DEFAULT '[]'
      );
    `);
  }

  if (version < 8) {
    // A group's own color, as hex, or null for none. Shown on its people's loops.
    await db.execAsync('ALTER TABLE groups ADD COLUMN color TEXT;');
  }

  if (version < 9) {
    // Occasions: a list of people to reach once, ticked off one by one. One may belong to a holiday on a date
    // (its name and start day). done_at is when a person was ticked off.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS occasions (
        id TEXT PRIMARY KEY NOT NULL,
        holiday_name TEXT,
        holiday_day TEXT,
        started_day TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS occasion_people (
        occasion_id TEXT NOT NULL REFERENCES occasions(id) ON DELETE CASCADE,
        person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
        done_at INTEGER,
        PRIMARY KEY (occasion_id, person_id)
      );
    `);
    // A database made new starts with one group, Family, which the occasion picker chooses to begin with.
    // One that already existed is left as its owner has it.
    if (version === 0) await db.runAsync('INSERT INTO groups (id, name) VALUES (?, ?)', ['group-family', 'Family']);
  }

  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
