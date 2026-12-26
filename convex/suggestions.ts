'use node';
// Suggest trackers for an identity someone is creating, from what they typed. Runs as an action
// (the server-side function that can call out), signed-in only, and never blocks creation:
// any failure returns no suggestions and the person adds trackers by hand.
import { getAuthUserId } from '@convex-dev/auth/server';
import { v } from 'convex/values';

import { cleanSuggestions, type SuggestedTracker, suggestionSchema, TRACKER_GUIDANCE } from '../src/features/identities/suggestions';
import { internal } from './_generated/api';
import { action } from './_generated/server';
import { aiAvailable, structured } from './ai';

const SYSTEM = `You suggest trackers for Self, an app where people define identities they want to grow into \
(a runner, a present parent, a writer) and track a few countable things that show they're living as that person.

Suggest 3 to 5 trackers for the identity the person describes.

${TRACKER_GUIDANCE}
Don't repeat trackers the person already has.
Write the "why" in plain, warm, second-person language.`;

export const forIdentity = action({
  args: { name: v.string(), description: v.string(), existing: v.array(v.string()) },
  handler: async (ctx, args): Promise<{ status: 'ok' | 'unavailable' | 'limit' | 'locked'; suggestions: SuggestedTracker[] }> => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error('Not signed in');
    const name = args.name.trim().slice(0, 80);
    if (!name) return { status: 'ok', suggestions: [] };
    if (!aiAvailable()) return { status: 'unavailable', suggestions: [] };
    // Everyone gets a few tries; each call costs money. Don't call the model after the cap.
    if (!(await ctx.runMutation(internal.billing.useTrackerSuggestion, { userId }))) return { status: 'limit', suggestions: [] };

    const existing = args.existing.slice(0, 40).map((n) => n.slice(0, 60));
    const answer = await structured(
      suggestionSchema,
      'tracker_suggestions',
      SYSTEM,
      `<identity>\n<name>${name}</name>\n<description>${args.description.trim().slice(0, 600)}</description>\n</identity>\n` +
        `<already_tracking>${existing.join('; ') || 'nothing yet'}</already_tracking>`,
    );
    if (!answer) return { status: 'unavailable', suggestions: [] };
    return { status: 'ok', suggestions: cleanSuggestions(answer, existing) };
  },
});
