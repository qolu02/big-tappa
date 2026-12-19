import type { SQLiteDatabase } from 'expo-sqlite';
import { AlertSettings, DEFAULT_ALERT_SETTINGS } from '../domain/alerts';
import type { Birthday } from '../domain/birthdays';
import type { Clock, ClockMode } from '../domain/clock';
import type { DurationUnit } from '../domain/days';
import { type GroupColorMode, readGroupColorMode } from '../domain/groups';
import type { HolidaySet } from '../domain/holidays';
import { DEFAULT_THEME, type SavedColors, type ThemeChoice, type ThemePreset, readRecentColors, readSavedColors, withRecentColor, readSavedThemes, readTheme } from '../domain/theme';
import { DEFAULT_SOUND, DEFAULT_VOLUME, type SoundChoice, readSound, readVolume } from '../domain/sound';

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export interface City {
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  photoUri: string | null;
  /** The disc behind their initials: a theme tone, a hex color, or null. See avatarColors. */
  avatarColor: string | null;
  /** An icon shown on the disc instead of initials, by its name in the icon set. A photo still wins. */
  avatarIcon: string | null;
  birthday: Birthday | null;
  notes: string;
  city: City | null;
  groupIds: string[];
  hasClock: boolean;
}

export interface Group {
  id: string;
  name: string;
  /** The group's own color, as hex, or null. */
  color: string | null;
}

export interface Field {
  id: string;
  label: string;
  kind: 'prefab' | 'custom';
  prefabKey: string | null;
  /** An icon chosen for a custom field, by its name in the icon set. */
  icon: string | null;
  enabled: boolean;
  sort: number;
}

export interface ClockRow {
  personId: string;
  firstName: string;
  lastName: string;
  photoUri: string | null;
  avatarColor: string | null;
  avatarIcon: string | null;
  clock: Clock;
  /** False: this check follows the default alert in Settings, and the two fields below are ignored. */
  alertCustom: boolean;
  /** Days before the period ends to alert, when the check has alerts of its own. */
  alertLeads: number[];
}

export type NameMode = 'off' | 'first' | 'full';

export interface AppSettings {
  alerts: AlertSettings;
  holidaySets: Record<HolidaySet, boolean>;
  /**
   * How the clocks tab is laid out. `columns` is how many clocks sit in a row; `people` and `tasks` are whose loops
   * it shows; `groupColor` is how a person's group color is shown.
   */
  clockList: { nameMode: NameMode; showTime: boolean; columns: number; people: boolean; tasks: boolean; groupColor: GroupColorMode };
  /** Whether the People list and the Tasks list draw each loop's ring round its picture. */
  peopleList: { rings: boolean };
  taskList: { rings: boolean };
  /** What the calendar tab shows. */
  calendar: { birthdays: boolean; holidays: boolean };
  theme: ThemeChoice;
  /** Themes the user has saved under their own names. */
  savedThemes: ThemePreset[];
  /** The color editor's palette: a color or nothing in each place. Every color editor shows the same one. */
  savedColors: SavedColors;
  /** Colors of their own lately given to people and tasks, as hex, newest first. */
  recentColors: string[];
  /** True once a loop has been held down to open it, which retires the line on the Loops screen that says how. */
  holdHintSeen: boolean;
  /** The occasion picker: what is written under each face. */
  occasionList: { nameMode: NameMode };
  /** The sound a press makes, or 'off'. */
  sound: SoundChoice;
  /** How loud a press is, from QUIETEST to LOUDEST. */
  volume: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  alerts: DEFAULT_ALERT_SETTINGS,
  holidaySets: { jewish: true, us: true },
  clockList: { nameMode: 'first', showTime: true, columns: 5, people: true, tasks: true, groupColor: 'off' },
  peopleList: { rings: true },
  taskList: { rings: true },
  calendar: { birthdays: true, holidays: true },
  theme: DEFAULT_THEME,
  savedThemes: [],
  savedColors: readSavedColors(undefined),
  recentColors: [],
  holdHintSeen: false,
  occasionList: { nameMode: 'full' },
  sound: DEFAULT_SOUND,
  volume: DEFAULT_VOLUME,
};

/** A stored choice of what is written under a face, or `fallback` when it is missing or is not one. */
const readNameMode = (stored: unknown, fallback: NameMode): NameMode =>
  stored === 'off' || stored === 'first' || stored === 'full' ? stored : fallback;

/** A stored on/off choice, or `fallback` when it is missing or is not one. */
const readFlag = (stored: unknown, key: string, fallback: boolean): boolean => {
  const value = stored && typeof stored === 'object' ? (stored as Record<string, unknown>)[key] : undefined;
  return typeof value === 'boolean' ? value : fallback;
};

export const fullName = (p: { firstName: string; lastName: string }) =>
  p.lastName ? `${p.firstName} ${p.lastName}` : p.firstName;

// ---------- people ----------

interface PersonRow {
  id: string;
  first_name: string;
  last_name: string;
  photo_uri: string | null;
  avatar_color: string | null;
  avatar_icon: string | null;
  bday_month: number | null;
  bday_day: number | null;
  bday_year: number | null;
  notes: string;
  city_name: string | null;
  city_region: string | null;
  lat: number | null;
  lon: number | null;
  has_clock: number;
}

const PERSON_SELECT = `
  SELECT p.*, EXISTS (SELECT 1 FROM clocks c WHERE c.person_id = p.id) AS has_clock
  FROM people p`;

function toPerson(r: PersonRow, groupIds: string[]): Person {
  return {
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name,
    photoUri: r.photo_uri,
    avatarColor: r.avatar_color,
    avatarIcon: r.avatar_icon,
    birthday:
      r.bday_month !== null && r.bday_day !== null
        ? { month: r.bday_month, day: r.bday_day, year: r.bday_year }
        : null,
    notes: r.notes,
    city:
      r.city_name !== null && r.lat !== null && r.lon !== null
        ? { name: r.city_name, region: r.city_region ?? '', lat: r.lat, lon: r.lon }
        : null,
    groupIds,
    hasClock: r.has_clock === 1,
  };
}

export async function listPeople(db: SQLiteDatabase): Promise<Person[]> {
  const rows = await db.getAllAsync<PersonRow>(
    `${PERSON_SELECT} ORDER BY p.first_name COLLATE NOCASE, p.last_name COLLATE NOCASE`,
  );
  const links = await db.getAllAsync<{ person_id: string; group_id: string }>('SELECT * FROM person_groups');
  const byPerson = new Map<string, string[]>();
  for (const l of links) byPerson.set(l.person_id, [...(byPerson.get(l.person_id) ?? []), l.group_id]);
  return rows.map((r) => toPerson(r, byPerson.get(r.id) ?? []));
}

export async function getPerson(db: SQLiteDatabase, id: string): Promise<Person | null> {
  const row = await db.getFirstAsync<PersonRow>(`${PERSON_SELECT} WHERE p.id = ?`, [id]);
  if (!row) return null;
  const links = await db.getAllAsync<{ group_id: string }>('SELECT group_id FROM person_groups WHERE person_id = ?', [id]);
  return toPerson(row, links.map((l) => l.group_id));
}

export async function getFieldValues(db: SQLiteDatabase, personId: string): Promise<Record<string, string>> {
  const rows = await db.getAllAsync<{ field_id: string; value: string }>(
    'SELECT field_id, value FROM field_values WHERE person_id = ?',
    [personId],
  );
  return Object.fromEntries(rows.map((r) => [r.field_id, r.value]));
}

export async function savePerson(
  db: SQLiteDatabase,
  person: Omit<Person, 'hasClock'>,
  values: Record<string, string>,
): Promise<void> {
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO people (id, first_name, last_name, photo_uri, avatar_color, avatar_icon, bday_month, bday_day, bday_year, notes,
                           city_name, city_region, lat, lon, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         first_name = excluded.first_name, last_name = excluded.last_name, photo_uri = excluded.photo_uri,
         avatar_color = excluded.avatar_color, avatar_icon = excluded.avatar_icon,
         bday_month = excluded.bday_month, bday_day = excluded.bday_day, bday_year = excluded.bday_year,
         notes = excluded.notes, city_name = excluded.city_name, city_region = excluded.city_region,
         lat = excluded.lat, lon = excluded.lon, updated_at = excluded.updated_at`,
      [
        person.id,
        person.firstName,
        person.lastName,
        person.photoUri,
        person.avatarColor,
        person.avatarIcon,
        person.birthday?.month ?? null,
        person.birthday?.day ?? null,
        person.birthday?.year ?? null,
        person.notes,
        person.city?.name ?? null,
        person.city?.region ?? null,
        person.city?.lat ?? null,
        person.city?.lon ?? null,
        now,
        now,
      ],
    );
    await db.runAsync('DELETE FROM person_groups WHERE person_id = ?', [person.id]);
    for (const g of person.groupIds) {
      await db.runAsync('INSERT INTO person_groups (person_id, group_id) VALUES (?, ?)', [person.id, g]);
    }
    for (const [fieldId, value] of Object.entries(values)) {
      if (value.trim() === '') {
        await db.runAsync('DELETE FROM field_values WHERE person_id = ? AND field_id = ?', [person.id, fieldId]);
      } else {
        await db.runAsync(
          `INSERT INTO field_values (person_id, field_id, value) VALUES (?, ?, ?)
           ON CONFLICT(person_id, field_id) DO UPDATE SET value = excluded.value`,
          [person.id, fieldId, value],
        );
      }
    }
  });
}

export async function deletePerson(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM people WHERE id = ?', [id]);
}

// ---------- groups ----------

export const listGroups = (db: SQLiteDatabase) =>
  db.getAllAsync<Group>('SELECT id, name, color FROM groups ORDER BY name COLLATE NOCASE');

export async function createGroup(db: SQLiteDatabase, name: string): Promise<Group> {
  const existing = await db.getFirstAsync<Group>('SELECT id, name, color FROM groups WHERE name = ? COLLATE NOCASE', [name]);
  if (existing) return existing;
  const group = { id: newId(), name, color: null };
  await db.runAsync('INSERT INTO groups (id, name) VALUES (?, ?)', [group.id, group.name]);
  return group;
}

export const renameGroup = (db: SQLiteDatabase, id: string, name: string) =>
  db.runAsync('UPDATE groups SET name = ? WHERE id = ?', [name, id]);

export const setGroupColor = (db: SQLiteDatabase, id: string, color: string | null) =>
  db.runAsync('UPDATE groups SET color = ? WHERE id = ?', [color, id]);

export const deleteGroup = (db: SQLiteDatabase, id: string) => db.runAsync('DELETE FROM groups WHERE id = ?', [id]);

// ---------- fields ----------

export async function listFields(db: SQLiteDatabase): Promise<Field[]> {
  const rows = await db.getAllAsync<{
    id: string;
    label: string;
    kind: 'prefab' | 'custom';
    prefab_key: string | null;
    icon: string | null;
    enabled: number;
    sort: number;
  }>('SELECT * FROM fields ORDER BY sort, label');
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    kind: r.kind,
    prefabKey: r.prefab_key,
    icon: r.icon,
    enabled: r.enabled === 1,
    sort: r.sort,
  }));
}

export const setFieldEnabled = (db: SQLiteDatabase, id: string, enabled: boolean) =>
  db.runAsync('UPDATE fields SET enabled = ? WHERE id = ?', [enabled ? 1 : 0, id]);

export async function addCustomField(db: SQLiteDatabase, label: string): Promise<void> {
  const max = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(sort) AS m FROM fields');
  await db.runAsync('INSERT INTO fields (id, label, kind, prefab_key, enabled, sort) VALUES (?, ?, ?, NULL, 1, ?)', [
    newId(),
    label,
    'custom',
    (max?.m ?? 0) + 1,
  ]);
}

export const renameField = (db: SQLiteDatabase, id: string, label: string) =>
  db.runAsync('UPDATE fields SET label = ? WHERE id = ?', [label, id]);

export const setFieldIcon = (db: SQLiteDatabase, id: string, icon: string | null) =>
  db.runAsync('UPDATE fields SET icon = ? WHERE id = ?', [icon, id]);

export const deleteField = (db: SQLiteDatabase, id: string) =>
  db.runAsync("DELETE FROM fields WHERE id = ? AND kind = 'custom'", [id]);

// ---------- clocks ----------

interface ClockDbRow {
  person_id: string;
  first_name: string;
  last_name: string;
  photo_uri: string | null;
  avatar_color: string | null;
  avatar_icon: string | null;
  amount: number;
  unit: DurationUnit;
  mode: ClockMode;
  cycle_start: string;
  satisfied_on: string | null;
  has_prev: number;
  prev_cycle_start: string | null;
  prev_satisfied_on: string | null;
  alert_custom: number;
  alert_enabled: number;
  alert_lead_days: number;
  alert_leads: string | null;
}

/** A check's own alert times. A row from before the list existed has one time, in the old columns. */
function readLeads(r: ClockDbRow): number[] {
  let leads: unknown = [];
  try {
    leads = JSON.parse(r.alert_leads ?? '[]');
  } catch {
    // Unreadable: treated as empty.
  }
  const list = Array.isArray(leads) ? leads.filter((n): n is number => Number.isInteger(n) && n >= 0) : [];
  return list.length === 0 && r.alert_enabled === 1 ? [r.alert_lead_days] : list;
}

const CLOCK_SELECT = `
  SELECT c.*, p.first_name, p.last_name, p.photo_uri, p.avatar_color, p.avatar_icon
  FROM clocks c JOIN people p ON p.id = c.person_id`;

function toClockRow(r: ClockDbRow): ClockRow {
  return {
    personId: r.person_id,
    firstName: r.first_name,
    lastName: r.last_name,
    photoUri: r.photo_uri,
    avatarColor: r.avatar_color,
    avatarIcon: r.avatar_icon,
    clock: {
      duration: { amount: r.amount, unit: r.unit },
      mode: r.mode,
      cycleStart: r.cycle_start,
      satisfiedOn: r.satisfied_on,
      previous:
        r.has_prev === 1 && r.prev_cycle_start !== null
          ? { cycleStart: r.prev_cycle_start, satisfiedOn: r.prev_satisfied_on }
          : null,
    },
    alertCustom: r.alert_custom === 1,
    alertLeads: readLeads(r),
  };
}

export async function listClocks(db: SQLiteDatabase): Promise<ClockRow[]> {
  return (await db.getAllAsync<ClockDbRow>(CLOCK_SELECT)).map(toClockRow);
}

export async function getClock(db: SQLiteDatabase, personId: string): Promise<ClockRow | null> {
  const row = await db.getFirstAsync<ClockDbRow>(`${CLOCK_SELECT} WHERE c.person_id = ?`, [personId]);
  return row ? toClockRow(row) : null;
}

export async function saveClock(
  db: SQLiteDatabase,
  personId: string,
  clock: Clock,
  alert: { alertCustom: boolean; alertLeads: number[] },
): Promise<void> {
  await db.runAsync(
    `INSERT INTO clocks (person_id, amount, unit, mode, cycle_start, satisfied_on,
                         has_prev, prev_cycle_start, prev_satisfied_on, alert_enabled, alert_lead_days, alert_custom, alert_leads)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(person_id) DO UPDATE SET
       amount = excluded.amount, unit = excluded.unit, mode = excluded.mode,
       cycle_start = excluded.cycle_start, satisfied_on = excluded.satisfied_on,
       has_prev = excluded.has_prev, prev_cycle_start = excluded.prev_cycle_start,
       prev_satisfied_on = excluded.prev_satisfied_on,
       alert_enabled = excluded.alert_enabled, alert_lead_days = excluded.alert_lead_days,
       alert_custom = excluded.alert_custom, alert_leads = excluded.alert_leads`,
    [
      personId,
      clock.duration.amount,
      clock.duration.unit,
      clock.mode,
      clock.cycleStart,
      clock.satisfiedOn,
      clock.previous ? 1 : 0,
      clock.previous?.cycleStart ?? null,
      clock.previous?.satisfiedOn ?? null,
      alert.alertLeads.length > 0 ? 1 : 0,
      alert.alertLeads[0] ?? 0,
      alert.alertCustom ? 1 : 0,
      JSON.stringify(alert.alertLeads),
    ],
  );
}

export const deleteClock = (db: SQLiteDatabase, personId: string) =>
  db.runAsync('DELETE FROM clocks WHERE person_id = ?', [personId]);

// ---------- settings ----------

/** Alert settings as stored, with the one default check alert of older versions turned into the list. */
function readAlerts(stored: unknown): AlertSettings {
  const { checkAlert, checkLead, ...rest } = (stored ?? {}) as Partial<AlertSettings> & { checkAlert?: boolean; checkLead?: number };
  const alerts = { ...DEFAULT_SETTINGS.alerts, ...rest };
  if (!Array.isArray(rest.checkLeads) && checkAlert) alerts.checkLeads = [checkLead ?? 0];
  return alerts;
}

export async function getSettings(db: SQLiteDatabase): Promise<AppSettings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const stored: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      stored[r.key] = JSON.parse(r.value);
    } catch {
      // An unreadable value falls back to its default.
    }
  }
  return {
    alerts: readAlerts(stored.alerts),
    holidaySets: { ...DEFAULT_SETTINGS.holidaySets, ...(stored.holidaySets as object) },
    clockList: { ...DEFAULT_SETTINGS.clockList, ...(stored.clockList as object), groupColor: readGroupColorMode((stored.clockList as { groupColor?: unknown } | undefined)?.groupColor) },
    peopleList: { rings: readFlag(stored.peopleList, 'rings', true) },
    taskList: { rings: readFlag(stored.taskList, 'rings', true) },
    calendar: { ...DEFAULT_SETTINGS.calendar, ...(stored.calendar as object) },
    theme: readTheme(stored.theme),
    savedThemes: readSavedThemes(stored.savedThemes),
    savedColors: readSavedColors(stored.savedColors),
    recentColors: readRecentColors(stored.recentColors),
    holdHintSeen: stored.holdHintSeen === true,
    occasionList: { nameMode: readNameMode((stored.occasionList as { nameMode?: unknown } | undefined)?.nameMode, 'full') },
    sound: readSound(stored.sound),
    volume: readVolume(stored.volume),
  };
}

export async function setSetting<K extends keyof AppSettings>(
  db: SQLiteDatabase,
  key: K,
  value: AppSettings[K],
): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)],
  );
}

/** Remember a color of their own that a person or task was just saved with. A theme tone, or none, is not remembered. */
export async function noteColorUsed(db: SQLiteDatabase, color: string | null): Promise<void> {
  if (!color) return;
  const recent = (await getSettings(db)).recentColors;
  const next = withRecentColor(recent, color);
  if (next !== recent) await setSetting(db, 'recentColors', next);
}
