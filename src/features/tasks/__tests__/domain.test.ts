import { formatMins, leftOver, someday, tasksOn, totalMins } from '@/features/tasks/domain';
import type { Task } from '@/features/tasks/model';

let n = 0;
const task = (over: Partial<Task>): Task => ({
  id: `t${n++}`,
  title: 'x',
  mins: null,
  day: null,
  time: null,
  identityIds: [],
  projectId: null,
  goalId: null,
  link: null,
  status: 'open',
  doneAt: null,
  position: 0,
  createdAt: n,
  updatedAt: n,
  ...over,
});
const today = '2026-09-23';

describe('formatMins', () => {
  it('reads as minutes, hours, or both', () => {
    expect([5, 45, 60, 90, 125].map(formatMins)).toEqual(['5m', '45m', '1h', '1h 30m', '2h 5m']);
  });
});

describe('a day’s tasks', () => {
  it('puts timed tasks first by time, then anytime ones in their order', () => {
    const all = [
      task({ id: 'c', day: today, position: 1 }),
      task({ id: 'b', day: today, position: 0 }),
      task({ id: 'late', day: today, time: '15:00' }),
      task({ id: 'early', day: today, time: '07:30' }),
      task({ id: 'other', day: '2026-09-24' }),
    ];
    expect(tasksOn(all, today).map((t) => t.id)).toEqual(['early', 'late', 'b', 'c']);
  });

  it('keeps Someday to open tasks with no day, newest first', () => {
    const all = [task({ id: 'old', createdAt: 1 }), task({ id: 'new', createdAt: 9 }), task({ id: 'done', status: 'done' }), task({ id: 'dated', day: today })];
    expect(someday(all).map((t) => t.id)).toEqual(['new', 'old']);
  });

  it('carries over only open tasks from earlier days, oldest first', () => {
    const all = [
      task({ id: 'yesterday', day: '2026-09-22' }),
      task({ id: 'last-week', day: '2026-09-16' }),
      task({ id: 'finished', day: '2026-09-22', status: 'done' }),
      task({ id: 'today', day: today }),
      task({ id: 'someday' }),
    ];
    expect(leftOver(all, today).map((t) => t.id)).toEqual(['last-week', 'yesterday']);
  });

  it('adds up estimates, counting none as nothing', () => {
    expect(totalMins([{ mins: 20 }, { mins: null }, { mins: 45 }])).toBe(65);
  });
});
