/// <reference types="jest" />
import {
  claimedMetricIds,
  planClaimingMetric,
  dayPlan,
  daySlot,
  groupDayPlans,
  metricIdsForPlan,
  orderedDayPlan,
  parseCustomSections,
  formatTime,
  moveOne,
  timeForSlot,
  timeSlots,
  weekOver,
  nextUp,
  fromYesterday,
  type PlanData,
  planningPrompt,
  plansKept,
  remindersToSchedule,
  spreadDays,
  mvpProgress,
  suggestionBuckets,
  suggestionsFor,
  suggestWeek,
} from '@/features/planning/domain';
import type { Plan } from '@/features/planning/model';
import type { System, SystemCompletion, SystemIdentity } from '@/features/systems/model';
import { addDays, parseDay } from '@/shared/lib/dates';

const row = { createdAt: 0, updatedAt: 0, deletedAt: null };
const monday = '2026-09-21';
const wed = '2026-09-23';

const system = (id: string, frequency: System['frequency'], timesPerWeek = 0) =>
  ({ ...row, id, name: id, description: null, cue: 'cue', frequency, timesPerWeek }) as System;
const sysLink = (systemId: string, identityId: string) => ({ ...row, id: `${systemId}-${identityId}`, systemId, identityId }) as SystemIdentity;
const done = (systemId: string, date: string) => ({ ...row, id: `${systemId}-${date}`, systemId, date }) as SystemCompletion;
let n = 0;
const session = (systemId: string, day: string, time: string | null = null, over: Partial<Plan> = {}): Plan => ({
  ...row,
  id: `p${n++}`,
  day,
  time,
  kind: 'system',
  systemId,
  identityId: null,
  title: null,
  metricId: null,
  amount: null,
  status: 'planned',
  entryId: null,
  position: 0,
  ...over,
});
const intention = (title: string, day: string, over: Partial<Plan> = {}): Plan =>
  session('', day, null, { kind: 'intention', systemId: null, identityId: 'runner', title, ...over });

function data(over: Partial<PlanData> = {}): PlanData {
  return {
    plans: [],
    systems: [system('run', 'weekly', 3), system('stretch', 'daily'), system('massage', 'asNeeded')],
    systemIdentities: [sysLink('run', 'runner'), sysLink('stretch', 'runner'), sysLink('massage', 'runner')],
    completions: [],
    identities: [{ id: 'runner', name: 'Runner', accent: 'runner', archivedAt: null }],
    pauses: [],
    ...over,
  };
}

describe('dayPlan', () => {
  it('puts timed plans first, by time, then anytime ones in order', () => {
    const plans = [session('stretch', wed, null, { position: 1 }), session('run', wed, '18:00'), intention('Stretch calves', wed, { position: 0 }), session('run', wed, '07:00')];
    expect(dayPlan(wed, data({ plans })).map((i) => `${i.time ?? '-'} ${i.title}`)).toEqual(['07:00 run', '18:00 run', '- Stretch calves', '- stretch']);
  });

  it('a session is done when its system was completed that day, and undoing puts it back', () => {
    const plans = [session('run', wed, '07:00')];
    expect(dayPlan(wed, data({ plans, completions: [done('run', wed)] }))[0].status).toBe('done');
    expect(dayPlan(wed, data({ plans }))[0].status).toBe('planned');
  });

  it('drops plans whose system or identity is gone', () => {
    const plans = [session('gone', wed), intention('Orphan', wed, { identityId: 'nobody' })];
    expect(dayPlan(wed, data({ plans }))).toEqual([]);
  });
});

describe('suggestionsFor', () => {
  it('suggests daily systems and weekly ones with sessions left, never as-needed ones', () => {
    expect(suggestionsFor(wed, data()).map((s) => [s.system.id, s.remaining])).toEqual([
      ['stretch', null],
      ['run', 3],
    ]);
  });

  it('counts done and planned sessions against a weekly target', () => {
    const d = data({ completions: [done('run', monday)], plans: [session('run', '2026-09-25')] });
    expect(suggestionsFor(wed, d).find((s) => s.system.id === 'run')?.remaining).toBe(1);
    const full = data({ completions: [done('run', monday)], plans: [session('run', '2026-09-24'), session('run', '2026-09-25')] });
    expect(suggestionsFor(wed, full).some((s) => s.system.id === 'run')).toBe(false);
  });

  it('skips systems already planned or done that day', () => {
    expect(suggestionsFor(wed, data({ plans: [session('stretch', wed)] })).some((s) => s.system.id === 'stretch')).toBe(false);
    expect(suggestionsFor(wed, data({ completions: [done('stretch', wed)] })).some((s) => s.system.id === 'stretch')).toBe(false);
  });

  it('leaves out systems whose identities are all paused', () => {
    const d = data({ pauses: [{ identityId: 'runner', startDate: monday, endDate: null }] });
    expect(suggestionsFor(wed, d)).toEqual([]);
  });

  it('offers the time the system is usually planned for', () => {
    const d = data({ plans: [session('run', '2026-09-14', '07:00'), session('run', '2026-09-16', '07:00'), session('run', '2026-09-18', '18:00')] });
    expect(suggestionsFor(wed, d).find((s) => s.system.id === 'run')?.time).toBe('07:00');
  });
});

describe('suggestionBuckets', () => {
  it('splits daily and weekly suggestions', () => {
    const { daily, weekly } = suggestionBuckets(wed, data());
    expect(daily.map((s) => s.system.id)).toEqual(['stretch']);
    expect(weekly.map((s) => s.system.id)).toEqual(['run']);
  });
});

describe('mvpProgress', () => {
  it('counts planned done and due sessions', () => {
    const empty = mvpProgress(wed, data());
    expect(empty).toEqual({ plannedDone: 0, plannedTotal: 0, dueCount: 2 });
    const withPlan = mvpProgress(wed, data({ plans: [session('stretch', wed)] }));
    expect(withPlan.plannedTotal).toBe(1);
    expect(withPlan.dueCount).toBe(1);
  });
});

describe('suggestWeek', () => {
  it('spreads sessions evenly without history', () => {
    expect(spreadDays(2)).toEqual([0, 3]);
    expect(spreadDays(3)).toEqual([0, 2, 4]);
    expect(spreadDays(5)).toEqual([0, 1, 2, 3, 4]);
  });

  it('uses the weekdays you usually do it, topped up with the spread', () => {
    // Tuesdays and Saturdays over the past weeks.
    const history = [1, 2, 3].flatMap((w) => [done('run', addDays(monday, -7 * w + 1)), done('run', addDays(monday, -7 * w + 5))]);
    const s = suggestWeek(data().systems, history, monday);
    expect(s.get('run')).toEqual([0, 1, 5]);
    expect(s.get('stretch')).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(s.has('massage')).toBe(false);
  });
});

describe('plansKept and carry-over', () => {
  it('counts kept plans up to today, leaving out "not today"', () => {
    const plans = [
      session('run', monday),
      session('run', wed),
      intention('Call coach', wed, { status: 'done' }),
      intention('Foam roll', wed, { status: 'skipped' }),
      session('run', '2026-09-26'),
    ];
    expect(plansKept(monday, wed, data({ plans, completions: [done('run', monday)] }))).toEqual({ kept: 2, total: 3 });
  });

  it('only yesterday’s unfinished plans carry over', () => {
    const plans = [session('run', addDays(wed, -1)), session('run', addDays(wed, -2)), intention('Done one', addDays(wed, -1), { status: 'done' })];
    expect(fromYesterday(wed, data({ plans })).map((i) => i.plan.day)).toEqual([addDays(wed, -1)]);
  });
});

describe('remindersToSchedule', () => {
  const now = parseDay(wed);
  now.setHours(12, 0, 0, 0);

  it('schedules future timed plans in the next 7 days, soonest first', () => {
    const plans = [
      session('run', wed, '18:00'),
      session('run', wed, '07:00'), // already past
      session('stretch', addDays(wed, 1)), // no time
      intention('Call mom', addDays(wed, 2), { time: '17:30' }),
      session('run', addDays(wed, 9), '07:00'), // too far
      intention('Done', addDays(wed, 1), { time: '09:00', status: 'done' }),
    ];
    const r = remindersToSchedule(data({ plans }), now);
    expect(r.map((x) => `${x.title} ${x.at.getDate()}`)).toEqual(['run 23', 'Call mom 25']);
    expect(r[0].body).toBe('For Runner');
  });

  it('caps the number of reminders', () => {
    const plans = Array.from({ length: 80 }, (_, i) => intention(`x${i}`, addDays(wed, 1), { time: '09:00' }));
    expect(remindersToSchedule(data({ plans }), now)).toHaveLength(60);
  });
});

describe('planningPrompt', () => {
  const sunday = '2026-09-20';
  const thursday = '2026-09-24';

  it('invites planning the coming week on Sunday when nothing is planned', () => {
    expect(planningPrompt(sunday, data())).toEqual({ kind: 'week', weekStart: monday, systems: 2 });
  });

  it('on Monday, it’s about this week', () => {
    expect(planningPrompt(monday, data())).toEqual({ kind: 'week', weekStart: monday, systems: 2 });
  });

  it('no week prompt once anything is planned that week', () => {
    expect(planningPrompt(sunday, data({ plans: [session('run', '2026-09-25')] }))).toBeNull();
  });

  it('no week prompt without systems to plan', () => {
    expect(planningPrompt(monday, data({ systems: [system('massage', 'asNeeded')] }))).toBeNull();
  });

  it('mid-week, people who don’t plan see nothing', () => {
    expect(planningPrompt(thursday, data())).toBeNull();
  });

  it('people who planned in the last 10 days get a quiet daily prompt', () => {
    expect(planningPrompt(thursday, data({ plans: [session('run', addDays(thursday, -10))] }))).toEqual({ kind: 'day' });
    expect(planningPrompt(thursday, data({ plans: [session('run', addDays(thursday, -11))] }))).toBeNull();
  });

  it('nothing when today already has a plan', () => {
    expect(planningPrompt(thursday, data({ plans: [session('run', addDays(thursday, -2)), session('stretch', thursday)] }))).toBeNull();
  });
});

describe('archived identities', () => {
  const archived = [{ id: 'runner', name: 'Runner', accent: 'runner', archivedAt: 1 }];

  it('hides their intentions and sessions everywhere, including reminders', () => {
    const plans = [intention('Call coach', wed, { time: '18:00' }), session('run', wed, '19:00')];
    const d = data({ plans, identities: archived });
    expect(dayPlan(wed, d)).toEqual([]);
    const now = parseDay(wed);
    now.setHours(8);
    expect(remindersToSchedule(d, now)).toEqual([]);
  });

  it('they come back on unarchive', () => {
    const plans = [intention('Call coach', wed)];
    expect(dayPlan(wed, data({ plans }))).toHaveLength(1);
  });
});

describe('nextUp', () => {
  const items = (plans: Plan[]) => dayPlan(wed, data({ plans }));
  it('is the next timed plan still ahead', () => {
    const r = nextUp(items([session('run', wed, '07:00'), session('stretch', wed, '18:00')]), '15:00');
    expect(r).toMatchObject({ earlier: false, item: { time: '18:00' } });
  });
  it('falls back to an anytime plan, then to one from earlier', () => {
    expect(nextUp(items([session('run', wed, '07:00'), intention('Read', wed)]), '15:00')?.item.title).toBe('Read');
    expect(nextUp(items([session('run', wed, '07:00')]), '15:00')).toMatchObject({ earlier: true });
  });
});

describe('formatTime', () => {
  it('keeps AM/PM with the time', () => {
    expect(formatTime('17:30')).toBe('5:30\u00A0PM');
  });
});

describe('moveOne', () => {
  it('swaps with the neighbour in the given direction', () => {
    expect(moveOne(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveOne(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
  });
  it('leaves the order alone at either end or for an unknown id', () => {
    const ids = ['a', 'b'];
    expect(moveOne(ids, 'a', -1)).toBe(ids);
    expect(moveOne(ids, 'b', 1)).toBe(ids);
    expect(moveOne(ids, 'z', 1)).toBe(ids);
  });
});

describe('weekOver', () => {
  // Week on screen starts Mon Nov 9 2026; today is Fri Nov 13.
  it('keeps the weekday, one week over', () => {
    expect(weekOver('2026-11-11', '2026-11-09', 1, '2026-11-13')).toBe('2026-11-18');
    expect(weekOver('2026-11-27', '2026-11-23', -1, '2026-11-13')).toBe('2026-11-20');
  });
  it('uses today’s weekday for an item with no day, and never lands before today', () => {
    expect(weekOver(null, '2026-11-09', 1, '2026-11-13')).toBe('2026-11-20');
    expect(weekOver('2026-11-16', '2026-11-16', -1, '2026-11-13')).toBe('2026-11-13');
  });
});

describe('daySlot', () => {
  it('groups timed items by morning, afternoon and evening', () => {
    expect(daySlot('07:30')).toBe('Morning');
    expect(daySlot('12:00')).toBe('Afternoon');
    expect(daySlot('17:00')).toBe('Evening');
    expect(daySlot(null)).toBe('Anytime');
  });
});

describe('groupDayPlans', () => {
  const items = () =>
    dayPlan(
      wed,
      data({
        plans: [session('run', wed, '07:00'), session('stretch', wed, '18:00'), intention('Read', wed), intention('Call', wed, { identityId: 'writer', position: 1 })],
        systems: [system('run', 'weekly', 3), system('stretch', 'daily')],
        systemIdentities: [sysLink('run', 'runner'), sysLink('stretch', 'runner')],
        identities: [
          { id: 'runner', name: 'Runner', accent: 'runner', archivedAt: null },
          { id: 'writer', name: 'Writer', accent: 'writer', archivedAt: null },
        ],
      }),
    );

  it('splits thirds into morning, afternoon, evening and anytime', () => {
    expect(groupDayPlans(items(), 'thirds', []).map((g) => `${g.label}:${g.items.map((i) => i.title).join(',')}`)).toEqual([
      'Morning:run',
      'Evening:stretch',
      'Anytime:Read,Call',
    ]);
  });

  it('puts everything after noon in the second half', () => {
    expect(groupDayPlans(items(), 'halves', []).map((g) => g.label)).toEqual(['Morning', 'Afternoon', 'Anytime']);
  });

  it('groups by the first identity a plan serves', () => {
    expect(
      groupDayPlans(items(), 'identities', [
        { id: 'runner', name: 'Runner' },
        { id: 'writer', name: 'Writer' },
      ]).map((g) => `${g.label}:${g.items.map((i) => i.title).join(',')}`),
    ).toEqual(['Runner:run,stretch,Read', 'Writer:Call']);
  });

  it('keeps a list in position order, timed or not', () => {
    const plans = [session('run', wed, '18:00', { position: 0 }), intention('Read', wed, { position: 1 }), session('stretch', wed, '07:00', { position: 2 })];
    const d = data({ plans, systems: [system('run', 'weekly', 3), system('stretch', 'daily')], systemIdentities: [sysLink('run', 'runner'), sysLink('stretch', 'runner')] });
    expect(orderedDayPlan(wed, d, 'list').map((i) => i.title)).toEqual(['run', 'Read', 'stretch']);
    expect(groupDayPlans(orderedDayPlan(wed, d, 'list'), 'list', [])[0].items.map((i) => i.title)).toEqual(['run', 'Read', 'stretch']);
  });

  it('uses custom section starts, and falls back when the JSON is empty', () => {
    const sections = parseCustomSections(JSON.stringify([{ id: 'early', name: 'Early', start: '06:00' }, { id: 'late', name: 'Late', start: '16:00' }]));
    expect(sections.map((s) => s.name)).toEqual(['Early', 'Late']);
    expect(groupDayPlans(items(), 'custom', [], JSON.stringify(sections)).map((g) => `${g.label}:${g.items.map((i) => i.title).join(',')}`)).toEqual([
      'Early:run',
      'Late:stretch',
      'Anytime:Read,Call',
    ]);
    expect(parseCustomSections('nope').map((s) => s.name)).toEqual(['Morning', 'Afternoon', 'Evening']);
  });
});

describe('timeSlots', () => {
  it('offers the day’s sections, and keeps a time that already belongs there', () => {
    expect(timeSlots('thirds').map((s) => s.label)).toEqual(['Morning', 'Afternoon', 'Evening', 'Anytime']);
    expect(timeSlots('list')).toEqual([]);
    const afternoon = timeSlots('thirds').find((s) => s.key === 'Afternoon')!;
    expect(timeForSlot(afternoon, '07:00', 'thirds')).toBe('13:00');
    expect(timeForSlot(afternoon, '15:30', 'thirds')).toBe('15:30');
    expect(timeForSlot(timeSlots('thirds').find((s) => s.key === 'Anytime')!, '15:30', 'thirds')).toBeNull();
  });
});

describe('plan trackers', () => {
  it('reads an intention metric and a system’s step metrics, and leaves skipped plans unclaimed', () => {
    const write = intention('Draft', wed, { metricId: 'words', amount: 500 });
    const run = session('run', wed, '07:00');
    const skipped = session('stretch', wed, '18:00', { status: 'skipped' });
    const items = dayPlan(wed, data({ plans: [write, run, skipped] }));
    const steps = [
      { systemId: 'run', metricId: 'runs' },
      { systemId: 'run', metricId: null },
      { systemId: 'stretch', metricId: 'strength' },
    ];
    expect(metricIdsForPlan(items.find((i) => i.plan.id === write.id)!, steps)).toEqual(['words']);
    expect(metricIdsForPlan(items.find((i) => i.plan.id === run.id)!, steps)).toEqual(['runs']);
    expect([...claimedMetricIds(items, steps)].sort()).toEqual(['runs', 'words']);
    expect(planClaimingMetric(wed, 'words', data({ plans: [write, run, skipped] }), steps)?.title).toBe('Draft');
    expect(planClaimingMetric(wed, 'strength', data({ plans: [write, run, skipped] }), steps)).toBeNull();
  });
});
