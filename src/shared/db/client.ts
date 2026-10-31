// The Convex connection and the one write path. Every repo turns its change into ops and pushes them;
// the same ops patch the cached snapshot right away, so screens update before the server answers.
import { api } from '@convex/_generated/api';
import { ConvexReactClient } from 'convex/react';

import { applyOps, type Op, type Row, type Tables } from '@/shared/db/ops';
import type { TableName } from '@/shared/db/schema';

let client: ConvexReactClient | null = null;

/** The shared client. Throws with a fix when the deployment URL isn't configured. */
export function convex(): ConvexReactClient {
  if (client) return client;
  const url = process.env.EXPO_PUBLIC_CONVEX_URL;
  if (!url) throw new Error('EXPO_PUBLIC_CONVEX_URL isn’t set. Run `npx convex dev` and restart the bundler.');
  client = new ConvexReactClient(url, { unsavedChangesWarning: false });
  return client;
}

// How a failed write is reported. The app sets this to a toast; kept as a hook so this module
// doesn't import UI (which imports the store, which imports this).
let onWriteError: (e: unknown) => void = (e) => console.error('Write failed', e);
export const setWriteErrorHandler = (handler: (e: unknown) => void) => {
  onWriteError = handler;
};

/** Send a batch of writes as one transaction, shown optimistically until the server confirms. */
export function push(ops: Op[]) {
  if (ops.length === 0) return;
  convex()
    .mutation(api.sync.apply, { ops }, {
      optimisticUpdate: (store) => {
        const current = store.getQuery(api.sync.snapshot, {});
        if (current) store.setQuery(api.sync.snapshot, {}, applyOps(current, ops));
      },
    })
    // The optimistic change is rolled back by Convex; say so rather than fail silently.
    .catch((e) => onWriteError(e));
}

/** Every row, soft-deleted ones included (for backups). */
export const dumpAll = (): Promise<Tables> => convex().query(api.sync.dump, {});

const INSERT_CHUNK = 500;

/** Replace the listed tables wholesale: restores and demo data. Not atomic across tables. */
export async function replaceTables(names: readonly TableName[], data: Tables) {
  const c = convex();
  for (const t of names) while (!(await c.mutation(api.sync.clearTable, { table: t })));
  for (const t of names) {
    const rows: Row[] = data[t] ?? [];
    for (let i = 0; i < rows.length; i += INSERT_CHUNK) await c.mutation(api.sync.insertMany, { table: t, rows: rows.slice(i, i + INSERT_CHUNK) });
  }
}
