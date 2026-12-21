/// <reference types="jest" />
import {
  defaultTarget,
  formatSteps,
  phaseOf,
  rangeSteps,
  recentWeeks,
  resolveDays,
  slowStretch,
  smallWin,
  statusOf,
  stepsByIdentity,
  stepsLabel,
  stepTotals,
  suggestedSteps,
  trackersLocked,
  unreviewedYesterday,
  validSteps,
  weekSteps,
} from '@/features/days/domain';
import type { DayGoal, DayRecord, IdentityStep } from '@/features/days/model';
import type { EntryPoint, MetricDef } from '@/features/metrics/domain';

const week = '2026-09-21'; // Monday
const d = (day: string, steps: number | null, intention: string | null = 'A step forward'): DayRecord => ({
  id: day,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  day,
  intention,
  focusIdentityId: null,
  startedAt: intention ? 1 : null,
  steps,
  reflection: null,
  reviewedAt: steps !== null ? 1 : null,
});

describe('weekSteps', () => {
  it('adds up rated days, rest days included, and marks the rest', () => {
    const r = weekSteps([d('2026-09-21', 6), d('2026-09-22', 0), d('2026-09-23', 8), d('2026-09-24', null)], week, '2026-09-25');
    expect([r.total, r.rated]).toEqual([14, 3]);
    expect(r.days.map((x) => x.status)).toEqual(['rated', 'rated', 'rated', 'open', 'none', 'future', 'future']);
    expect(r.days.map((x) => x.steps)).toEqual([6, 0, 8, null, null, null, null]);
  });

  it('ignores other weeks', () => {
    const r = weekSteps([d('2026-09-20', 5), d('2026-09-28', 5)], week, '2026-09-30');
    expect([r.total, r.rated]).toEqual([0, 0]);
  });

  it('lists recent weeks oldest first', () => {
    const weeks = recentWeeks([d('2026-09-14', 7), d('2026-09-21', 3)], week, '2026-09-27', 3);
    expect(weeks.map((w) => [w.weekStart, w.total])).toEqual([
      ['2026-09-07', 0],
      ['2026-09-14', 7],
      ['2026-09-21', 3],
    ]);
  });
});

describe('step totals', () => {
  it('totals, counts and finds the best day', () => {
    expect(stepTotals([d('a', 4), d('b', 9), d('c', 0), d('e', null)])).toEqual({ total: 13, rated: 3, best: 9 });
    expect(stepTotals([])).toEqual({ total: 0, rated: 0, best: 0 });
  });

  it('keeps to a range', () => {
    expect(rangeSteps([d('2026-09-01', 5), d('2026-09-15', 6), d('2026-10-01', 7)], '2026-09-01', '2026-09-30').total).toBe(11);
  });

  it('adds up each identity’s steps in a range', () => {
    const row = (day: string, identityId: string, steps: number): IdentityStep => ({ id: day + identityId, createdAt: 0, updatedAt: 0, deletedAt: null, day, identityId, steps });
    const m = stepsByIdentity([row('2026-09-02', 'runner', 8), row('2026-09-03', 'runner', 5), row('2026-09-03', 'parent', 3), row('2026-08-30', 'runner', 9)], '2026-09-01', '2026-09-30');
    expect([...m]).toEqual([
      ['runner', 13],
      ['parent', 3],
    ]);
  });

  it('says it in words, and a rest day is never a failure', () => {
    expect(formatSteps(1)).toBe('1 step');
    expect(formatSteps(6)).toBe('6 steps');
    expect([0, 2, 5, 8, 10].map(stepsLabel)).toEqual(['Rest day. That’s allowed', 'A small step', 'Solid steps', 'Big strides', 'A leap forward']);
  });
});

describe('validSteps', () => {
  it('accepts whole steps from 0 to 10, and null only where a day can be unrated', () => {
    expect([0, 5, 10].every((n) => validSteps(n, false))).toBe(true);
    expect([11, -1, 2.5, '5', undefined].some((n) => validSteps(n, true))).toBe(false);
    expect(validSteps(null, true)).toBe(true);
    expect(validSteps(null, false)).toBe(false);
  });
});

describe('suggestedSteps', () => {
  const met = (n: number, of: number) => Array.from({ length: of }, (_, i) => ({ met: i < n }));

  it('starts from the day ring', () => {
    expect(suggestedSteps({ state: 'scored', fill: 0.64 }, [])).toBe(6);
    expect(suggestedSteps({ state: 'rest', fill: 0 }, [])).toBe(0);
    expect(suggestedSteps(null, [])).toBe(0);
  });

  it('every target hit starts at 7 or more, part of them part of the way', () => {
    expect(suggestedSteps({ state: 'scored', fill: 0.3 }, met(2, 2))).toBe(7);
    expect(suggestedSteps({ state: 'quiet', fill: 0 }, met(1, 2))).toBe(4);
    expect(suggestedSteps({ state: 'scored', fill: 1 }, met(2, 2))).toBe(10);
  });

  it('stays within 0 to 10', () => {
    expect(suggestedSteps({ state: 'scored', fill: 1.4 }, [])).toBe(10);
  });
});

describe('slowStretch', () => {
  it('is two slow ratings in a row, lately', () => {
    expect(slowStretch([d('2026-09-21', 1), d('2026-09-22', 2)], '2026-09-23')).toBe(true);
    expect(slowStretch([d('2026-09-21', 1), d('2026-09-22', 6)], '2026-09-23')).toBe(false);
    expect(slowStretch([d('2026-09-22', 0)], '2026-09-23')).toBe(false);
  });

  it('looks only at the last few days, skipping unrated ones', () => {
    expect(slowStretch([d('2026-09-10', 0), d('2026-09-11', 0)], '2026-09-23')).toBe(false);
    expect(slowStretch([d('2026-09-20', 1), d('2026-09-21', null), d('2026-09-22', 0)], '2026-09-23')).toBe(true);
  });
});

describe('the day', () => {
  it('moves from intention to review in the evening', () => {
    expect(phaseOf(null, 8)).toBe('start');
    expect(phaseOf(d('2026-09-21', null), 8)).toBe('underway');
    expect(phaseOf(d('2026-09-21', null), 19)).toBe('review');
    expect(phaseOf(null, 19)).toBe('review');
    expect(phaseOf(d('2026-09-21', 6), 19)).toBe('done');
    expect(phaseOf(d('2026-09-21', 0), 19)).toBe('done');
  });

  it('offers to close out yesterday only when it was started and not rated', () => {
    expect(unreviewedYesterday([d('2026-09-21', null)], '2026-09-22')?.day).toBe('2026-09-21');
    expect(unreviewedYesterday([d('2026-09-21', 4)], '2026-09-22')).toBeNull();
    expect(unreviewedYesterday([d('2026-09-21', null, null)], '2026-09-22')).toBeNull();
  });
});

describe('trackers as targets', () => {
  const metric = (id: string, over: Partial<MetricDef> = {}): MetricDef => ({ id, name: id, aggregation: 'total', unit: 'x', target: 10, period: 'day', direction: 'atLeast', ...over });
  const goal = (metricId: string, day: string, target: number): DayGoal => ({ id: `${metricId}${day}`, createdAt: 0, updatedAt: 0, deletedAt: null, day, metricId, target, position: 0 });
  const pt = (metricId: string, day: string, value: number): EntryPoint => ({ metricId, day, value });
  const words = metric('words');
  const runs = metric('runs', { aggregation: 'count' });
  const drinks = metric('drinks', { direction: 'atMost' });
  const day = '2026-09-22';
  const resolve = (goals: DayGoal[], points: EntryPoint[], asOf = day, records = [d(day, null)]) =>
    resolveDays(records, goals, [words, runs, drinks], (id) => points.filter((p) => p.metricId === id), asOf)[0];

  it('all met the moment every target is', () => {
    const r = resolve([goal('words', day, 500), goal('runs', day, 1)], [pt('words', day, 300), pt('words', day, 250), pt('runs', day, 1)]);
    expect(r.goals.map((g) => [g.value, g.met])).toEqual([[550, true], [1, true]]);
    expect(r.allMet).toBe(true);
  });

  it('not all met while a target is short, and that never rates the day', () => {
    const r = resolve([goal('words', day, 500)], [pt('words', day, 300)], '2026-09-23');
    expect(r).toMatchObject({ allMet: false, steps: null });
  });

  it('a limit alone isn’t all met before the day is over', () => {
    const goals = [goal('drinks', day, 2)];
    expect(resolve(goals, [pt('drinks', day, 1)]).allMet).toBe(false);
    expect(resolve(goals, [pt('drinks', day, 1)], '2026-09-23').allMet).toBe(true);
    expect(resolve(goals, [pt('drinks', day, 3)], '2026-09-23').allMet).toBe(false);
  });

  it('a limit counts alongside a reached target', () => {
    expect(resolve([goal('runs', day, 1), goal('drinks', day, 2)], [pt('runs', day, 1)]).allMet).toBe(true);
    expect(resolve([goal('runs', day, 1), goal('drinks', day, 2)], [pt('runs', day, 1), pt('drinks', day, 3)]).allMet).toBe(false);
  });

  it('counts a tracked day as started, and drops goals on deleted trackers', () => {
    const r = resolve([goal('words', day, 500), goal('gone', day, 1)], [], day, [d(day, null, null)]);
    expect(r.goals).toHaveLength(1);
    expect(statusOf(r, day, day)).toBe('open');
  });

  it('suggests the tracker’s daily goal, else one usual log', () => {
    expect(defaultTarget({ ...words, defaultAmount: 100 })).toBe(10);
    expect(defaultTarget({ ...words, period: 'week', defaultAmount: 250 })).toBe(250);
    expect(defaultTarget({ ...runs, period: 'week', defaultAmount: 1 })).toBe(1);
  });
});

describe('locking the plan', () => {
  it('locks past days, today from the lock time, never the future', () => {
    expect(trackersLocked('2026-09-21', '2026-09-22', '08:00', '12:00')).toBe(true);
    expect(trackersLocked('2026-09-22', '2026-09-22', '11:59', '12:00')).toBe(false);
    expect(trackersLocked('2026-09-22', '2026-09-22', '12:00', '12:00')).toBe(true);
    expect(trackersLocked('2026-09-22', '2026-09-22', '23:00', null)).toBe(false);
    expect(trackersLocked('2026-09-23', '2026-09-22', '23:00', '12:00')).toBe(false);
  });
});

describe('small targets', () => {
  const tracker = (id: string, over: Partial<MetricDef & { defaultAmount: number; step: number }> = {}) => ({ id, name: id, aggregation: 'total' as const, unit: 'x', target: 1000, period: 'day' as const, direction: 'atLeast' as const, defaultAmount: 1, step: 50, ...over });

  it('halves the most-hit tracker’s target, rounded to its step', () => {
    const words = tracker('words');
    const runs = tracker('runs', { aggregation: 'count', period: 'week', target: 3, step: 1 });
    const met = (day: string) => ({ ...d(day, 7), goals: [{ goal: { id: day, createdAt: 0, updatedAt: 0, deletedAt: null, day, metricId: 'words', target: 500, position: 0 }, metric: words, value: 600, met: true }], allMet: true });
    expect(smallWin([runs, words], [met('2026-09-20'), met('2026-09-21')], '2026-09-22')).toMatchObject({ metric: { id: 'words' }, target: 500 });
    expect(smallWin([runs], [], '2026-09-22')).toMatchObject({ metric: { id: 'runs' }, target: 1 });
  });

  it('never suggests tightening a limit', () => {
    expect(smallWin([tracker('drinks', { direction: 'atMost' })], [], '2026-09-22')).toBeNull();
  });
});
