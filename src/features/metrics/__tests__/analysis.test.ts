/// <reference types="jest" />
import { analyzeTracker, niceRound, pastPeriods } from '@/features/metrics/analysis';
import type { EntryPoint, MetricDef } from '@/features/metrics/domain';
import { addDays } from '@/shared/lib/dates';

// Thu Dec 17 2026; this week started Mon Dec 14.
const t = '2026-12-17';
const weekOf = (k: number) => addDays('2026-12-14', -7 * k);

const miles: MetricDef = { id: 'mi', name: 'Miles run', aggregation: 'total', unit: 'mi', target: 10, period: 'week', direction: 'atLeast' };
const social: MetricDef = { id: 'sm', name: 'Social media', aggregation: 'total', unit: 'min', target: 30, period: 'day', direction: 'atMost' };
const sleep: MetricDef = { id: 'sl', name: 'Sleep', aggregation: 'average', unit: 'h', target: 7.5, period: 'day', direction: 'atLeast' };

/** One log on the Monday of each of the last `n` weeks. */
const weekly = (m: MetricDef, values: number[]): EntryPoint[] => values.map((value, i) => ({ metricId: m.id, value, day: weekOf(values.length - i) }));

describe('pastPeriods', () => {
  it('reads finished weeks only, oldest first, counting empty weeks as zero', () => {
    const pts = [...weekly(miles, [12, 0, 9]), { metricId: 'mi', value: 5, day: t }];
    expect(pastPeriods(miles, pts, t)).toEqual([
      { from: weekOf(3), value: 12 },
      { from: weekOf(2), value: 0 },
      { from: weekOf(1), value: 9 },
    ]);
  });

  it('skips weeks with paused days', () => {
    const pts = weekly(miles, [12, 11, 9]);
    expect(pastPeriods(miles, pts, t, new Set([addDays(weekOf(2), 3)])).map((p) => p.from)).toEqual([weekOf(3), weekOf(1)]);
  });

  it('counts only logged days for daily trackers', () => {
    const pts: EntryPoint[] = [
      { metricId: 'sl', value: 7, day: '2026-12-10' },
      { metricId: 'sl', value: 8, day: '2026-12-12' },
    ];
    expect(pastPeriods(sleep, pts, t)).toHaveLength(2);
  });
});

describe('niceRound', () => {
  it('rounds in steps that suit the size', () => {
    expect(niceRound(13.7, miles, 'down')).toBe(10);
    expect(niceRound(7.3, sleep, 'down')).toBe(7);
    expect(niceRound(7.3, sleep, 'up')).toBe(7.5);
    expect(niceRound(437, { ...miles, unit: 'words' }, 'down')).toBe(400);
  });

  it('never rounds to zero', () => {
    expect(niceRound(0.2, miles, 'down')).toBe(1);
  });
});

describe('analyzeTracker', () => {
  it('suggests raising a target that is met easily', () => {
    const f = analyzeTracker(miles, weekly(miles, [15, 16, 14, 17, 15]), t).find((x) => x.type === 'target');
    expect(f?.suggestedTarget).toBe(15);
    expect(f?.text).toContain('5 of the last 5 weeks');
  });

  it('suggests lowering a target that is rarely met, to where the person is', () => {
    const f = analyzeTracker(miles, weekly(miles, [4, 3, 5, 4, 0]), t).find((x) => x.type === 'target');
    expect(f?.suggestedTarget).toBe(4);
  });

  it('says nothing about the target before there is enough history', () => {
    expect(analyzeTracker(miles, weekly(miles, [20, 20]), t).some((x) => x.type === 'target')).toBe(false);
  });

  it('reports how often the target is met when it fits', () => {
    const f = analyzeTracker(miles, weekly(miles, [10, 8, 11, 12, 9]), t).find((x) => x.type === 'consistency');
    expect(f?.text).toBe('Met your target in 3 of the last 5 weeks.');
  });

  it('paces the current week', () => {
    const pts = [...weekly(miles, [10]), { metricId: 'mi', value: 4, day: '2026-12-15' }];
    // 6 mi to go over Thu–Sun.
    expect(analyzeTracker(miles, pts, t).find((x) => x.type === 'pace')?.text).toBe('6 mi to go with 4 days left, about 1.5 mi a day.');
  });

  it('says when this week is done', () => {
    const pts = [{ metricId: 'mi', value: 11, day: '2026-12-15' }];
    expect(analyzeTracker(miles, pts, t).find((x) => x.type === 'pace')?.text).toBe('Target met this week.');
  });

  it('suggests a reachable limit when a limit is rarely kept', () => {
    const pts: EntryPoint[] = Array.from({ length: 10 }, (_, i) => ({ metricId: 'sm', value: 90, day: addDays(t, -1 - i) }));
    const f = analyzeTracker(social, pts, t).find((x) => x.type === 'target');
    expect(f?.suggestedTarget).toBe(90);
    expect(f?.text).toContain('A limit of');
  });

  it('notices a tracker going quiet', () => {
    const pts: EntryPoint[] = [20, 19, 18, 17, 16].map((d) => ({ metricId: 'sl', value: 7, day: addDays(t, -d) }));
    expect(analyzeTracker(sleep, pts, t).find((x) => x.type === 'quiet')?.text).toBe(
      'Last logged 16 days ago, when it’s usually most days. One small log gets it going again.',
    );
  });

  it('finds the weekday most logs land on', () => {
    const pts: EntryPoint[] = Array.from({ length: 8 }, (_, k) => ({ metricId: 'mi', value: 3, day: addDays('2026-12-12', -7 * k) }));
    expect(analyzeTracker(miles, pts, t).find((x) => x.type === 'weekday')?.text).toBe('Most of your logs land on Saturdays (8 of 8 days).');
  });

  it('is empty with no history', () => {
    expect(analyzeTracker(miles, [], t)).toEqual([]);
  });
});
