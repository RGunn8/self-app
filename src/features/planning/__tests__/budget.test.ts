import { type BudgetItem, budgetNote, dayLoad } from '@/features/planning/budget';

const item = (over: Partial<BudgetItem>): BudgetItem => ({ kind: 'task', mins: null, identityId: null, done: false, ...over });

describe('dayLoad', () => {
  it('adds up sessions and tasks, and takes nothing for intentions', () => {
    const load = dayLoad([item({ kind: 'system', mins: 45, identityId: 'r' }), item({ kind: 'intention' }), item({ mins: 20 })]);
    expect(load.mins).toBe(65);
    expect(load.unestimated).toBe(0);
  });

  it('counts sessions and tasks without an estimate, but not intentions', () => {
    expect(dayLoad([item({ kind: 'system' }), item({}), item({ kind: 'intention' }), item({ mins: 10 })])).toMatchObject({ mins: 10, unestimated: 2 });
  });

  it('puts done time first in the bar', () => {
    const load = dayLoad([item({ mins: 30, identityId: 'a' }), item({ mins: 15, identityId: 'b', done: true })]);
    expect(load.parts).toEqual([
      { identityId: 'b', mins: 15, done: true },
      { identityId: 'a', mins: 30, done: false },
    ]);
  });
});

describe('budgetNote', () => {
  it('says what is left, when it is full, and how far over', () => {
    expect(budgetNote(200, 300)).toBe('1h 40m left open');
    expect(budgetNote(300, 300)).toBe('A full day');
    expect(budgetNote(320, 300)).toBe('20m over');
  });
});
