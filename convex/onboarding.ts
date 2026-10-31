'use node';
// At onboarding, turn what someone wrote about who they want to become into identities with
// trackers. Signed-in only, and never blocks onboarding: any failure returns nothing and the person
// carries on, creating identities by hand later.
import { getAuthUserId } from '@convex-dev/auth/server';
import { v } from 'convex/values';

import {
  cleanIdentitySuggestions,
  identitySuggestionSchema,
  MAX_IDENTITIES,
  MAX_TRACKERS_EACH,
  type SuggestedIdentity,
  TRACKER_GUIDANCE,
} from '../src/features/identities/suggestions';
import { internal } from './_generated/api';
import { action } from './_generated/server';
import { aiAvailable, structured } from './ai';

const SYSTEM = `You help people start with Self, an app where they define identities they want to grow into \
(a runner, a present parent, a writer) and track a few countable things that show they're living as that person.

The person has written, in their own words, who they want to become. Turn it into 2 to ${MAX_IDENTITIES} identities:
- only ones they actually mentioned or clearly implied; never invent goals they didn't express;
- named as who they are, in 1 to 3 words ("Runner", "Present parent", "Financially steady"), not as tasks;
- each with one fitting emoji marker, a distinct colour, and one short, warm, second-person sentence on what it means to them;
- priority "core" for what they seem to care about most (at most two), "important" or "supporting" for the rest.

Give each identity 2 to ${MAX_TRACKERS_EACH} trackers. ${TRACKER_GUIDANCE}
When two identities would track the same thing (sleep often supports several), use the exact same tracker name for both.
Write each tracker's "why" in plain, warm, second-person language.`;

const MAX_TEXT = 600;

export const suggestIdentities = action({
  args: { text: v.string(), name: v.union(v.string(), v.null()) },
  handler: async (ctx, args): Promise<{ status: 'ok' | 'unavailable' | 'limit'; identities: SuggestedIdentity[] }> => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error('Not signed in');
    const text = args.text.trim().slice(0, MAX_TEXT);
    if (!text) return { status: 'ok', identities: [] };
    if (!aiAvailable()) return { status: 'unavailable', identities: [] };
    // Free accounts get a few tries (each costs money); Pro is unlimited.
    if (!(await ctx.runMutation(internal.billing.useOnboardingSuggestion, { userId }))) return { status: 'limit', identities: [] };

    const answer = await structured(
      identitySuggestionSchema,
      'identity_suggestions',
      SYSTEM,
      `${args.name ? `<name>${args.name.trim().slice(0, 40)}</name>\n` : ''}<about_me>\n${text}\n</about_me>`,
    );
    if (!answer) return { status: 'unavailable', identities: [] };
    return { status: 'ok', identities: cleanIdentitySuggestions(answer) };
  },
});
