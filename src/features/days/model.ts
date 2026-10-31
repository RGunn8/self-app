import { type Infer, v } from 'convex/values';

import { base, nullable, syncedTable } from '@/shared/db/columns';

export const dayResult = v.union(v.literal('won'), v.literal('lost'));
export type DayResult = Infer<typeof dayResult>;

/**
 * One row per day you set out to win: the morning intention, then the evening verdict.
 * Either half can be missing; a day with no row was simply a day.
 */
export const dayFields = v.object({
  ...base,
  day: v.string(), // YYYY-MM-DD, one live row per day
  /** "What would make today a win?" */
  intention: nullable(v.string()),
  /** The identity the day is for, if one. */
  focusIdentityId: nullable(v.string()),
  startedAt: nullable(v.number()),
  result: nullable(dayResult),
  /** What made the difference, or what you'd change tomorrow. */
  reflection: nullable(v.string()),
  reviewedAt: nullable(v.number()),
});

/**
 * A tracker picked as one of the day's win conditions, with that day's target. When a day has
 * goals, it's won the moment every one is met (domain.ts); no goals means the day is self-reported.
 */
export const dayGoalFields = v.object({
  ...base,
  day: v.string(), // YYYY-MM-DD
  metricId: v.string(),
  target: v.number(),
  position: v.number(),
});

export const days = syncedTable(dayFields);
export const dayGoals = syncedTable(dayGoalFields);

export type DayRecord = Infer<typeof dayFields>;
export type DayGoal = Infer<typeof dayGoalFields>;
