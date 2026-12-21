import { type Infer, v } from 'convex/values';

import { base, nullable, syncedTable } from '@/shared/db/columns';

export const frequency = v.union(v.literal('daily'), v.literal('weekly'), v.literal('asNeeded'));
export type Frequency = Infer<typeof frequency>;

export const completionLevel = v.union(v.literal('full'), v.literal('minimum'));
export type CompletionLevel = Infer<typeof completionLevel>;

export const systemFields = v.object({
  ...base,
  name: v.string(),
  description: nullable(v.string()),
  cue: v.string(),
  frequency,
  timesPerWeek: v.number(),
  /** Smallest version that still counts. Missing on older rows; read with `minimumOf`. */
  minimum: v.optional(nullable(v.string())),
});

export const systemStepFields = v.object({
  ...base,
  systemId: v.string(),
  name: v.string(),
  position: v.number(),
  metricId: nullable(v.string()),
});

export const systemIdentityFields = v.object({
  ...base,
  systemId: v.string(),
  identityId: v.string(),
});

export const systemCompletionFields = v.object({
  ...base,
  systemId: v.string(),
  date: v.string(), // YYYY-MM-DD
  /** Missing on older rows; read as `'full'`. */
  level: v.optional(completionLevel),
});

export const systems = syncedTable(systemFields);
export const systemSteps = syncedTable(systemStepFields);
export const systemIdentities = syncedTable(systemIdentityFields);
export const systemCompletions = syncedTable(systemCompletionFields);

export type System = Infer<typeof systemFields>;
export type SystemStep = Infer<typeof systemStepFields>;
export type SystemIdentity = Infer<typeof systemIdentityFields>;
export type SystemCompletion = Infer<typeof systemCompletionFields>;
