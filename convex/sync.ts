// The app's whole server surface: one reactive read of the signed-in person's live rows, and one
// batched write. Business rules stay in each feature's repo.ts; this applies their ops in one
// transaction. Every read and write is scoped to the caller: rows are stamped with userId here,
// never by the app, and a row that belongs to someone else is as good as missing.
import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';

import { canAddIdentity, FREE_IDENTITIES, grantedEntitlement } from '../src/features/billing/domain';
import { validSteps } from '../src/features/days/domain';
import { MAX_STEPS } from '../src/features/days/model';
import { matches, type Op, type Row, type Tables } from '../src/shared/db/ops';
import { isTableName, SERVER_TABLES, softDeleted, TABLE_NAMES, type TableName } from '../src/shared/db/schema';
import { proFor } from './billing';
import type { Doc, Id } from './_generated/dataModel';
import { mutation, type MutationCtx, query, type QueryCtx } from './_generated/server';

const table = v.string();
const cells = v.record(v.string(), v.any());
const op = v.union(
  v.object({ op: v.literal('insert'), table, row: cells }),
  v.object({ op: v.literal('patch'), table, id: v.string(), set: cells }),
  v.object({ op: v.literal('patchWhere'), table, where: cells, set: cells }),
  v.object({ op: v.literal('upsert'), table, id: v.string(), set: cells, create: cells }),
);

type UserId = Id<'users'>;
type AppDoc = Doc<TableName>;

/** A table the app may write: known, and not one the server keeps (entitlements, usage). */
function checked(name: string): TableName {
  if (!isTableName(name)) throw new Error(`Unknown table ${name}`);
  if (SERVER_TABLES.includes(name)) throw new Error(`${name} can't be written from the app`);
  return name;
}

export async function requireUser(ctx: QueryCtx): Promise<UserId> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error('Not signed in');
  return userId;
}

/** A row as the app sees it: Convex's _id, _creationTime and the owner left out. */
function strip(doc: AppDoc): Row {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { _id, _creationTime, userId, ...row } = doc;
  return row as Row;
}

/** The owner and the Convex fields can't be written from the app. */
function writable(cells: Record<string, unknown>) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { userId, _id, _creationTime, ...rest } = cells;
  return rest;
}

// Dynamic table names don't narrow Convex's per-table types; the schema still validates every write.
type Q = { eq: (f: string, x: unknown) => Q };
type AnyDb = {
  query: (t: TableName) => any;
  insert: (t: TableName, row: any) => Promise<Id<TableName>>;
  patch: (id: Id<TableName>, set: any) => Promise<void>;
  delete: (id: Id<TableName>) => Promise<void>;
};
const dbOf = (ctx: QueryCtx | MutationCtx) => ctx.db as unknown as AnyDb;

async function byId(ctx: QueryCtx, userId: UserId, t: TableName, id: string): Promise<AppDoc | null> {
  return dbOf(ctx)
    .query(t)
    .withIndex('by_user_uuid', (q: Q) => q.eq('userId', userId).eq('id', id))
    .unique();
}

/** Every row of the person's table, soft-deleted ones included. */
export async function allRows(ctx: QueryCtx, userId: UserId, t: TableName, limit?: number): Promise<AppDoc[]> {
  const q = dbOf(ctx)
    .query(t)
    .withIndex('by_user_uuid', (q: Q) => q.eq('userId', userId));
  return limit ? q.take(limit) : q.collect();
}

async function liveRows(ctx: QueryCtx, userId: UserId, t: TableName): Promise<AppDoc[]> {
  // Tables without soft deletes (settings, entitlements, usage) have no by_user_deleted index.
  if (!softDeleted(t)) return allRows(ctx, userId, t);
  return dbOf(ctx)
    .query(t)
    .withIndex('by_user_deleted', (q: Q) => q.eq('userId', userId).eq('deletedAt', null))
    .collect();
}

/** Every live row of every table, or null when signed out. Small enough for one person; the client derives the rest. */
export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const out: Tables = {};
    for (const t of TABLE_NAMES) out[t] = (await liveRows(ctx, userId, t)).map(strip);
    // Demo accounts and PRO_FOR_ALL count as Pro on the server, so the app sees them as Pro too.
    const { why } = await proFor(ctx, userId);
    if (why === 'demo' || why === 'all') {
      out.entitlements = [grantedEntitlement(why === 'demo' ? 'DEMO' : 'DEV')];
    }
    return out;
  },
});

/** Every row including soft-deleted ones, for a backup that restores exactly. */
export const dump = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUser(ctx);
    const out: Tables = {};
    for (const t of TABLE_NAMES) out[t] = (await allRows(ctx, userId, t)).map(strip);
    return out;
  },
});

/** A day's steps forward are a whole number from 0 to MAX_STEPS (null: not rated yet). */
function checkSteps(t: TableName, row: Record<string, unknown>) {
  if ((t !== 'days' && t !== 'identity_steps') || !('steps' in row)) return;
  if (!validSteps(row.steps, t === 'days')) throw new ConvexError(`Steps are a whole number from 0 to ${MAX_STEPS}.`);
}

/** Apply a batch of ops, all or nothing. */
export const apply = mutation({
  args: { ops: v.array(op) },
  handler: async (ctx, { ops }) => {
    const userId = await requireUser(ctx);
    const db = dbOf(ctx);
    // Free-plan limits, checked only when a batch needs them. The app gates first; this stops tampering.
    let pro: boolean | null = null;
    const isProUser = async () => (pro ??= (await proFor(ctx, userId)).pro);
    let identities: number | null = null;
    for (const o of ops as Op[]) {
      const t = checked(o.table);
      // A batch can arrive twice (resent after the app closed before the reply), so an insert of a
      // row that's already there is skipped. Checked first, so a replay never trips a free limit.
      if (o.op === 'insert' && (await byId(ctx, userId, t, o.row.id as string))) continue;
      if (o.op === 'insert' && t === 'identities') {
        identities ??= (await liveRows(ctx, userId, 'identities')).length;
        if (!canAddIdentity(identities, await isProUser())) throw new ConvexError(`Free accounts can have up to ${FREE_IDENTITIES} identities.`);
        identities++;
      }
      if (o.op === 'insert' && t === 'day_goals' && !(await isProUser())) throw new ConvexError('Targets from trackers are part of Self Pro.');
      checkSteps(t, o.op === 'insert' ? o.row : o.op === 'upsert' ? { ...o.create, ...o.set } : o.set);
      if (o.op === 'insert') {
        await db.insert(t, { ...writable(o.row), userId });
      } else if (o.op === 'patch' || o.op === 'upsert') {
        const doc = await byId(ctx, userId, t, o.id);
        if (doc) await db.patch(doc._id, writable(o.set));
        else if (o.op === 'upsert') await db.insert(t, { ...writable(o.create), ...writable(o.set), id: o.id, userId });
      } else {
        // Live rows come straight from an index; anything else scans the person's table, which is small.
        const docs = o.where.deletedAt === null && softDeleted(t) ? await liveRows(ctx, userId, t) : await allRows(ctx, userId, t);
        for (const doc of docs) if (matches(doc, o.where)) await db.patch(doc._id, writable(o.set));
      }
    }
  },
});

const CLEAR_BATCH = 2000;

/** Delete up to a batch of the person's rows in a table. Call until it returns true. */
export const clearTable = mutation({
  args: { table },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const docs = await allRows(ctx, userId, checked(args.table), CLEAR_BATCH);
    for (const d of docs) await dbOf(ctx).delete(d._id);
    return docs.length < CLEAR_BATCH;
  },
});

/** Insert rows as they are (restores and demo data). */
export const insertMany = mutation({
  args: { table, rows: v.array(cells) },
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const t = checked(args.table);
    for (const row of args.rows) {
      checkSteps(t, row);
      await dbOf(ctx).insert(t, { ...writable(row), userId });
    }
  },
});
