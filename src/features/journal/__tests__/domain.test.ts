import { filterCount, filterEntries, groupEntries, groupLabel, identityForTag, NO_FILTER, parseCapture, stripTags } from '@/features/journal/domain';
import type { JournalEntry } from '@/features/journal/model';
import { parseDay } from '@/shared/lib/dates';

const ids = [
  { id: 'r', name: 'Runner' },
  { id: 'p', name: 'Present parent' },
  { id: 'w', name: 'Writer' },
];
const today = '2026-09-23'; // a Wednesday

describe('parseCapture', () => {
  it('reads a day, a time and a tag out of a line', () => {
    expect(parseCapture('email editor tomorrow at 2pm 15m #writer', ids, today)).toEqual({ title: 'Email editor', day: '2026-09-24', time: '14:00', mins: 15, identityId: 'w' });
  });

  it('takes a doing word alone as a plan with no day', () => {
    expect(parseCapture('call mom', ids, today)).toEqual({ title: 'Call mom', day: null, time: null, mins: null, identityId: null });
  });

  it('leaves a plain thought as a note', () => {
    expect(parseCapture('Felt strong on the hills this morning', ids, today)).toBeNull();
  });

  it('counts a weekday forward from today, today included', () => {
    expect(parseCapture('long run saturday', ids, today)?.day).toBe('2026-09-26');
    expect(parseCapture('I sat with Leo for a while', ids, today)).toBeNull();
    expect(parseCapture('long run wednesday', ids, today)?.day).toBe(today);
    expect(parseCapture('long run monday', ids, today)?.day).toBe('2026-09-28');
  });

  it('reads 12-hour times, with minutes', () => {
    expect(parseCapture('stretch 7:30 am', ids, today)?.time).toBe('07:30');
    expect(parseCapture('stretch 12pm', ids, today)?.time).toBe('12:00');
    expect(parseCapture('stretch 12am', ids, today)?.time).toBe('00:00');
  });

  it('reads estimates in minutes and hours', () => {
    expect(parseCapture('tidy the garage 45 min', ids, today)).toMatchObject({ title: 'Tidy the garage', mins: 45 });
    expect(parseCapture('long run 1.5h saturday', ids, today)).toMatchObject({ title: 'Long run', mins: 90, day: '2026-09-26' });
  });

  it('is nothing when only a day or a tag is left', () => {
    expect(parseCapture('tomorrow #writer', ids, today)).toBeNull();
  });
});

describe('tags', () => {
  it('match the start of a name or of one of its words', () => {
    expect(identityForTag('run', ids)).toBe('r');
    expect(identityForTag('parent', ids)).toBe('p');
    expect(identityForTag('presentp', ids)).toBe('p');
    expect(identityForTag('chef', ids)).toBeNull();
  });

  it('come out of a note, and unknown ones stay in it', () => {
    expect(stripTags('Slow miles today #runner #chef #run', ids)).toEqual({ body: 'Slow miles today #chef', identityIds: ['r'] });
  });
});

describe('groupEntries by day', () => {
  const at = (id: string, day: string, hour: number) => ({ id, loggedAt: parseDay(day).getTime() + hour * 3_600_000 }) as JournalEntry;

  it('puts the newest day first and each day in the order written', () => {
    const groups = groupEntries([at('b', '2026-09-23', 14), at('a', '2026-09-23', 9), at('z', '2026-09-22', 20)], 'day');
    expect(groups.map((g) => [g.key, g.entries.map((e) => e.id)])).toEqual([
      ['2026-09-23', ['a', 'b']],
      ['2026-09-22', ['z']],
    ]);
  });
});

describe('parseCapture with always', () => {
  const ids = [{ id: 'w', name: 'Writer' }];
  it('reads any text as a task', () => {
    expect(parseCapture('Groceries', ids, '2026-11-12')).toBeNull();
    expect(parseCapture('Groceries', ids, '2026-11-12', true)).toEqual({ title: 'Groceries', day: null, time: null, mins: null, identityId: null });
  });
  it('still takes out the day, time, estimate and tag', () => {
    expect(parseCapture('outline chapter tomorrow 9am 45m #writer', ids, '2026-11-12', true)).toEqual({
      title: 'Outline chapter',
      day: '2026-11-13',
      time: '09:00',
      mins: 45,
      identityId: 'w',
    });
  });
});

describe('filterEntries', () => {
  const at = (day: string) => new Date(`${day}T12:00:00`).getTime();
  const note = (id: string, body: string, day: string, identityIds: string[] = [], taskId: string | null = null) => ({ id, body, loggedAt: at(day), identityIds, taskId, createdAt: 0, updatedAt: 0 });
  const all = [
    note('a', 'Long run by the river', '2026-11-02', ['runner']),
    note('b', 'Call the plumber', '2026-11-05', [], 't1'),
    note('c', 'River notes for chapter two', '2026-11-10', ['writer']),
  ];
  const ids = (f: Partial<typeof NO_FILTER>) => filterEntries(all, { ...NO_FILTER, ...f }).map((e) => e.id);

  it('shows everything with no filter', () => expect(ids({})).toEqual(['a', 'b', 'c']));
  it('needs every word, in any order, ignoring case', () => {
    expect(ids({ query: 'river' })).toEqual(['a', 'c']);
    expect(ids({ query: 'CHAPTER river' })).toEqual(['c']);
  });
  it('matches any chosen tag, or untagged', () => {
    expect(ids({ tags: ['runner', 'writer'] })).toEqual(['a', 'c']);
    expect(ids({ tags: ['untagged'] })).toEqual(['b']);
  });
  it('splits notes from ones made into tasks', () => {
    expect(ids({ type: 'tasks' })).toEqual(['b']);
    expect(ids({ type: 'notes' })).toEqual(['a', 'c']);
  });
  it('keeps both date bounds inclusive', () => {
    expect(ids({ from: '2026-11-05', to: '2026-11-10' })).toEqual(['b', 'c']);
    expect(ids({ to: '2026-11-02' })).toEqual(['a']);
  });
  it('counts the parts that are set', () => {
    expect(filterCount(NO_FILTER)).toBe(0);
    expect(filterCount({ ...NO_FILTER, query: 'x', tags: ['untagged'], from: '2026-11-01' })).toBe(3);
  });
});

describe('groupEntries', () => {
  const at = (day: string, h = 12) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00`).getTime();
  const note = (id: string, day: string, h?: number) => ({ id, body: id, loggedAt: at(day, h), identityIds: [], taskId: null, createdAt: 0, updatedAt: 0 });
  // Thu Nov 12 2026; Nov 9 is that week's Monday.
  const all = [note('a', '2025-12-30'), note('b', '2026-10-31'), note('c', '2026-11-10', 9), note('d', '2026-11-09'), note('e', '2026-11-10', 8)];
  const shape = (by: Parameters<typeof groupEntries>[1]) => groupEntries(all, by).map((g) => [g.key, g.entries.map((e) => e.id).join('')]);

  it('groups by week, month and year, newest first, in the order written', () => {
    expect(shape('week')).toEqual([
      ['2026-11-09', 'dec'],
      ['2026-10-26', 'b'],
      ['2025-12-29', 'a'],
    ]);
    expect(shape('month')).toEqual([
      ['2026-11-01', 'dec'],
      ['2026-10-01', 'b'],
      ['2025-12-01', 'a'],
    ]);
    expect(shape('year')).toEqual([
      ['2026', 'bdec'],
      ['2025', 'a'],
    ]);
  });

  it('labels groups relative to today', () => {
    const t = '2026-11-12';
    expect(groupLabel('2026-11-09', 'week', t)).toBe('This week');
    expect(groupLabel('2026-11-02', 'week', t)).toBe('Last week');
    expect(groupLabel('2026-11-01', 'month', t)).toBe('This month');
    expect(groupLabel('2026-10-01', 'month', t)).toBe('October 2026');
    expect(groupLabel('2025', 'year', t)).toBe('2025');
    expect(groupLabel('2026-11-11', 'day', t)).toBe('Yesterday');
  });
});
