// All goal writes. Local for now (store.ts); the calls are what an API-backed version keeps.
import { randomUUID } from 'expo-crypto';

import type { Goal } from '@/features/goals/model';
import { getGoals, setGoals } from '@/features/goals/store';
import { getTasks, setTasks } from '@/features/tasks/store';
import { today } from '@/shared/lib/dates';

export interface GoalInput {
  title: string;
  identityId: string | null;
  due: string | null;
  why: string | null;
  measure: 'number' | 'milestones';
  counting: string | null;
  start: number;
  target: number;
  unit: string;
}

const patch = (id: string, set: (g: Goal) => Partial<Goal>) => setGoals((all) => all.map((g) => (g.id === id ? { ...g, ...set(g), updatedAt: Date.now() } : g)));

const clean = (input: GoalInput) => ({
  title: input.title.trim(),
  identityId: input.identityId,
  due: input.due,
  why: input.why?.trim() || null,
  measure: input.measure,
  counting: input.counting?.trim() || null,
  start: input.start,
  target: input.target,
  unit: input.unit.trim(),
});

export const goalsRepo = {
  add(input: GoalInput, milestones: string[] = []) {
    const now = Date.now();
    const goal: Goal = {
      id: randomUUID(),
      ...clean(input),
      milestones: milestones.map((label) => label.trim()).filter(Boolean).map((label) => ({ id: randomUUID(), label, due: null, doneAt: null })),
      checkIns: [],
      startDay: today(),
      doneAt: null,
      createdAt: now,
      updatedAt: now,
    };
    setGoals((all) => [...all, goal]);
    return goal.id;
  },
  update(id: string, input: GoalInput) {
    patch(id, () => clean(input));
  },
  setDone(id: string, done: boolean) {
    patch(id, () => ({ doneAt: done ? Date.now() : null }));
  },
  /** Log where the number stands on a day; a second value the same day replaces the first. */
  checkIn(id: string, day: string, value: number) {
    patch(id, (g) => ({ checkIns: [...g.checkIns.filter((c) => c.day !== day), { day, value }] }));
  },
  removeCheckIn(id: string, day: string) {
    patch(id, (g) => ({ checkIns: g.checkIns.filter((c) => c.day !== day) }));
  },
  addMilestone(id: string, label: string) {
    if (!label.trim()) return;
    patch(id, (g) => ({ milestones: [...g.milestones, { id: randomUUID(), label: label.trim(), due: null, doneAt: null }] }));
  },
  /** Give a milestone a date to reach it by; null takes the date off. */
  setMilestoneDue(id: string, milestoneId: string, due: string | null) {
    patch(id, (g) => ({ milestones: g.milestones.map((m) => (m.id === milestoneId ? { ...m, due } : m)) }));
  },
  toggleMilestone(id: string, milestoneId: string) {
    patch(id, (g) => ({ milestones: g.milestones.map((m) => (m.id === milestoneId ? { ...m, doneAt: m.doneAt === null ? Date.now() : null } : m)) }));
  },
  removeMilestone(id: string, milestoneId: string) {
    patch(id, (g) => ({ milestones: g.milestones.filter((m) => m.id !== milestoneId) }));
  },
  /** Delete a goal. Its tasks stay, no longer toward anything. Returns what an undo needs. */
  remove(id: string): { goal: Goal; taskIds: string[] } | undefined {
    const goal = getGoals().find((g) => g.id === id);
    if (!goal) return undefined;
    const taskIds = getTasks().filter((t) => t.goalId === id).map((t) => t.id);
    setGoals((all) => all.filter((g) => g.id !== id));
    setTasks((all) => all.map((t) => (t.goalId === id ? { ...t, goalId: null } : t)));
    return { goal, taskIds };
  },
  restore({ goal, taskIds }: { goal: Goal; taskIds: string[] }) {
    setGoals((all) => (all.some((g) => g.id === goal.id) ? all : [...all, goal]));
    setTasks((all) => all.map((t) => (taskIds.includes(t.id) ? { ...t, goalId: goal.id } : t)));
  },
};
