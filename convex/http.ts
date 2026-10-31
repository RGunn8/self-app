import { httpRouter } from 'convex/server';

import { internal } from './_generated/api';
import { httpAction } from './_generated/server';
import { auth } from './auth';

const http = httpRouter();

auth.addHttpRoutes(http);

/**
 * RevenueCat webhook. RevenueCat sends the Authorization value set in its dashboard, which must
 * match REVENUECAT_WEBHOOK_SECRET (with or without "Bearer "). Anything but 200 makes it retry.
 */
http.route({
  path: '/revenuecat',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.REVENUECAT_WEBHOOK_SECRET;
    if (!secret) return new Response('Webhook not configured', { status: 500 });
    const auth = request.headers.get('Authorization');
    if (auth !== secret && auth !== `Bearer ${secret}`) return new Response('Unauthorized', { status: 401 });
    let body: { event?: unknown };
    try {
      body = await request.json();
    } catch {
      return new Response('Bad JSON', { status: 400 });
    }
    const result = await ctx.runMutation(internal.billing.handleRevenueCatEvent, { event: body?.event ?? null });
    return new Response(result, { status: 200 });
  }),
});

export default http;
