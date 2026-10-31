// Self Pro on the server: who has it, the RevenueCat webhook that keeps it current, and the
// counter that caps free AI calls. The rules themselves live in src/features/billing/domain.ts.
import { v } from 'convex/values';

import { applyEvent, eventUserIds, FREE_ONBOARDING_SUGGESTIONS, isPro, type RevenueCatEvent } from '../src/features/billing/domain';
import type { Entitlement } from '../src/features/billing/model';
import type { Id } from './_generated/dataModel';
import { internalMutation, internalQuery, type QueryCtx } from './_generated/server';

const ONBOARDING_SUGGESTIONS = 'onboarding-suggestions';

// Tables made with userTable() lose their field types here, so the row's shape is stated.
type EntitlementDoc = Entitlement & { _id: Id<'entitlements'> };

export async function entitlementOf(ctx: QueryCtx, userId: Id<'users'>): Promise<EntitlementDoc | null> {
  return (await ctx.db
    .query('entitlements')
    .withIndex('by_user_uuid', (q) => q.eq('userId', userId).eq('id', 'pro'))
    .unique()) as EntitlementDoc | null;
}

/** Pro for real, or for everyone while testing (PRO_FOR_ALL=1 on a dev deployment), or a demo account (it shows everything). */
export async function proFor(ctx: QueryCtx, userId: Id<'users'>): Promise<{ pro: boolean; why: 'all' | 'demo' | 'paid' | null }> {
  if (process.env.PRO_FOR_ALL === '1') return { pro: true, why: 'all' };
  if ((await ctx.db.get(userId))?.isAnonymous === true) return { pro: true, why: 'demo' };
  const paid = isPro(await entitlementOf(ctx, userId), Date.now());
  return { pro: paid, why: paid ? 'paid' : null };
}

export const status = internalQuery({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => (await proFor(ctx, userId)).pro,
});

/** Spend one of the free onboarding suggestions; false once they're used up. Pro is unlimited. */
export const useOnboardingSuggestion = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    if ((await proFor(ctx, userId)).pro) return true;
    const row = await ctx.db
      .query('usage')
      .withIndex('by_user_uuid', (q) => q.eq('userId', userId).eq('id', ONBOARDING_SUGGESTIONS))
      .unique();
    const used = (row?.count as number | undefined) ?? 0;
    if (used >= FREE_ONBOARDING_SUGGESTIONS) return false;
    const now = Date.now();
    if (row) await ctx.db.patch(row._id, { count: used + 1, updatedAt: now });
    else await ctx.db.insert('usage', { id: ONBOARDING_SUGGESTIONS, count: 1, updatedAt: now, userId });
    return true;
  },
});

/**
 * Apply one RevenueCat webhook event. Deliveries can repeat (dedupe by event id) and arrive late
 * (applyEvent ignores anything older than the last applied). Returns what happened, for logs.
 */
export const handleRevenueCatEvent = internalMutation({
  args: { event: v.any() },
  handler: async (ctx, args) => {
    const e = (args.event ?? {}) as RevenueCatEvent;
    if (!e.id) return 'ignored: no event id';
    const seen = await ctx.db.query('revenuecat_events').withIndex('by_event', (q) => q.eq('eventId', e.id!)).first();
    if (seen) return 'duplicate';
    const now = Date.now();
    await ctx.db.insert('revenuecat_events', { eventId: e.id, receivedAt: now });

    // Purchases.logIn sets our Convex user id as the RevenueCat app user id.
    let userId: Id<'users'> | null = null;
    for (const candidate of eventUserIds(e)) {
      const id = ctx.db.normalizeId('users', candidate);
      if (id && (await ctx.db.get(id))) {
        userId = id;
        break;
      }
    }
    if (!userId) {
      console.warn(`RevenueCat ${e.type} ${e.id}: no matching user`);
      return 'no matching user';
    }

    const row = await entitlementOf(ctx, userId);
    const prev = row ? ({ active: row.active, expiresAt: row.expiresAt, productId: row.productId, store: row.store, periodType: row.periodType, lastEventAt: row.lastEventAt } satisfies Omit<Entitlement, 'id' | 'updatedAt'>) : null;
    const next = applyEvent(prev, e, now);
    if (!next) return 'unchanged';
    if (row) await ctx.db.patch(row._id, { ...next, updatedAt: now });
    else await ctx.db.insert('entitlements', { id: 'pro', ...next, updatedAt: now, userId });
    return next.active ? 'pro on' : 'pro off';
  },
});
