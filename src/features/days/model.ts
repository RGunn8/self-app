import { type Infer, v } from 'convex/values';

import { base, nullable, syncedTable } from '@/shared/db/columns';

/** A day's rating: how many steps forward, 0 (a rest day) to 10. Only ever adds up. */
export const MAX_STEPS = 10;

/**
 * One row per day you set out to move forward: the morning intention, then the evening rating.
 * Either half can be missing; a day with no row was simply a day.
 */
export const dayFields = v.object({
  ...base,
  day: v.string(), // YYYY-MM-DD, one live row per day
  /** "What would be a step forward today?" */
  intention: nullable(v.string()),
  /** The identity the day is for, if one. */
  focusIdentityId: nullable(v.string()),
  startedAt: nullable(v.number()),
  /** Steps forward, 0..MAX_STEPS; null until the day is rated. */
  steps: nullable(v.number()),
  /** What helped you move. */
  reflection: nullable(v.string()),
  reviewedAt: nullable(v.number()),
});

/**
 * A tracker picked as one of the day's targets, with that day's amount. Hitting them sets where
 * the evening rating starts (domain.ts); they never decide the day for you.
 */
export const dayGoalFields = v.object({
  ...base,
  day: v.string(), // YYYY-MM-DD
  metricId: v.string(),
  target: v.number(),
  position: v.number(),
});

/** How far a day moved one identity, when the rating is broken down. One live row per day and identity. */
export const identityStepFields = v.object({
  ...base,
  day: v.string(), // YYYY-MM-DD
  identityId: v.string(),
  steps: v.number(), // 0..MAX_STEPS
});

export const days = syncedTable(dayFields);
export const dayGoals = syncedTable(dayGoalFields);
export const identitySteps = syncedTable(identityStepFields);

export type DayRecord = Infer<typeof dayFields>;
export type DayGoal = Infer<typeof dayGoalFields>;
export type IdentityStep = Infer<typeof identityStepFields>;
