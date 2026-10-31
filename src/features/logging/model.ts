import { type Infer, v } from 'convex/values';

import { source } from '@/features/metrics/model';
import { base, nullable, syncedTable } from '@/shared/db/columns';

export const entryFields = v.object({
  ...base,
  metricId: v.string(),
  value: v.number(),
  loggedAt: v.number(),
  source,
  systemCompletionId: nullable(v.string()),
});

export const entries = syncedTable(entryFields);

export type Entry = Infer<typeof entryFields>;
