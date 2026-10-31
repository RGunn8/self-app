// All writes for this feature go through here.
import type { Aggregation, Direction, Period, Source, Weight } from '@/features/metrics/model';
import { push } from '@/shared/db/client';
import { removed, stamp, touched } from '@/shared/db/rows';
import { useData } from '@/shared/store/data';

export interface MetricInput {
  name: string;
  aggregation: Aggregation;
  unit: string;
  target: number;
  period: Period;
  direction: Direction;
  source?: Source;
  defaultAmount?: number;
  step?: number;
}

function metricRow(input: MetricInput) {
  const isCount = input.aggregation === 'count';
  return {
    name: input.name.trim(),
    aggregation: input.aggregation,
    unit: input.unit.trim(),
    target: input.target,
    period: input.period,
    direction: input.direction,
    source: input.source ?? 'manual',
    defaultAmount: input.defaultAmount ?? (isCount ? 1 : Math.max(1, Math.round(input.target / 5))),
    step: input.step ?? 1,
  };
}

const linkWhere = (identityId: string, metricId: string) => ({ identityId, metricId, deletedAt: null });

export const metricsRepo = {
  create(input: MetricInput) {
    const row = { ...stamp(), ...metricRow(input) };
    push([{ op: 'insert', table: 'metrics', row }]);
    return row.id;
  },
  update(id: string, input: MetricInput) {
    push([{ op: 'patch', table: 'metrics', id, set: { ...metricRow(input), ...touched() } }]);
  },
  link(identityId: string, metricId: string, weight: Weight = 2) {
    const existing = useData.getState().links.find((l) => l.identityId === identityId && l.metricId === metricId);
    if (existing) {
      push([{ op: 'patch', table: 'identity_metrics', id: existing.id, set: { weight, ...touched() } }]);
      return;
    }
    push([{ op: 'insert', table: 'identity_metrics', row: { ...stamp(), identityId, metricId, weight } }]);
  },
  setWeight(identityId: string, metricId: string, weight: Weight) {
    push([{ op: 'patchWhere', table: 'identity_metrics', where: linkWhere(identityId, metricId), set: { weight, ...touched() } }]);
  },
  /** Removing keeps the metric and its history. */
  unlink(identityId: string, metricId: string) {
    push([{ op: 'patchWhere', table: 'identity_metrics', where: linkWhere(identityId, metricId), set: removed() }]);
  },
};
