import type { SQLiteDatabase } from 'expo-sqlite';
import { useMemo, useSyncExternalStore } from 'react';
import { type AppSettings, getSettings, setSetting } from '../db/repo';
import { changed, useQuery } from '../db/store';

/**
 * Settings, shown as changed the instant they are changed.
 *
 * A switch on a list (names, rings, whose loops) should answer the press at once. Going by the database alone,
 * the press waited for the write and then for every open screen's reload ahead of it. So the new value is
 * held here and the screen is drawn from it straight away; the write follows, and the held value is let go
 * once the reload has had time to land.
 */
const RELOAD_MS = 1500;

type Early = { [K in keyof AppSettings]?: AppSettings[K] };
let early: Early = {};
const marks = new Map<keyof AppSettings, object>();
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};

/** The settings, with any change not yet reloaded already in place. Undefined until first read. */
export function useSettings(): AppSettings | undefined {
  const stored = useQuery(getSettings);
  const ahead = useSyncExternalStore(watch, () => early);
  return useMemo(() => (stored ? { ...stored, ...ahead } : undefined), [stored, ahead]);
}

/** Change one setting: seen at once, then saved. */
export async function saveSetting<K extends keyof AppSettings>(db: SQLiteDatabase, key: K, value: AppSettings[K]): Promise<void> {
  const mark = {};
  marks.set(key, mark);
  early = { ...early, [key]: value };
  tell();
  await setSetting(db, key, value);
  changed();
  setTimeout(() => {
    // A later change to the same setting is still on its way: leave it.
    if (marks.get(key) !== mark) return;
    marks.delete(key);
    const { [key]: _done, ...rest } = early;
    early = rest as Early;
    tell();
  }, RELOAD_MS);
}
