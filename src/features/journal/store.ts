// The journal's data, kept on this device only while the backend is being replaced. Everything
// else reads through useJournal and writes through repo.ts, so swapping this for an API touches only here.
import type { JournalEntry } from '@/features/journal/model';
import { localTable } from '@/shared/db/local';

const table = localTable<JournalEntry>('journal:v2', (a, b) => b.loggedAt - a.loggedAt);

/** Notes, newest first. */
export const useJournal = <R,>(select: (s: { entries: JournalEntry[] }) => R): R => table.useRows((s) => select({ entries: s.rows }));
export const setEntries = table.setRows;
