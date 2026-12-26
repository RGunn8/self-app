// Sign-in with a code sent by email (the iOS app's only sign-in), email and password (older
// accounts and the Expo app), and anonymous accounts for the demo (users.isAnonymous; cleaned up by
// convex/crons.ts). Emails are compared trimmed and lowercased, so "Maya@x.com " signs in as maya@x.com.
import { Anonymous } from '@convex-dev/auth/providers/Anonymous';
import { Email } from '@convex-dev/auth/providers/Email';
import { Password } from '@convex-dev/auth/providers/Password';
import { convexAuth } from '@convex-dev/auth/server';
import type { GenericActionCtx } from 'convex/server';
import { ConvexError, v } from 'convex/values';

import { internal } from './_generated/api';
import type { DataModel, Id } from './_generated/dataModel';
import { internalMutation, type MutationCtx } from './_generated/server';

type SendVerificationRequest = NonNullable<Parameters<typeof Email<DataModel>>[0]['sendVerificationRequest']>;

export const MIN_PASSWORD = 8;
const CODE_LENGTH = 6;
const CODE_MINUTES = 15;

const normalizeEmail = (raw: unknown) => String(raw ?? '').trim().toLowerCase();
const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const password = Password<DataModel>({
  profile(params) {
    const email = normalizeEmail(params.email);
    // ConvexError messages reach the app in production; plain errors are hidden there.
    if (!isEmail(email)) throw new ConvexError('That doesn’t look like an email address.');
    return { email };
  },
  validatePasswordRequirements(secret: string) {
    if (secret.length < MIN_PASSWORD) throw new ConvexError(`Use at least ${MIN_PASSWORD} characters for your password.`);
  },
});

/** The fixed development code, only while real email isn't set up. */
function devCode() {
  const code = process.env.AUTH_DEV_CODE;
  if (process.env.AUTH_RESEND_KEY || !code || !new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) return undefined;
  return code;
}

/** A uniformly random numeric code. */
function randomCode(length: number) {
  const digits = new Uint32Array(length);
  crypto.getRandomValues(digits);
  return Array.from(digits, (n) => String(n % 10)).join('');
}

/**
 * Six-digit sign-in codes sent with Resend (AUTH_RESEND_KEY; sender from AUTH_EMAIL_FROM).
 * Short codes must come with the same email they were sent to, which Email() checks by default,
 * and failed attempts are rate limited by Convex Auth.
 * Until Resend is set up, AUTH_DEV_CODE (e.g. 000000) is the code for every sign-in. It's ignored
 * once AUTH_RESEND_KEY is set, so a deployment that sends real email never accepts it.
 * AUTH_LOG_CODES=true prints codes to the deployment logs instead.
 */
const emailCode = Email<DataModel>({
  id: 'email-code',
  apiKey: process.env.AUTH_RESEND_KEY,
  maxAge: CODE_MINUTES * 60,
  normalizeIdentifier(identifier) {
    const email = normalizeEmail(identifier);
    if (!isEmail(email)) throw new ConvexError('That doesn’t look like an email address.');
    return email;
  },
  async generateVerificationToken() {
    return devCode() ?? randomCode(CODE_LENGTH);
  },
  // Convex Auth calls this with the action ctx as a second argument, which the Auth.js type it
  // reuses doesn't declare.
  sendVerificationRequest: sendCode as unknown as SendVerificationRequest,
});

/** Emails a code, or in dev-code mode keeps only this email's code. */
async function sendCode(
  { identifier: email, token, provider }: { identifier: string; token: string; provider: { apiKey?: string } },
  ctx: GenericActionCtx<DataModel>,
) {
  if (!provider.apiKey) {
    if (devCode()) {
      // Codes are looked up by value, so other accounts' unused copies of the same dev code
      // would make that lookup ambiguous. Only this email's code is kept.
      await ctx.runMutation(internal.auth.dropOtherDevCodes, { email });
      return;
    }
    if (process.env.AUTH_LOG_CODES === 'true') {
      console.log(`Sign-in code for ${email}: ${token}`);
      return;
    }
    throw new ConvexError('Email sign-in isn’t set up yet. Try again later.');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${provider.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.AUTH_EMAIL_FROM ?? 'Self <onboarding@resend.dev>',
      to: [email],
      subject: `${token} is your Self code`,
      text: `Your Self sign-in code is ${token}.\n\nIt works for ${CODE_MINUTES} minutes. If you didn’t ask for it, you can ignore this email.`,
    }),
  });
  if (!response.ok) {
    console.error('Resend failed', response.status, await response.text());
    throw new ConvexError('Couldn’t send the code. Try again in a moment.');
  }
}

/**
 * Who a sign-in belongs to. Same as Convex Auth's default, except for email codes:
 * - When a code is first sent, the code login joins the existing account with that email, so
 *   password users keep their data when they switch to codes. Nothing is signed in until the
 *   code is checked, so this alone grants nothing.
 * - When the code is checked, the email counts as verified. Any password login on an account whose
 *   email was never verified is removed then, so whoever set it (possibly not the email's owner)
 *   can't keep using it.
 * Password sign-ups never join an existing account.
 */
async function createOrUpdateUser(
  ctx: MutationCtx,
  args: {
    existingUserId: Id<'users'> | null;
    type: string;
    provider: { id: string };
    profile: Record<string, unknown> & { email?: string; emailVerified?: boolean };
  },
): Promise<Id<'users'>> {
  const { existingUserId, type, provider, profile } = args;
  const email = profile.email === undefined ? undefined : normalizeEmail(profile.email);
  const isCode = provider.id === emailCode.id;

  if (existingUserId) {
    if (type === 'verification' && isCode) {
      const user = await ctx.db.get(existingUserId);
      if (user && user.emailVerificationTime === undefined) {
        const passwords = await ctx.db
          .query('authAccounts')
          .withIndex('userIdAndProvider', (q) => q.eq('userId', existingUserId).eq('provider', 'password'))
          .collect();
        for (const account of passwords) await ctx.db.delete(account._id);
      }
      await ctx.db.patch(existingUserId, { emailVerificationTime: Date.now() });
    }
    return existingUserId;
  }

  if (email && isCode) {
    const match = await ctx.db
      .query('users')
      .withIndex('email', (q) => q.eq('email', email))
      .filter((q) => q.neq(q.field('isAnonymous'), true))
      .first();
    if (match) return match._id;
  }

  return await ctx.db.insert('users', {
    ...(email ? { email } : {}),
    ...(profile.emailVerified === true ? { emailVerificationTime: Date.now() } : {}),
    ...(profile.isAnonymous === true ? { isAnonymous: true } : {}),
  });
}

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [emailCode, password, Anonymous],
  callbacks: { createOrUpdateUser },
});

/** Dev-code mode only: removes unused email codes for every address except `email`. */
export const dropOtherDevCodes = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, { email }) => {
    if (!devCode()) return;
    for (const code of await ctx.db.query('authVerificationCodes').collect()) {
      if (code.provider !== emailCode.id) continue;
      const account = await ctx.db.get(code.accountId);
      if (account?.providerAccountId !== email) await ctx.db.delete(code._id);
    }
  },
});
