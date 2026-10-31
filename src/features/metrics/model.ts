import { type Infer, v } from 'convex/values';

import { base, syncedTable } from '@/shared/db/columns';

export const aggregation = v.union(v.literal('total'), v.literal('average'), v.literal('count'), v.literal('max'), v.literal('min'));
export const period = v.union(v.literal('day'), v.literal('week'), v.literal('month'));
export const direction = v.union(v.literal('atLeast'), v.literal('atMost'));
export const source = v.union(v.literal('manual'), v.literal('health'));
export const weight = v.union(v.literal(1), v.literal(2), v.literal(4));

export type Aggregation = Infer<typeof aggregation>;
export type Period = Infer<typeof period>;
export type Direction = Infer<typeof direction>;
export type Source = Infer<typeof source>;
export type Weight = Infer<typeof weight>;

export const metricFields = v.object({
  ...base,
  name: v.string(),
  aggregation,
  unit: v.string(),
  target: v.number(),
  period,
  direction,
  source,
  defaultAmount: v.number(),
  step: v.number(),
});

export const identityMetricFields = v.object({
  ...base,
  identityId: v.string(),
  metricId: v.string(),
  weight,
});

export const metrics = syncedTable(metricFields);
export const identityMetrics = syncedTable(identityMetricFields);

export type Metric = Infer<typeof metricFields>;
export type IdentityMetric = Infer<typeof identityMetricFields>;
