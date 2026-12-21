// The signed-in account: who it is, and deleting it with everything it owns.
import { getAuthUserId } from '@convex-dev/auth/server';
import { v } from 'convex/values';

import { TABLE_NAMES } from '../src/shared/db/schema';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalMutation, mutation, type MutationCtx, query } from './_generated/server';
import { allRows, requireUser } from './sync';

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const user = await ctx.db.get(userId);
    return user ? { email: user.email ?? null, isAnonymous: user.isAnonymous === true } : null;
  },
});

const BATCH = 4000;

/**
 * Delete up to `budget` of the user's rows; once none are left, the account itself: sessions,
 * refresh tokens, logins, sign-in rate limits and the user. Returns how much budget is left, or -1 when there's more to do.
 */
async function deleteUser(ctx: MutationCtx, userId: Id<'users'>, budget: number): Promise<number> {
  for (const t of TABLE_NAMES) {
    const rows = await allRows(ctx, userId, t, budget);
    for (const r of rows) await ctx.db.delete(r._id);
    budget -= rows.length;
    if (budget <= 0) return -1;
  }
  for (const session of await ctx.db.query('authSessions').withIndex('userId', (q) => q.eq('userId', userId)).collect()) {
    for (const token of await ctx.db.query('authRefreshTokens').withIndex('sessionId', (q) => q.eq('sessionId', session._id)).collect()) {
      await ctx.db.delete(token._id);
    }
    await ctx.db.delete(session._id);
  }
  for (const account of await ctx.db.query('authAccounts').withIndex('userIdAndProvider', (q) => q.eq('userId', userId)).collect()) {
    for (const code of await ctx.db.query('authVerificationCodes').withIndex('accountId', (q) => q.eq('accountId', account._id)).collect()) {
      await ctx.db.delete(code._id);
    }
    // Failed password sign-ins are counted per account id.
    for (const limit of await ctx.db.query('authRateLimits').withIndex('identifier', (q) => q.eq('identifier', account._id)).collect()) {
      await ctx.db.delete(limit._id);
    }
    await ctx.db.delete(account._id);
  }
  // Safe to repeat: a retried delete finds the user already gone.
  if (await ctx.db.get(userId)) await ctx.db.delete(userId);
  return budget;
}

/** Delete the caller's data, a batch at a time; returns true while more remains, then removes the account. */
export const deleteAccount = mutation({
  args: {},
  handler: async (ctx) => (await deleteUser(ctx, await requireUser(ctx), BATCH)) < 0,
});

const DEMO_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Remove demo (anonymous) accounts older than a week, oldest first. Each run does a batch and
 * schedules itself again until none are left, so a backlog clears without one huge transaction.
 */
export const cleanUpDemos = internalMutation({
  args: { cursor: v.optional(v.number()) },
  handler: async (ctx, { cursor }) => {
    const cutoff = Date.now() - DEMO_LIFETIME_MS;
    let budget = BATCH;
    const users = ctx.db
      .query('users')
      .withIndex('by_creation_time', (q) => q.gt('_creationTime', cursor ?? 0).lt('_creationTime', cutoff));
    for await (const user of users) {
      if (user.isAnonymous !== true) continue;
      budget = await deleteUser(ctx, user._id, budget);
      if (budget < 0) {
        // Not finished with this one: resume from just before it.
        await ctx.scheduler.runAfter(0, internal.users.cleanUpDemos, { cursor: user._creationTime - 1 });
        return;
      }
    }
  },
});
