import { type Infer, v } from 'convex/values';

import { base, nullable, syncedTable } from '@/shared/db/columns';

export const priority = v.union(v.literal('core'), v.literal('important'), v.literal('supporting'));
export type Priority = Infer<typeof priority>;

export const identityFields = v.object({
  ...base,
  name: v.string(),
  description: nullable(v.string()),
  priority,
  marker: v.string(),
  accent: v.string(),
  archivedAt: nullable(v.number()),
  /** YYYY-MM-DD. Alignment, votes and the getting-started path count from here; older entries stay. */
  restartedAt: nullable(v.string()),
});

export const identityPriorityHistoryFields = v.object({
  ...base,
  identityId: v.string(),
  priority,
  fromDate: v.string(), // YYYY-MM-DD
});

export const pauseFields = v.object({
  ...base,
  identityId: v.string(),
  startDate: v.string(), // YYYY-MM-DD inclusive
  endDate: nullable(v.string()), // YYYY-MM-DD inclusive, null = until resumed
  reason: nullable(v.string()),
});

export const identities = syncedTable(identityFields);
export const identityPriorityHistory = syncedTable(identityPriorityHistoryFields);
export const pauses = syncedTable(pauseFields);

export type Identity = Infer<typeof identityFields>;
export type Pause = Infer<typeof pauseFields>;
