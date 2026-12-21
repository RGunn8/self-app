// The Convex connection and the one write path. Every repo turns its change into ops and pushes them;
// the same ops patch the cached snapshot right away, so screens update before the server answers.
import { api } from '@convex/_generated/api';
import { ConvexReactClient } from 'convex/react';

import { type Batch, enqueue, pendingBatches, settle } from '@/shared/db/offline';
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

/**
 * Send a batch of writes as one transaction, shown optimistically until the server confirms.
 * Kept in the outbox until then, so it survives the app closing without a connection.
 */
export function push(ops: Op[]) {
  if (ops.length === 0) return;
  send(enqueue(ops));
  onPushed(ops);
}

// Lets the snapshot store show a write while it's running on the cached copy (offline, before
// Convex has a result for the optimistic update to patch). Same hook pattern as onWriteError.
let onPushed: (ops: Op[]) => void = () => {};
export const setPushListener = (listener: (ops: Op[]) => void) => {
  onPushed = listener;
};

const inFlight = new Set<string>();

// Convex holds a mutation until it reaches the server, however long that takes; it only settles
// once the server has answered. The outbox copy covers the app being closed before then.
function send({ id, ops }: Batch) {
  inFlight.add(id);
  convex()
    .mutation(api.sync.apply, { ops }, {
      optimisticUpdate: (store) => {
        const current = store.getQuery(api.sync.snapshot, {});
        if (current) store.setQuery(api.sync.snapshot, {}, applyOps(current, ops));
      },
    })
    .then(
      () => settle(id),
      // Refused (e.g. a free-plan limit): Convex rolls the change back; say so rather than fail silently.
      (e) => {
        settle(id);
        onWriteError(e);
      },
    )
    .finally(() => inFlight.delete(id));
}

/** Send writes left over from an earlier session. Safe to repeat: the server skips rows it already has. */
export function resendPending() {
  for (const batch of pendingBatches()) if (!inFlight.has(batch.id)) send(batch);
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
