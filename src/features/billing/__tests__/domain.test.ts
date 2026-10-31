/// <reference types="jest" />
import { applyEvent, canAddIdentity, type EntitlementChange, eventUserIds, isPro, type RevenueCatEvent } from '@/features/billing/domain';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const t0 = 1_800_000_000_000;
const ev = (type: string, over: Partial<RevenueCatEvent> = {}): RevenueCatEvent => ({
  id: `${type}-${over.event_timestamp_ms ?? t0}`,
  type,
  app_user_id: 'u1',
  entitlement_ids: ['pro'],
  product_id: 'self_pro_yearly',
  period_type: 'NORMAL',
  store: 'APP_STORE',
  event_timestamp_ms: t0,
  expiration_at_ms: t0 + 365 * DAY,
  ...over,
});
const run = (events: RevenueCatEvent[]) => events.reduce<EntitlementChange | null>((prev, e) => applyEvent(prev, e, t0) ?? prev, null);

describe('isPro', () => {
  it('is on while active and before expiry, with an hour of grace', () => {
    expect(isPro({ active: true, expiresAt: t0 + DAY }, t0)).toBe(true);
    expect(isPro({ active: true, expiresAt: t0 }, t0 + 30 * 60_000)).toBe(true);
    expect(isPro({ active: true, expiresAt: t0 }, t0 + 2 * HOUR)).toBe(false);
    expect(isPro({ active: true, expiresAt: null }, t0)).toBe(true);
    expect(isPro({ active: false, expiresAt: t0 + DAY }, t0)).toBe(false);
    expect(isPro(null, t0)).toBe(false);
  });

  it('lets free accounts have three identities', () => {
    expect([0, 2, 3].map((n) => canAddIdentity(n, false))).toEqual([true, true, false]);
    expect(canAddIdentity(10, true)).toBe(true);
  });
});

describe('RevenueCat events', () => {
  it('a trial starts Pro until the trial ends', () => {
    const e = run([ev('INITIAL_PURCHASE', { period_type: 'TRIAL', expiration_at_ms: t0 + 7 * DAY })]);
    expect(e).toMatchObject({ active: true, expiresAt: t0 + 7 * DAY, periodType: 'TRIAL', productId: 'self_pro_yearly' });
  });

  it('cancelling keeps access until it expires; expiration ends it', () => {
    const cancelled = run([ev('INITIAL_PURCHASE'), ev('CANCELLATION', { event_timestamp_ms: t0 + DAY })]);
    expect(cancelled).toMatchObject({ active: true, expiresAt: t0 + 365 * DAY });
    const expired = applyEvent(cancelled, ev('EXPIRATION', { event_timestamp_ms: t0 + 365 * DAY }), t0);
    expect(expired).toMatchObject({ active: false });
  });

  it('a billing issue keeps access through the grace period', () => {
    const e = run([ev('INITIAL_PURCHASE'), ev('BILLING_ISSUE', { event_timestamp_ms: t0 + DAY, grace_period_expiration_at_ms: t0 + 16 * DAY })]);
    expect(e).toMatchObject({ active: true, expiresAt: t0 + 16 * DAY });
  });

  it('a lapsed subscriber who renews gets Pro back', () => {
    const e = run([ev('INITIAL_PURCHASE'), ev('EXPIRATION', { event_timestamp_ms: t0 + DAY }), ev('RENEWAL', { event_timestamp_ms: t0 + 2 * DAY, expiration_at_ms: t0 + 32 * DAY })]);
    expect(e).toMatchObject({ active: true, expiresAt: t0 + 32 * DAY });
  });

  it('ignores an event older than the last one applied', () => {
    const expired = run([ev('INITIAL_PURCHASE'), ev('EXPIRATION', { event_timestamp_ms: t0 + 2 * DAY })]);
    expect(applyEvent(expired, ev('RENEWAL', { event_timestamp_ms: t0 + DAY }), t0)).toBeNull();
  });

  it('ignores events about other entitlements, tests and unknown types', () => {
    expect(applyEvent(null, ev('INITIAL_PURCHASE', { entitlement_ids: ['other'] }), t0)).toBeNull();
    expect(applyEvent(null, ev('INITIAL_PURCHASE', { entitlement_ids: null }), t0)).toBeNull();
    expect(applyEvent(null, ev('TEST'), t0)).toBeNull();
    expect(applyEvent(null, ev('SOMETHING_NEW'), t0)).toBeNull();
  });

  it('a temporary grant lasts a day', () => {
    expect(applyEvent(null, { type: 'TEMPORARY_ENTITLEMENT_GRANT', app_user_id: 'u1', event_timestamp_ms: t0 }, t0)).toMatchObject({ active: true, expiresAt: t0 + DAY });
  });

  it('finds the person under any id RevenueCat knows', () => {
    expect(eventUserIds({ app_user_id: 'a', original_app_user_id: '$RCAnonymousID:x', aliases: ['a', 'b'] })).toEqual(['a', '$RCAnonymousID:x', 'b']);
  });
});
