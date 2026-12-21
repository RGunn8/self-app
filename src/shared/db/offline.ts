// What survives the app being closed without a connection: the last snapshot (so the app opens
// offline) and the writes the server hasn't confirmed yet (so they're sent on the next launch).
// Both belong to one account and are keyed by its user id, so nobody else's data is ever loaded.
import Storage from 'expo-sqlite/kv-store';

import type { Op, Tables } from '@/shared/db/ops';

const PREFIX = 'offline:';

export interface Batch {
  id: string;
  ops: Op[];
}

let owner: string | null = null;
const key = (what: 'snapshot' | 'outbox') => `${PREFIX}${owner}:${what}`;

function read<T>(k: string): T | null {
  try {
    const raw = Storage.getItemSync(k);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Whose data is cached from now on: the user id in the session token, or null when signed out. */
export function setOfflineOwner(userId: string | null) {
  owner = userId;
}

/** The user id from a Convex Auth JWT (`sub` is "userId|sessionId"). */
export function userIdOfToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.sub === 'string' ? payload.sub.split('|')[0] : null;
  } catch {
    return null;
  }
}

export const cachedSnapshot = (): Tables | null => (owner ? read<Tables>(key('snapshot')) : null);

let pendingSave: Tables | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

/** Keep the latest snapshot for the next launch. Coalesced: big histories make this a few MB of JSON. */
export function cacheSnapshot(tables: Tables) {
  if (!owner) return;
  pendingSave = tables;
  saveTimer ??= setTimeout(flushSnapshot, 2000);
}

/** Write a pending snapshot now (the app is going to the background). */
export function flushSnapshot() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  if (!owner || !pendingSave) return;
  try {
    Storage.setItemSync(key('snapshot'), JSON.stringify(pendingSave));
  } catch (e) {
    console.warn('Couldn’t cache the snapshot', e);
  }
  pendingSave = null;
}

/** Writes not yet confirmed by the server, oldest first. */
export const pendingBatches = (): Batch[] => (owner ? (read<Batch[]>(key('outbox')) ?? []) : []);

function writeOutbox(batches: Batch[]) {
  if (!owner) return;
  if (batches.length === 0) Storage.removeItemSync(key('outbox'));
  else Storage.setItemSync(key('outbox'), JSON.stringify(batches));
}

let n = 0;

/** Record a batch before it's sent, so a closed app can't lose it. */
export function enqueue(ops: Op[]): Batch {
  const batch = { id: `${Date.now()}-${n++}`, ops };
  writeOutbox([...pendingBatches(), batch]);
  return batch;
}

/** The server has answered for this batch (applied, or refused for good). */
export function settle(id: string) {
  writeOutbox(pendingBatches().filter((b) => b.id !== id));
}

/** Forget every account's cached data and unsent writes (sign-out). */
export function clearOffline() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  pendingSave = null;
  try {
    for (const k of Storage.getAllKeysSync()) if (k.startsWith(PREFIX)) Storage.removeItemSync(k);
  } catch (e) {
    console.warn('Couldn’t clear offline data', e);
  }
}
