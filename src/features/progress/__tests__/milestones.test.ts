/// <reference types="jest" />
import type { EntryPoint, MetricDef } from '@/features/metrics/domain';
import { milestones } from '@/features/progress/milestones';

const m = (id: string, over: Partial<MetricDef> = {}): MetricDef => ({ id, name: id, aggregation: 'count', unit: 'runs', target: 3, period: 'week', direction: 'atLeast', ...over });
const days = (metricId: string, n: number, value = 1): EntryPoint[] =>
  Array.from({ length: n }, (_, i) => ({ metricId, value, day: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}` }));

describe('milestones', () => {
  it('marks each round count the day it was reached, newest first', () => {
    const points = days('runs', 30);
    const out = milestones([m('runs')], () => points);
    expect(out.map((x) => [x.amount, x.day, x.text])).toEqual([
      [25, '2026-01-25', '25 runs'],
      [10, '2026-01-10', '10 runs'],
    ]);
  });

  it('adds up totals, crossing several marks in one entry when it’s big', () => {
    const points: EntryPoint[] = [
      { metricId: 'mi', value: 8, day: '2026-03-01' },
      { metricId: 'mi', value: 45, day: '2026-03-02' },
    ];
    const out = milestones([m('mi', { aggregation: 'total', unit: 'mi' })], () => points);
    expect(out.map((x) => x.text)).toEqual(['50 mi in total', '25 mi in total', '10 mi in total']);
    expect(out.every((x) => x.day === '2026-03-02')).toBe(true);
  });

  it('skips averages and limits', () => {
    const points = days('x', 40, 9);
    expect(milestones([m('x', { aggregation: 'average' }), m('y', { direction: 'atMost' })], () => points)).toEqual([]);
  });
});
