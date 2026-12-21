// Account actions that span the server and this device.
import { api } from '@convex/_generated/api';
import * as Notifications from 'expo-notifications';

import { clearWidget } from '@/features/widgets/sync';
import { convex } from '@/shared/db/client';
import { clearOffline } from '@/shared/db/offline';

/** Reminders, check-ins, the widget and the offline copy are this person's; they go when they sign out. */
export function clearDeviceForSignOut() {
  clearWidget();
  clearOffline();
  return Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

/** Delete everything the account owns, then the account. Batched, so it survives large histories. */
export async function deleteAccount() {
  while (await convex().mutation(api.users.deleteAccount, {}));
}

/** Messages from sign-in, in plain words. Server wording is matched loosely; anything else gets a safe default. */
export function authMessage(e: unknown, flow: 'signIn' | 'signUp'): string {
  const data = (e as { data?: unknown })?.data;
  if (typeof data === 'string') return data; // ConvexError from convex/auth.ts: already written for people
  const msg = e instanceof Error ? e.message : String(e);
  if (/already exists/i.test(msg)) return 'That email already has an account. Sign in instead.';
  if (/invalid ?(credentials|secret|accountid)/i.test(msg)) return 'That email and password don’t match.';
  if (/network|fetch|connect/i.test(msg)) return 'Couldn’t reach the server. Check your connection and try again.';
  return flow === 'signIn' ? 'That email and password don’t match.' : 'Couldn’t create your account. Try again in a moment.';
}
