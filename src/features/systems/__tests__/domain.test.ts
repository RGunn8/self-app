/// <reference types="jest" />
import {
  adherence,
  completionLevel,
  isExpectedDay,
  isReturnDay,
  lastExpectedBefore,
  minimumOf,
  missedTwice,
  onHold,
  type RecoveryData,
  returnRate,
} from '@/features/systems/domain';
import type { System, SystemCompletion, SystemIdentity } from '@/features/systems/model';
import { addDays } from '@/shared/lib/dates';

const row = { createdAt: 0, updatedAt: 0, deletedAt: null };
const today = '2026-09-23'; // Wednesday
const yesterday = addDays(today, -1);

const system = (id: string, frequency: System['frequency'], timesPerWeek = 0, extra: Partial<System> = {}): System =>
  ({ ...row, id, name: id, description: null, cue: 'cue', frequency, timesPerWeek, ...extra }) as System;
const link = (systemId: string, identityId: string): SystemIdentity =>
  ({ ...row, id: `${systemId}-${identityId}`, systemId, identityId }) as SystemIdentity;
const done = (systemId: string, date: string, level?: SystemCompletion['level']): SystemCompletion =>
  ({ ...row, id: `${systemId}-${date}`, systemId, date, ...(level ? { level } : {}) }) as SystemCompletion;

const identity = (id: string, archivedAt: number | null = null) => ({ id, archivedAt });

function data(over: Partial<RecoveryData> = {}): RecoveryData {
  return {
    systems: [],
    systemIdentities: [],
    completions: [],
    identities: [identity('runner')],
    pauses: [],
    plans: [],
    ...over,
  };
}

describe('minimumOf and completionLevel', () => {
  it('falls back to the first step, then Show up', () => {
    expect(minimumOf({ minimum: 'Run 10 min' }, [{ name: 'Run' }])).toBe('Run 10 min');
    expect(minimumOf({ minimum: '  ' }, [{ name: 'Lay out kit' }])).toBe('Lay out kit');
    expect(minimumOf({}, [])).toBe('Show up');
  });

  it('reads a missing completion level as full', () => {
    expect(completionLevel(undefined)).toBeNull();
    expect(completionLevel({})).toBe('full');
    expect(completionLevel({ level: 'minimum' })).toBe('minimum');
  });
});

describe('expected days and holds', () => {
  const daily = system('wind', 'daily', 7);
  const weekly = system('run', 'weekly', 3);
  const needed = system('journal', 'asNeeded');
  const base = data({
    systems: [daily, weekly, needed],
    systemIdentities: [link('wind', 'runner'), link('run', 'runner'), link('journal', 'runner')],
  });

  it('expects a daily system every unpaused day, and never an as-needed one', () => {
    expect(isExpectedDay(daily, today, base)).toBe(true);
    expect(isExpectedDay(needed, today, base)).toBe(false);
  });

  it('keeps paused and archived identities out', () => {
    const paused = data({
      ...base,
      pauses: [{ identityId: 'runner', startDate: yesterday, endDate: yesterday }],
    });
    expect(onHold(paused, 'wind', yesterday)).toBe(true);
    expect(isExpectedDay(daily, yesterday, paused)).toBe(false);
    expect(isExpectedDay(daily, today, paused)).toBe(true);

    const archived = data({ ...base, identities: [identity('runner', 1)] });
    expect(onHold(archived, 'wind', today)).toBe(true);
    expect(isExpectedDay(daily, today, archived)).toBe(false);
  });

  it('expects a weekly system on a planned day', () => {
    const planned = data({
      ...base,
      plans: [{ kind: 'system', systemId: 'run', day: today, status: 'planned' }],
    });
    expect(isExpectedDay(weekly, today, planned)).toBe(true);
    expect(isExpectedDay(weekly, yesterday, planned)).toBe(false);
  });

  it('expects a weekly system on a usual weekday while the week is behind cadence', () => {
    const history = data({
      ...base,
      completions: [done('run', '2026-09-08'), done('run', '2026-09-10'), done('run', '2026-09-15'), done('run', '2026-09-17')],
    });
    // Tue/Thu history, week of Mon 21 Sep still empty, so Tuesday 22 is expected.
    expect(isExpectedDay(weekly, '2026-09-22', history)).toBe(true);
    expect(isExpectedDay(weekly, '2026-09-23', history)).toBe(false);
  });
});

describe('return days and never miss twice', () => {
  const daily = system('wind', 'daily', 7);
  const ctx = (completions: SystemCompletion[], extra: Partial<RecoveryData> = {}) =>
    data({
      systems: [daily],
      systemIdentities: [link('wind', 'runner')],
      completions,
      ...extra,
    });

  it('is a return day when yesterday was expected and missed', () => {
    const d = ctx([]);
    expect(lastExpectedBefore(daily, today, d)).toBe(yesterday);
    expect(isReturnDay(daily, today, d)).toBe(true);
    expect(missedTwice(daily, today, d)).toBe(true);
  });

  it('is not a return day after showing up yesterday, including a minimum', () => {
    expect(isReturnDay(daily, today, ctx([done('wind', yesterday, 'minimum')]))).toBe(false);
    expect(missedTwice(daily, today, ctx([done('wind', yesterday)]))).toBe(false);
  });

  it('allows one miss: yesterday done, day before missed, is not twice', () => {
    const d = ctx([done('wind', yesterday)]);
    expect(missedTwice(daily, today, d)).toBe(false);
  });

  it('skips a paused yesterday and looks at the last expected session', () => {
    const d = ctx([done('wind', addDays(today, -2))], {
      pauses: [{ identityId: 'runner', startDate: yesterday, endDate: yesterday }],
    });
    expect(lastExpectedBefore(daily, today, d)).toBe(addDays(today, -2));
    expect(isReturnDay(daily, today, d)).toBe(false);
  });

  it('does not expect a session before the system existed', () => {
    const fresh = system('wind', 'daily', 7, { createdAt: Date.parse(`${today}T08:00:00`) });
    const d = ctx([], { systems: [fresh] });
    expect(isExpectedDay(fresh, yesterday, d)).toBe(false);
    expect(isReturnDay(fresh, today, d)).toBe(false);
  });

  it('never treats as-needed as a miss', () => {
    const needed = system('journal', 'asNeeded');
    const d = data({ systems: [needed], systemIdentities: [link('journal', 'runner')] });
    expect(isReturnDay(needed, today, d)).toBe(false);
    expect(returnRate(needed, d, today).rate).toBeNull();
  });
});

describe('return rate and the 4-week grid', () => {
  const daily = system('wind', 'daily', 7);
  const from = addDays(today, -27);

  it('counts a completion on the next expected session as a return', () => {
    const completions = [done('wind', addDays(today, -3)), done('wind', addDays(today, -1))];
    // Missed two days ago, returned yesterday. Today is still open so a miss yesterday isn't scored yet.
    const d = data({
      systems: [daily],
      systemIdentities: [link('wind', 'runner')],
      completions,
    });
    const stats = returnRate(daily, d, today);
    expect(stats.misses).toBeGreaterThan(0);
    expect(stats.returns).toBeGreaterThan(0);
    expect(stats.rate).toBe(stats.returns / stats.misses);
  });

  it('marks minimum days as held and distinguishes miss from idle', () => {
    const weekly = system('run', 'weekly', 2);
    const levels = new Map([[addDays(today, -2), 'minimum' as const]]);
    const expected = new Set([addDays(today, -2), addDays(today, -1)]);
    const grid = adherence(weekly, [addDays(today, -2)], today, { levels, expectedDays: expected });
    const min = grid.days.find((x) => x.day === addDays(today, -2))!;
    const miss = grid.days.find((x) => x.day === addDays(today, -1))!;
    const idle = grid.days.find((x) => x.day === from)!;
    expect(min).toMatchObject({ done: true, mark: 'minimum' });
    expect(miss).toMatchObject({ done: false, mark: 'miss' });
    expect(idle.mark).toBe('idle');
    expect(grid.completed).toBe(1);
  });
});
