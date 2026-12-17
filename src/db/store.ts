import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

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

/**
 * Load something from the database and keep it fresh as data changes.
 *
 * A change only starts a reload; the screen is redrawn when the new result arrives, not at the moment of the
 * change. Redrawing every open screen at once on each write made taps wait on each other.
 */
export function useQuery<T>(load: (db: SQLiteDatabase) => Promise<T>, deps: unknown[] = []): T | undefined {
  const db = useSQLiteContext();
  const [value, setValue] = useState<T>();
  const latest = useRef(load);
  const held = useRef<string | undefined>(undefined);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    let live = true;
    let newest = 0;
    const reload = () => {
      const mine = ++newest;
      latest.current(db).then((result) => {
        // A slower, older read must not replace a newer one.
        if (!live || mine !== newest) return;
        // Most writes leave most queries' answers as they were (a check tapped does not change the people
        // list). The same answer keeps the object already held, so the screen is not redrawn for nothing.
        const text = JSON.stringify(result);
        if (text === held.current) return;
        held.current = text;
        setValue(result);
      });
    };
    reload();
    const unsubscribe = subscribe(reload);
    return () => {
      live = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, ...deps]);
  return value;
}
