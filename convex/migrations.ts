// One-off data migrations, run by hand: `npx convex run migrations:<name>` (add --prod for prod).
import { internalMutation } from './_generated/server';

const BATCH = 4000;

/** Days were called won or lost; now they're rated in steps. Clears the old call and starts every day unrated. Run until it returns 0. */
export const dropDayResult = internalMutation({
  args: {},
  handler: async (ctx) => {
    let cleared = 0;
    for (const doc of await ctx.db.query('days').take(BATCH)) {
      const old = doc as { result?: unknown; steps?: unknown };
      if (old.result === undefined && old.steps !== undefined) continue;
      await ctx.db.patch(doc._id, { result: undefined, steps: old.steps ?? null } as never);
      cleared++;
    }
    return cleared;
  },
});
