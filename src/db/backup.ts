import type { SQLiteDatabase } from 'expo-sqlite';
import { photoFromBase64, photoToBase64, removePhoto } from './photos';

export const BACKUP_FORMAT = 'big-tappa-backup';
/** What backups were marked with while the app was called Habbit. They are still read. */
const OLD_FORMATS: string[] = ['habbit-backup'];
/** 2: checks carry alert_custom and alert_leads. 3: tasks. 4: occasions. Older backups are still read. */
export const BACKUP_VERSION = 4;

/** The tables written to a backup, in an order that satisfies their references on import. */
const TABLES = ['people', 'groups', 'person_groups', 'fields', 'field_values', 'clocks', 'tasks', 'occasions', 'occasion_people', 'settings'] as const;
type Table = (typeof TABLES)[number];
/** Tables a backup may be without, because it was made before they existed. */
const LATER = ['tasks', 'occasions', 'occasion_people'] as const satisfies readonly Table[];
type Later = (typeof LATER)[number];
type Row = Record<string, string | number | null>;

export interface Backup {
  format: string;
  version: number;
  exportedAt: string;
  tables: Record<Exclude<Table, Later>, Row[]> & Partial<Record<Later, Row[]>>;
  /** Photos by person id, embedded so the file stands alone. */
  photos: Record<string, { data: string; ext: string }>;
}

export async function buildBackup(db: SQLiteDatabase): Promise<Backup> {
  const tables = {} as Record<Table, Row[]>;
  for (const t of TABLES) tables[t] = await db.getAllAsync<Row>(`SELECT * FROM ${t}`);

  const photos: Backup['photos'] = {};
  for (const person of tables.people) {
    if (typeof person.photo_uri === 'string') {
      const photo = await photoToBase64(person.photo_uri);
      if (photo) photos[String(person.id)] = photo;
    }
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tables, photos };
}

export type ParseResult =
  | { ok: true; backup: Backup; summary: string }
  | { ok: false; reason: string };

/** Check a file's contents before anything is touched. */
export function parseBackup(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file is not a Big Tappa backup (it could not be read).' };
  }
  const b = data as Partial<Backup>;
  if (!b || (b.format !== BACKUP_FORMAT && !OLD_FORMATS.includes(b.format ?? '')) || typeof b.version !== 'number' || !b.tables) {
    return { ok: false, reason: 'This file is not a Big Tappa backup.' };
  }
  if (b.version > BACKUP_VERSION) {
    return { ok: false, reason: 'This backup was made by a newer version of Big Tappa. Update the app, then import it.' };
  }
  for (const t of TABLES) {
    if ((LATER as readonly Table[]).includes(t) && b.tables[t] === undefined) continue;
    if (!Array.isArray(b.tables[t])) return { ok: false, reason: `This backup is incomplete (missing ${t}).` };
  }
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const summary = [
    count(b.tables.people.length, 'person', 'people'),
    count(b.tables.clocks.length, 'loop', 'loops'),
    count(b.tables.groups.length, 'group', 'groups'),
    ...(b.tables.tasks?.length ? [count(b.tables.tasks.length, 'task', 'tasks')] : []),
  ].join(', ');
  return { ok: true, backup: { ...(b as Backup), photos: b.photos ?? {} }, summary };
}

/** Replace everything on the device with the contents of a backup. */
export async function restoreBackup(db: SQLiteDatabase, backup: Backup): Promise<void> {
  // Write the new photos first; the old ones are only removed once the data is safely in.
  const oldPhotos = await db.getAllAsync<{ photo_uri: string | null }>('SELECT photo_uri FROM people');
  const photoUris = new Map<string, string>();
  for (const [personId, photo] of Object.entries(backup.photos)) {
    photoUris.set(personId, photoFromBase64(photo.data, photo.ext));
  }

  await db.withTransactionAsync(async () => {
    for (const t of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
    for (const t of TABLES) {
      for (const original of backup.tables[t] ?? []) {
        const row = { ...original };
        if (t === 'people') row.photo_uri = photoUris.get(String(row.id)) ?? null;
        // A backup from before checks could follow the usual alerts: one with its own alert keeps it.
        if (t === 'clocks' && !('alert_custom' in row)) row.alert_custom = row.alert_enabled ? 1 : 0;
        const columns = Object.keys(row);
        if (!columns.every((c) => /^[a-z_]+$/.test(c))) throw new Error('Unexpected column in backup');
        await db.runAsync(
          `INSERT INTO ${t} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          columns.map((c) => row[c]),
        );
      }
    }
  });

  for (const old of oldPhotos) removePhoto(old.photo_uri);
}
