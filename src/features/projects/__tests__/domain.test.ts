import { dueFor, dueIn, dueSoon, inOrder, paceLine, projectStats } from '@/features/projects/domain';
import type { Project } from '@/features/projects/model';
import type { Task } from '@/features/tasks/model';

const today = '2026-09-23'; // a Wednesday
let n = 0;
const task = (over: Partial<Task>): Task => ({
  id: `t${n++}`,
  title: 'x',
  mins: null,
  day: null,
  time: null,
  identityIds: [],
  projectId: 'p',
  goalId: null,
  link: null,
  status: 'open',
  doneAt: null,
  position: 0,
  createdAt: n,
  updatedAt: n,
  ...over,
});
const project = (over: Partial<Project> = {}): Project => ({ id: 'p', name: 'Trip', identityId: null, due: null, doneAt: null, createdAt: 1, updatedAt: 1, ...over });

describe('projectStats', () => {
  it('counts its own tasks, the time left, and picks the next win', () => {
    const tasks = [
      task({ id: 'undated', mins: 30 }),
      task({ id: 'friday', day: '2026-09-25', mins: 20 }),
      task({ id: 'today', day: today, mins: 10 }),
      task({ id: 'finished', status: 'done', mins: 60, doneAt: 5 }),
      task({ id: 'elsewhere', projectId: 'other' }),
    ];
    const s = projectStats(project(), tasks);
    expect([s.done, s.total, s.leftMins]).toEqual([1, 4, 60]);
    expect(s.open.map((t) => t.id)).toEqual(['today', 'friday', 'undated']);
    expect(s.next?.id).toBe('today');
  });
});

describe('dates', () => {
  it('reads how far off a date is', () => {
    expect(['2026-09-23', '2026-09-24', '2026-10-05', '2026-09-20'].map((d) => dueIn(d, today))).toEqual(['today', 'tomorrow', 'in 12 days', '3 days ago']);
  });

  it('is soon within a week or once past, never without a date', () => {
    expect([dueSoon('2026-09-30', today), dueSoon('2026-10-01', today), dueSoon('2026-09-01', today), dueSoon(null, today)]).toEqual([true, false, true, false]);
  });

  it('turns quick choices into dates', () => {
    expect([dueFor('week', today), dueFor('twoWeeks', today), dueFor('month', today)]).toEqual(['2026-09-27', '2026-10-07', '2026-10-23']);
  });
});

describe('paceLine', () => {
  const stats = (open: number, done = 0) => projectStats(project(), [...Array.from({ length: open }, () => task({})), ...Array.from({ length: done }, () => task({ status: 'done' }))]);

  it('says how many wins a week gets there', () => {
    expect(paceLine(project({ due: '2026-10-21' }), stats(8), today)).toBe('About 2 wins a week gets you there.');
  });

  it('never grades: a passed date, no date, and nothing open each get a plain line', () => {
    expect(paceLine(project({ due: '2026-09-01' }), stats(2), today)).toMatch(/date has passed/);
    expect(paceLine(project(), stats(2), today)).toMatch(/No date/);
    expect(paceLine(project({ due: '2026-10-21' }), stats(0, 3), today)).toMatch(/Every win is done/);
    expect(paceLine(project(), stats(0), today)).toMatch(/No wins yet/);
  });
});

describe('inOrder', () => {
  it('lists open projects by date, undated after, finished last', () => {
    const list = [project({ id: 'undated' }), project({ id: 'done', due: '2026-09-01', doneAt: 9 }), project({ id: 'later', due: '2026-11-01' }), project({ id: 'sooner', due: '2026-10-01' })];
    expect(inOrder(list).map((p) => p.id)).toEqual(['sooner', 'later', 'undated', 'done']);
  });
});
