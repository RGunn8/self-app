// Device-local tables, for features whose data isn't on the server yet: one JSON value per table
// in the key-value store, loaded once and written back on every change. A feature wraps one of
// these in its store.ts and writes through its repo.ts, so moving it to an API touches only those.
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';

export function localTable<T extends { id: string }>(key: string, order?: (a: T, b: T) => number) {
  const load = (): T[] => {
    try {
      const raw = Storage.getItemSync(key);
      const rows: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(rows) ? (rows as T[]) : [];
    } catch {
      return [];
    }
  };
  const useRows = create<{ rows: T[] }>(() => ({ rows: load() }));
  /** Replace the rows and save them. */
  const setRows = (update: (rows: T[]) => T[]) => {
    const next = update(useRows.getState().rows);
    const rows = order ? [...next].sort(order) : next;
    useRows.setState({ rows });
    Storage.setItem(key, JSON.stringify(rows)).catch(() => {});
  };
  return { useRows, setRows, getRows: () => useRows.getState().rows };
}
