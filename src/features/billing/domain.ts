// Self Pro: who has it, what free includes, and how RevenueCat's webhook events change access.
// Pure, so the server (convex/billing.ts) and the app share one set of rules.
import type { Entitlement } from '@/features/billing/model';

export const FREE_IDENTITIES = 3;
/** Onboarding identity suggestions are capped for everyone: each call costs money. */
export const FREE_ONBOARDING_SUGGESTIONS = 3;
/** Tracker suggestions for an identity are capped for everyone: each call costs money. */
export const FREE_TRACKER_SUGGESTIONS = 3;
export const PRO_ENTITLEMENT = 'pro';
/** A little slack past expiry, for renewals that land a few minutes late. */
const GRACE_MS = 60 * 60 * 1000;

export type ProFeature = 'onboarding' | 'identities' | 'trackers' | 'suggestions' | 'insights';

export function isPro(e: Pick<Entitlement, 'active' | 'expiresAt'> | null, now: number): boolean {
  return !!e && e.active && (e.expiresAt === null || e.expiresAt + GRACE_MS > now);
}

export const canAddIdentity = (liveIdentities: number, pro: boolean) => pro || liveIdentities < FREE_IDENTITIES;

/** Pro that wasn't bought: demo accounts ('DEMO') and PRO_FOR_ALL test deployments ('DEV'). */
export const grantedEntitlement = (store: 'DEMO' | 'DEV'): Entitlement => ({
  id: PRO_ENTITLEMENT,
  active: true,
  expiresAt: null,
  productId: null,
  store,
  periodType: null,
  lastEventAt: 0,
  updatedAt: 0,
});

// ── RevenueCat webhook events ─────────────────────────────────────────────────────────────────
// https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields
// Fields are parsed defensively: RevenueCat says any of them may be missing or null, and new
// fields and types can appear without notice.

export interface RevenueCatEvent {
  id?: string;
  type?: string;
  app_user_id?: string | null;
  original_app_user_id?: string | null;
  aliases?: string[] | null;
  entitlement_ids?: string[] | null;
  product_id?: string | null;
  period_type?: string | null;
  expiration_at_ms?: number | null;
  grace_period_expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
  store?: string | null;
}

/** Types that start or extend access. */
const GRANTS = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE', 'PRODUCT_CHANGE', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED', 'TEMPORARY_ENTITLEMENT_GRANT']);
/** Types after which access continues until the period ends (RevenueCat: don't revoke on these). */
const CONTINUES = new Set(['CANCELLATION', 'BILLING_ISSUE', 'SUBSCRIPTION_PAUSED']);
const TEMPORARY_MS = 24 * 60 * 60 * 1000;

/** Every id RevenueCat may know the person by; ours is the Convex user id set with Purchases.logIn. */
export const eventUserIds = (e: RevenueCatEvent) => [...new Set([e.app_user_id, e.original_app_user_id, ...(e.aliases ?? [])].filter((x): x is string => !!x))];

export type EntitlementChange = Omit<Entitlement, 'id' | 'updatedAt'>;

/**
 * The entitlement after an event, or null when the event doesn't change it: not about Pro,
 * older than the last one applied, or a type that carries no access (TEST, experiments, …).
 * Only EXPIRATION ends access; cancellations and billing issues keep it until it expires.
 */
export function applyEvent(prev: EntitlementChange | null, e: RevenueCatEvent, now: number): EntitlementChange | null {
  const type = e.type ?? '';
  const at = e.event_timestamp_ms ?? now;
  if (prev && at < prev.lastEventAt) return null;
  const aboutPro = type === 'TEMPORARY_ENTITLEMENT_GRANT' || (e.entitlement_ids ?? []).includes(PRO_ENTITLEMENT);
  if (!aboutPro) return null;
  const base = {
    productId: e.product_id ?? prev?.productId ?? null,
    store: e.store ?? prev?.store ?? null,
    periodType: e.period_type ?? prev?.periodType ?? null,
    lastEventAt: at,
  };
  if (GRANTS.has(type)) {
    const expiresAt = type === 'TEMPORARY_ENTITLEMENT_GRANT' ? at + TEMPORARY_MS : (e.expiration_at_ms ?? null);
    return { ...base, active: true, expiresAt };
  }
  if (CONTINUES.has(type)) {
    const expiresAt = type === 'BILLING_ISSUE' ? (e.grace_period_expiration_at_ms ?? e.expiration_at_ms ?? prev?.expiresAt ?? null) : (e.expiration_at_ms ?? prev?.expiresAt ?? null);
    return { ...base, active: prev?.active ?? true, expiresAt };
  }
  if (type === 'EXPIRATION') return { ...base, active: false, expiresAt: e.expiration_at_ms ?? prev?.expiresAt ?? null };
  return null;
}
