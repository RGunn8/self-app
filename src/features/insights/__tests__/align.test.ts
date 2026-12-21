/// <reference types="jest" />
import { intendedVsActual, overallAlignment, weekHonesty } from '@/features/insights/align';
import type { Metric } from '@/features/metrics/model';

const row = { createdAt: 0, updatedAt: 0, deletedAt: null };
const metric = (over: Partial<Metric> & Pick<Metric, 'id' | 'name' | 'target'>): Metric =>
  ({
    ...row,
    aggregation: 'total',
    unit: 'mi',
    period: 'week',
    direction: 'atLeast',
    source: 'manual',
    defaultAmount: 1,
    step: 1,
    ...over,
  }) as Metric;

describe('overallAlignment', () => {
  it('averages scored identities and ignores the rest', () => {
    expect(
      overallAlignment([
        { alignment: { status: 'scored', score: 80, breakdown: [] } },
        { alignment: { status: 'baseline', daysToGo: 3 } },
        { alignment: { status: 'scored', score: 60, breakdown: [] } },
      ]),
    ).toBe(70);
    expect(overallAlignment([{ alignment: { status: 'empty' } }])).toBeNull();
  });
});

describe('intendedVsActual', () => {
  const run = metric({ id: 'run', name: 'Run', target: 4, unit: 'runs', aggregation: 'count', defaultAmount: 1 });
  const write = metric({ id: 'write', name: 'Write', target: 3, unit: 'h', defaultAmount: 0.5 });

  it('puts drifting trackers first and skips archived identities', () => {
    const rows = intendedVsActual(
      [run, write],
      [
        { metricId: 'run', identityId: 'runner' },
        { metricId: 'write', identityId: 'writer' },
        { metricId: 'run', identityId: 'old' },
      ],
      [
        { id: 'runner', name: 'Runner', archivedAt: null },
        { id: 'writer', name: 'Writer', archivedAt: null },
        { id: 'old', name: 'Old', archivedAt: 1 },
      ],
      (id) =>
        id === 'run'
          ? [
              { metricId: 'run', value: 1, day: '2026-12-14' },
              { metricId: 'run', value: 1, day: '2026-12-16' },
              { metricId: 'run', value: 1, day: '2026-12-18' },
            ]
          : [{ metricId: 'write', value: 0.4, day: '2026-12-18' }],
      '2026-12-18',
    );
    expect(rows.map((r) => r.metric.id)).toEqual(['write', 'run']);
    expect(rows[0].behind).toBe(true);
    expect(rows[1].behind).toBe(true);
    expect(rows[1].actual).toBe('3 runs');
    expect(rows[1].identityId).toBe('runner');
  });

  it('keeps a shared tracker under each live identity', () => {
    const rows = intendedVsActual(
      [run],
      [
        { metricId: 'run', identityId: 'runner' },
        { metricId: 'run', identityId: 'parent' },
      ],
      [
        { id: 'runner', name: 'Runner', archivedAt: null },
        { id: 'parent', name: 'Parent', archivedAt: null },
      ],
      () => [{ metricId: 'run', value: 1, day: '2026-12-18' }],
      '2026-12-18',
    );
    expect(rows.map((r) => r.identityId).sort()).toEqual(['parent', 'runner']);
  });
});

describe('weekHonesty', () => {
  it('names one change from the tracker furthest behind', () => {
    const write = metric({ id: 'write', name: 'Writing', target: 3, unit: 'h', defaultAmount: 0.5 });
    const honesty = weekHonesty(
      [
        {
          metric: write,
          identityId: 'writer',
          identityName: 'Writer',
          intended: '3 h this week',
          actual: '0.4 h',
          ratio: 0.13,
          behind: true,
        },
      ],
      64,
    );
    expect(honesty.slipped).toHaveLength(1);
    expect(honesty.oneChange).toMatch(/Shrink Writing/);
  });
});
