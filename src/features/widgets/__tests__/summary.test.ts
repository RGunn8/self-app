/// <reference types="jest" />
import type { Entry } from '@/features/logging/model';
import type { Plan } from '@/features/planning/model';
import type { DayData } from '@/features/progress/dayScore';
import type { System, SystemIdentity } from '@/features/systems/model';
import { signedOutProps, todaySummary, WIDGET_ITEMS } from '@/features/widgets/summary';
import { addDays, parseDay } from '@/shared/lib/dates';
import { identityAccents } from '@/shared/theme/tokens';

const row = { createdAt: 0, updatedAt: 0, deletedAt: null };
const day = '2026-09-23'; // a Wednesday
let n = 0;

const plan = (title: string, over: Partial<Plan> = {}): Plan => ({
  ...row,
  id: `p${n++}`,
  day,
  time: null,
  kind: 'intention',
  systemId: null,
  identityId: 'runner',
  title,
  metricId: null,
  amount: null,
  status: 'planned',
  entryId: null,
  position: n,
  ...over,
});
const entry = (d: string) =>
  ({ ...row, id: `e${n++}`, metricId: `m${n}`, value: 1, loggedAt: parseDay(d).getTime() + 9 * 3_600_000, source: 'manual', systemCompletionId: null }) as Entry;

function data(over: Partial<DayData> = {}): DayData {
  return {
    entries: [],
    metrics: [],
    links: [],
    completions: [],
    systems: [{ ...row, id: 'stretch', name: 'Stretch', description: null, cue: 'c', frequency: 'daily', timesPerWeek: 0 } as System],
    systemIdentities: [{ ...row, id: 's', systemId: 'stretch', identityId: 'writer' } as SystemIdentity],
    identities: [
      { id: 'runner', name: 'Runner', accent: 'runner', archivedAt: null },
      { id: 'writer', name: 'Writer', accent: 'writer', archivedAt: null },
    ],
    pauses: [],
    plans: [],
    ...over,
  } as DayData;
}

const on = { dayScoreEnabled: true, planningEnabled: true };

describe('todaySummary', () => {
  it('lists open plans first, then done ones, with each identity’s colour', () => {
    const plans = [plan('Run', { status: 'done' }), plan('Read'), plan('Stretch', { kind: 'system', systemId: 'stretch', identityId: null, title: null, time: '07:30' })];
    const s = todaySummary(day, data({ plans }), on);
    expect(s.items.map((i) => `${i.done ? 'x' : ' '} ${i.title} ${i.time ?? '-'}`)).toEqual(['  Stretch 7:30 AM', '  Read -', 'x Run -']);
    expect(s.items[0].color.light).toBe(identityAccents.writer.base);
    expect(s.items[1].color.light).toBe(identityAccents.runner.base);
    expect(s.headline).toBe('1 of 3 kept');
    expect(s.label).toBe('Wednesday');
    expect(s.signedIn).toBe(true);
  });

  it('shows at most a few plans and counts the rest', () => {
    const plans = Array.from({ length: WIDGET_ITEMS + 2 }, (_, i) => plan(`P${i}`));
    const s = todaySummary(day, data({ plans }), on);
    expect(s.items).toHaveLength(WIDGET_ITEMS);
    expect(s.more).toBe(2);
  });

  it('leaves skipped plans out, and says when everything is kept', () => {
    const plans = [plan('Run', { status: 'done' }), plan('Read', { status: 'skipped' })];
    const s = todaySummary(day, data({ plans }), on);
    expect(s.items.map((i) => i.title)).toEqual(['Run']);
    expect(s.headline).toBe('All 1 kept');
  });

  it('hides plans for archived identities', () => {
    const d = data({ plans: [plan('Run')] });
    d.identities = d.identities.map((i) => (i.id === 'runner' ? { ...i, archivedAt: 1 } : i));
    expect(todaySummary(day, d, on).items).toEqual([]);
  });

  it('has no ring when the day score is off', () => {
    expect(todaySummary(day, data({ plans: [plan('Run')] }), { ...on, dayScoreEnabled: false })).not.toHaveProperty('ring');
    expect(todaySummary(day, data({ plans: [plan('Run', { status: 'done' })] }), on).ring).toBeGreaterThan(0);
  });

  it('with planning off, shows no plans and counts the day’s votes', () => {
    const off = { ...on, planningEnabled: false };
    const s = todaySummary(day, data({ plans: [plan('Run')], entries: [entry(day), entry(day)] }), off);
    expect(s.items).toEqual([]);
    expect(s.headline).toBe('2 votes today');
    expect(todaySummary(day, data(), off).headline).toBe('Nothing logged yet');
  });

  // Widget props go into UserDefaults, which throws on null (it crashed the app at launch).
  it('never puts null in the props', () => {
    const hasNull = (v: unknown): boolean =>
      v === null || (typeof v === 'object' && Object.values(v as object).some(hasNull));
    expect(hasNull(signedOutProps)).toBe(false);
    const plans = [plan('Run'), plan('Read', { time: '07:00' })];
    expect(hasNull(todaySummary(day, data({ plans }), on))).toBe(false);
    expect(hasNull(todaySummary(day, data({ plans }), { dayScoreEnabled: false, planningEnabled: false }))).toBe(false);
  });

  it('builds tomorrow from its own plans, for the midnight entry', () => {
    const tomorrow = addDays(day, 1);
    const d = data({ plans: [plan('Run'), plan('Swim', { day: tomorrow })] });
    expect(todaySummary(tomorrow, d, on).items.map((i) => i.title)).toEqual(['Swim']);
    expect(todaySummary(addDays(day, 2), d, on).headline).toBe('Plan your day');
  });
});
