import { defineTable } from 'convex/server';
import { type Infer, v } from 'convex/values';

import { nullable, userTable } from '@/shared/db/columns';

/**
 * Whether the person has Self Pro. One row per person (id 'pro'), written only by the server from
 * RevenueCat's webhook (convex/billing.ts); the app reads it but can never write it.
 */
export const entitlementFields = v.object({
  id: v.string(),
  active: v.boolean(),
  /** When paid access ends (ms); null for lifetime or while unknown. */
  expiresAt: nullable(v.number()),
  productId: nullable(v.string()),
  store: nullable(v.string()),
  /** RevenueCat's period_type: TRIAL, INTRO, NORMAL, PROMOTIONAL, PREPAID. */
  periodType: nullable(v.string()),
  /** event_timestamp_ms of the last event applied, so older events arriving late are ignored. */
  lastEventAt: v.number(),
  updatedAt: v.number(),
});

/** Server-kept counters per person, e.g. AI calls used ('onboarding-suggestions', 'tracker-suggestions'). */
export const usageFields = v.object({
  id: v.string(),
  count: v.number(),
  updatedAt: v.number(),
});

export const entitlements = userTable(entitlementFields);
export const usage = userTable(usageFields);

/** RevenueCat event ids already applied: deliveries can repeat. Server-only, not per person. */
export const revenuecatEvents = defineTable({ eventId: v.string(), receivedAt: v.number() }).index('by_event', ['eventId']);

export type Entitlement = Infer<typeof entitlementFields>;
