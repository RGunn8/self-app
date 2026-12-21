// Maya's demo, written in one transaction: one snapshot update for the app instead of dozens.
// Built from the app's own clock and seed, so these are the very rows the app already shows.
import { v } from 'convex/values';

import { DEFAULT_SETTINGS } from '../src/features/settings/model';
import { buildDemo, demoClock, type DemoArgs, demoSettings } from '../src/shared/db/demoData';
import type { TableName } from '../src/shared/db/schema';
import type { Id } from './_generated/dataModel';
import { mutation, type MutationCtx } from './_generated/server';
import { allRows, requireUser } from './sync';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Fill `userId`'s account with the demo. Only into an empty account, so a double tap can't duplicate it. */
async function seedUser(ctx: MutationCtx, userId: Id<'users'>, args: DemoArgs) {
  if (!DAY_KEY.test(args.today) || Math.abs(args.utcOffsetMinutes) > 14 * 60) throw new Error('Bad clock');
  if (args.seed.length < 8 || args.seed.length > 64) throw new Error('Bad seed');
  if ((await allRows(ctx, userId, 'identities', 1)).length > 0) throw new Error('This account already has data');

  // A phone clock far out is ignored; the app's guess is then replaced when the snapshot arrives.
  const now = Math.abs(args.now - Date.now()) < DAY_MS ? args.now : Date.now();
  const tables = buildDemo(demoClock({ ...args, now }));

  // Dynamic table names don't narrow Convex's per-table types; the schema validates every row.
  const db = ctx.db as unknown as { insert: (t: TableName, row: unknown) => Promise<Id<TableName>> };
  for (const [t, rows] of Object.entries(tables) as [TableName, unknown[]][]) {
    for (const row of rows) await db.insert(t, { ...(row as object), userId });
  }

  const settings = (await allRows(ctx, userId, 'settings', 1))[0];
  const patch = demoSettings(now);
  if (settings) await ctx.db.patch(settings._id, patch);
  else await db.insert('settings', { ...DEFAULT_SETTINGS, ...patch, userId });
}

/** Fill the caller's own (empty) account: a new demo, or the dev tools' "Load demo data". */
export const seed = mutation({
  args: { today: v.string(), utcOffsetMinutes: v.number(), now: v.number(), seed: v.string() },
  handler: async (ctx, args) => seedUser(ctx, await requireUser(ctx), args),
});
