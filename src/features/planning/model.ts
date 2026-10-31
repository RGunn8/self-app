import { type Infer, v } from 'convex/values';

import { base, nullable, syncedTable } from '@/shared/db/columns';

export const planKind = v.union(v.literal('system'), v.literal('intention'));
export const planStatus = v.union(v.literal('planned'), v.literal('done'), v.literal('skipped'));
export type PlanKind = Infer<typeof planKind>;
export type PlanStatus = Infer<typeof planStatus>;

/**
 * A decision about when to act: a session of a system, or a one-off intention for an identity.
 * Plans belong to their day and expire with it; there's no backlog.
 */
export const planFields = v.object({
  ...base,
  day: v.string(), // YYYY-MM-DD
  time: nullable(v.string()), // HH:mm, null = anytime
  kind: planKind,
  systemId: nullable(v.string()),
  identityId: nullable(v.string()),
  title: nullable(v.string()),
  metricId: nullable(v.string()),
  amount: nullable(v.number()),
  /** Intentions only. A system session's status comes from the system's completion that day. */
  status: planStatus,
  entryId: nullable(v.string()),
  position: v.number(),
});

export const plans = syncedTable(planFields);

export type Plan = Infer<typeof planFields>;
