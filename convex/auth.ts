// Email and password accounts, plus anonymous ones for the demo (users.isAnonymous; cleaned up by
// convex/crons.ts). Emails are compared trimmed and lowercased, so "Maya@x.com " signs in as maya@x.com.
import { Anonymous } from '@convex-dev/auth/providers/Anonymous';
import { Password } from '@convex-dev/auth/providers/Password';
import { convexAuth } from '@convex-dev/auth/server';
import { ConvexError } from 'convex/values';

import type { DataModel } from './_generated/dataModel';

export const MIN_PASSWORD = 8;

const password = Password<DataModel>({
  profile(params) {
    const email = String(params.email ?? '').trim().toLowerCase();
    // ConvexError messages reach the app in production; plain errors are hidden there.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError('That doesn’t look like an email address.');
    return { email };
  },
  validatePasswordRequirements(secret: string) {
    if (secret.length < MIN_PASSWORD) throw new ConvexError(`Use at least ${MIN_PASSWORD} characters for your password.`);
  },
});

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [password, Anonymous],
});
