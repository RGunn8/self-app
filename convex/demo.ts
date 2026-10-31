// Maya's demo, written in one transaction: one snapshot update for the app instead of dozens.
import { v } from 'convex/values';

import { DEFAULT_SETTINGS } from '../src/features/settings/model';
import { buildDemo } from '../src/shared/db/demoData';
import type { TableName } from '../src/shared/db/schema';
import type { Id } from './_generated/dataModel';
import { mutation } from './_generated/server';
import { allRows, requireUser } from './sync';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Fill the caller's account with the demo. Only into an empty account, so a double tap can't duplicate it. */
export const seed = mutation({
  args: { today: v.string(), utcOffsetMinutes: v.number() },
  handler: async (ctx, { today, utcOffsetMinutes }) => {
    const userId = await requireUser(ctx);
    if (!DAY_KEY.test(today) || Math.abs(utcOffsetMinutes) > 14 * 60) throw new Error('Bad clock');
    if ((await allRows(ctx, userId, 'identities', 1)).length > 0) throw new Error('This account already has data');

    // Local midnight of a day key, in epoch ms: UTC midnight shifted by the person's offset.
    const dayStart = (day: string) => {
      const [y, m, d] = day.split('-').map(Number);
      return Date.UTC(y, m - 1, d) + utcOffsetMinutes * 60_000;
    };
    const now = Date.now();
    const tables = buildDemo({ today, dayStart, now, uuid: () => crypto.randomUUID() });

    // Dynamic table names don't narrow Convex's per-table types; the schema validates every row.
    const db = ctx.db as unknown as { insert: (t: TableName, row: unknown) => Promise<Id<TableName>> };
    for (const [t, rows] of Object.entries(tables) as [TableName, unknown[]][]) {
      for (const row of rows) await db.insert(t, { ...(row as object), userId });
    }

    const settings = (await allRows(ctx, userId, 'settings', 1))[0];
    const patch = { onboardedAt: now, userName: 'Maya', updatedAt: now };
    if (settings) await ctx.db.patch(settings._id, patch);
    else await db.insert('settings', { ...DEFAULT_SETTINGS, ...patch, userId });
  },
});
