/// <reference types="jest" />
import { allTime, defaultTarget, finishStrongText, formatRecord, phaseOf, recentWeeks, resolveDays, smallWin, statusOf, trackersLocked, unreviewedYesterday, weekOutlook, weekRecord, winStreak } from '@/features/days/domain';
import type { DayGoal, DayRecord } from '@/features/days/model';
import type { EntryPoint, MetricDef } from '@/features/metrics/domain';

const week = '2026-09-21'; // Monday
const d = (day: string, result: DayRecord['result'], intention: string | null = 'Win it'): DayRecord => ({
  id: day,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  day,
  intention,
  focusIdentityId: null,
  startedAt: intention ? 1 : null,
  result,
  reflection: null,
  reviewedAt: result ? 1 : null,
});

describe('weekRecord', () => {
  it('counts won and lost days and marks the rest', () => {
    const r = weekRecord([d('2026-09-21', 'won'), d('2026-09-22', 'lost'), d('2026-09-23', 'won'), d('2026-09-24', null)], week, '2026-09-25');
    expect(formatRecord(r.won, r.lost)).toBe('2–1');
    expect(r.days.map((x) => x.status)).toEqual(['won', 'lost', 'won', 'open', 'none', 'future', 'future']);
  });

  it('ignores other weeks', () => {
    const r = weekRecord([d('2026-09-20', 'won'), d('2026-09-28', 'won')], week, '2026-09-30');
    expect([r.won, r.lost]).toEqual([0, 0]);
  });

  it('lists recent weeks oldest first', () => {
    const weeks = recentWeeks([d('2026-09-14', 'won'), d('2026-09-21', 'lost')], week, '2026-09-27', 3);
    expect(weeks.map((w) => [w.weekStart, w.won, w.lost])).toEqual([
      ['2026-09-07', 0, 0],
      ['2026-09-14', 1, 0],
      ['2026-09-21', 0, 1],
    ]);
  });
});

describe('winStreak', () => {
  it('counts back to the last lost day', () => {
    expect(winStreak([d('2026-09-20', 'won'), d('2026-09-21', 'lost'), d('2026-09-22', 'won'), d('2026-09-23', 'won')], '2026-09-23')).toBe(2);
  });

  it('skips days without a review instead of breaking', () => {
    expect(winStreak([d('2026-09-21', 'won'), d('2026-09-22', null), d('2026-09-24', 'won')], '2026-09-25')).toBe(2);
  });

  it('is zero after a lost day', () => {
    expect(winStreak([d('2026-09-21', 'won'), d('2026-09-22', 'lost')], '2026-09-22')).toBe(0);
  });
});

describe('the day', () => {
  it('moves from intention to review in the evening', () => {
    expect(phaseOf(null, 8)).toBe('start');
    expect(phaseOf(d('2026-09-21', null), 8)).toBe('underway');
    expect(phaseOf(d('2026-09-21', null), 19)).toBe('review');
    expect(phaseOf(null, 19)).toBe('review');
    expect(phaseOf(d('2026-09-21', 'won'), 19)).toBe('done');
  });

  it('offers to close out yesterday only when it was started and not reviewed', () => {
    expect(unreviewedYesterday([d('2026-09-21', null)], '2026-09-22')?.day).toBe('2026-09-21');
    expect(unreviewedYesterday([d('2026-09-21', 'won')], '2026-09-22')).toBeNull();
    expect(unreviewedYesterday([d('2026-09-21', null, null)], '2026-09-22')).toBeNull();
  });

  it('keeps an all-time record', () => {
    expect(allTime([d('a', 'won'), d('b', 'won'), d('c', 'lost'), d('e', null)])).toEqual({ won: 2, lost: 1 });
  });
});

describe('trackers as win conditions', () => {
  const metric = (id: string, over: Partial<MetricDef> = {}): MetricDef => ({ id, name: id, aggregation: 'total', unit: 'x', target: 10, period: 'day', direction: 'atLeast', ...over });
  const goal = (metricId: string, day: string, target: number): DayGoal => ({ id: `${metricId}${day}`, createdAt: 0, updatedAt: 0, deletedAt: null, day, metricId, target, position: 0 });
  const pt = (metricId: string, day: string, value: number): EntryPoint => ({ metricId, day, value });
  const words = metric('words');
  const runs = metric('runs', { aggregation: 'count' });
  const drinks = metric('drinks', { direction: 'atMost' });
  const day = '2026-09-22';
  const resolve = (goals: DayGoal[], points: EntryPoint[], asOf = day, records = [d(day, null)]) =>
    resolveDays(records, goals, [words, runs, drinks], (id) => points.filter((p) => p.metricId === id), asOf)[0];

  it('wins the moment every goal is met', () => {
    const r = resolve([goal('words', day, 500), goal('runs', day, 1)], [pt('words', day, 300), pt('words', day, 250), pt('runs', day, 1)]);
    expect(r.goals.map((g) => [g.value, g.met])).toEqual([[550, true], [1, true]]);
    expect(r.result).toBe('won');
  });

  it('stays open today while a goal is short, and is lost once the day is over', () => {
    const goals = [goal('words', day, 500)];
    const points = [pt('words', day, 300)];
    expect(resolve(goals, points).result).toBeNull();
    expect(resolve(goals, points, '2026-09-23').result).toBe('lost');
  });

  it('a limit alone can’t win the day before it’s over', () => {
    const goals = [goal('drinks', day, 2)];
    expect(resolve(goals, [pt('drinks', day, 1)]).result).toBeNull();
    expect(resolve(goals, [pt('drinks', day, 1)], '2026-09-23').result).toBe('won');
    expect(resolve(goals, [pt('drinks', day, 3)], '2026-09-23').result).toBe('lost');
  });

  it('a limit counts alongside a reached goal', () => {
    expect(resolve([goal('runs', day, 1), goal('drinks', day, 2)], [pt('runs', day, 1)]).result).toBe('won');
    expect(resolve([goal('runs', day, 1), goal('drinks', day, 2)], [pt('runs', day, 1), pt('drinks', day, 3)]).result).toBeNull();
  });

  it('the person’s own call overrides the trackers', () => {
    const r = resolve([goal('words', day, 500)], [], '2026-09-23', [d(day, 'won')]);
    expect(r).toMatchObject({ result: 'won', trackedResult: 'lost' });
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

describe('tough weeks', () => {
  const week = (results: DayRecord['result'][], asOf: string) =>
    weekRecord(results.map((r, i) => d(`2026-09-${21 + i}`, r)), '2026-09-21', asOf);

  it('calls a week tough when losses lead, and does the finishing math', () => {
    const o = weekOutlook(week(['lost', 'won', 'lost', 'lost'], '2026-09-25'), '2026-09-25');
    expect(o).toMatchObject({ tough: true, won: 1, lost: 3, daysLeft: 3 });
    expect(finishStrongText(o)).toBe('Win the next 3 and you finish 4–3. Still a winning week.');
  });

  it('two losses in a row is tough even when ahead', () => {
    expect(weekOutlook(week(['won', 'won', 'won', 'lost', 'lost'], '2026-09-26'), '2026-09-26').tough).toBe(true);
    expect(weekOutlook(week(['won', 'lost', 'won'], '2026-09-24'), '2026-09-24').tough).toBe(false);
  });

  it('is honest when the week can’t be won any more', () => {
    const o = weekOutlook(week(['lost', 'lost', 'lost', 'lost', 'lost', 'won'], '2026-09-27'), '2026-09-27');
    expect(finishStrongText(o)).toBe('Win today and you finish 2–5. Every day you win from here still counts.');
  });
});

describe('small wins', () => {
  const tracker = (id: string, over: Partial<MetricDef & { defaultAmount: number; step: number }> = {}) => ({ id, name: id, aggregation: 'total' as const, unit: 'x', target: 1000, period: 'day' as const, direction: 'atLeast' as const, defaultAmount: 1, step: 50, ...over });

  it('halves the most-hit tracker’s target, rounded to its step', () => {
    const words = tracker('words');
    const runs = tracker('runs', { aggregation: 'count', period: 'week', target: 3, step: 1 });
    const met = (day: string) => ({ ...d(day, 'won'), goals: [{ goal: { id: day, createdAt: 0, updatedAt: 0, deletedAt: null, day, metricId: 'words', target: 500, position: 0 }, metric: words, value: 600, met: true }], trackedResult: 'won' as const });
    expect(smallWin([runs, words], [met('2026-09-20'), met('2026-09-21')], '2026-09-22')).toMatchObject({ metric: { id: 'words' }, target: 500 });
    expect(smallWin([runs], [], '2026-09-22')).toMatchObject({ metric: { id: 'runs' }, target: 1 });
  });

  it('never suggests tightening a limit', () => {
    expect(smallWin([tracker('drinks', { direction: 'atMost' })], [], '2026-09-22')).toBeNull();
  });
});
