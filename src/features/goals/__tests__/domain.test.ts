import { ahead, currentValue, evenPace, milestoneWhen, nextUp, progress, progressLabel, statusOf } from '@/features/goals/domain';
import type { Goal } from '@/features/goals/model';
import type { Task } from '@/features/tasks/model';

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g',
  title: 'Run a half marathon',
  identityId: null,
  due: '2026-10-11',
  why: null,
  measure: 'number',
  counting: 'Longest run',
  start: 5,
  target: 21,
  unit: 'km',
  milestones: [],
  checkIns: [],
  startDay: '2026-09-01',
  doneAt: null,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});
const today = '2026-09-21'; // 20 of 40 days in

describe('progress', () => {
  it('is the share of the way from start to target, from the latest check-in', () => {
    const g = goal({ checkIns: [{ day: '2026-09-10', value: 9 }, { day: '2026-09-18', value: 13 }] });
    expect(currentValue(g)).toBe(13);
    expect(progress(g)).toBe(0.5);
    expect(progressLabel(g)).toBe('13 of 21 km');
  });

  it('works for numbers that go down, and stops at the ends', () => {
    const debt = goal({ start: 4000, target: 0, unit: '$', checkIns: [{ day: '2026-09-10', value: 3000 }] });
    expect(progress(debt)).toBe(0.25);
    expect(progress(goal({ checkIns: [{ day: '2026-09-10', value: 30 }] }))).toBe(1);
    expect(progress(goal({ checkIns: [{ day: '2026-09-10', value: 2 }] }))).toBe(0);
  });

  it('counts milestones reached', () => {
    const g = goal({ measure: 'milestones', milestones: [{ id: 'a', label: 'Outline', due: null, doneAt: 1 }, { id: 'b', label: 'Draft', due: null, doneAt: null }] });
    expect(progress(g)).toBe(0.5);
    expect(progressLabel(g)).toBe('1 of 2 milestones');
  });
});

describe('pace', () => {
  it('puts an even pace halfway at the halfway day, and nowhere without a date', () => {
    expect(evenPace(goal(), today)).toBe(0.5);
    expect(evenPace(goal({ due: null }), today)).toBeNull();
  });

  it('reads the status with some slack either side', () => {
    const at = (value: number) => statusOf(goal({ checkIns: [{ day: '2026-09-20', value }] }), today);
    expect([at(13), at(12), at(16), at(8), at(21)]).toEqual(['onPace', 'onPace', 'ahead', 'catchingUp', 'reached']);
    expect(statusOf(goal({ due: null }), today)).toBe('open');
    expect(statusOf(goal({ due: '2026-09-10' }), today)).toBe('pastDate');
  });
});

describe('nextUp', () => {
  const task = { id: 't', title: 'Book a gait analysis', goalId: 'g', status: 'open' } as Task;
  it('is the first milestone ahead, else the first open task toward it', () => {
    expect(nextUp(goal({ milestones: [{ id: 'a', label: '10 km', due: null, doneAt: 1 }, { id: 'b', label: '15 km', due: null, doneAt: null }] }), [task])).toBe('15 km');
    expect(nextUp(goal(), [task])).toBe('Book a gait analysis');
    expect(nextUp(goal(), [])).toBeNull();
  });
});

describe('milestone dates', () => {
  const m = (id: string, due: string | null, doneAt: number | null = null) => ({ id, label: id, due, doneAt });

  it('orders what is ahead by date, undated last, and makes the nearest one next', () => {
    const g = goal({ milestones: [m('undated', null), m('later', '2026-10-05'), m('reached', '2026-09-01', 1), m('sooner', '2026-09-25')] });
    expect(ahead(g).map((x) => x.id)).toEqual(['sooner', 'later', 'undated']);
    expect(nextUp(g, [])).toBe('sooner');
  });

  it('says the date and how far off it is, without judging a passed one', () => {
    expect(milestoneWhen(m('a', '2026-09-25'), today)).toBe('By Sep 25 · in 4 days');
    expect(milestoneWhen(m('a', '2026-09-21'), today)).toBe('By Sep 21 · today');
    expect(milestoneWhen(m('a', '2026-09-18'), today)).toBe('By Sep 18 · 3 days ago');
    expect(milestoneWhen(m('a', null), today)).toBeNull();
  });
});
