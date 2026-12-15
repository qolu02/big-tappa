import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * A tiny change signal. Every write calls `changed()`, and every screen reading
 * through `useQuery` reloads. Simple, and plenty for a personal-sized database.
 */
let version = 0;
const listeners = new Set<() => void>();

export function changed(): void {
  version++;
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useDataVersion = () => useSyncExternalStore(subscribe, () => version);

/** Load something from the database and keep it fresh as data changes. */
export function useQuery<T>(load: (db: SQLiteDatabase) => Promise<T>, deps: unknown[] = []): T | undefined {
  const db = useSQLiteContext();
  const v = useDataVersion();
  const [value, setValue] = useState<T>();
  useEffect(() => {
    let live = true;
    load(db).then((result) => {
      if (live) setValue(result);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, v, ...deps]);
  return value;
}
