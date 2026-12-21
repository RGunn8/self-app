// All task writes. Local for now (store.ts); the calls are what an API-backed version keeps.
import { randomUUID } from 'expo-crypto';

import type { Task } from '@/features/tasks/model';
import { getTasks, setTasks } from '@/features/tasks/store';

export interface TaskInput {
  title: string;
  mins: number | null;
  day: string | null;
  time: string | null;
  identityIds: string[];
  link: string | null;
  projectId?: string | null;
  goalId?: string | null;
}

const nextPosition = (day: string | null) => getTasks().reduce((m, t) => (t.day === day ? Math.max(m, t.position + 1) : m), 0);

const patch = (id: string, set: Partial<Task>) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...set, updatedAt: Date.now() } : t)));

const clean = (input: TaskInput) => ({
  title: input.title.trim(),
  mins: input.mins,
  day: input.day,
  // A time only means something on a day.
  time: input.day ? input.time : null,
  identityIds: [...new Set(input.identityIds)],
  link: input.link?.trim() || null,
  projectId: input.projectId ?? null,
  goalId: input.goalId ?? null,
});

export const tasksRepo = {
  add(input: TaskInput) {
    const now = Date.now();
    const task: Task = { id: randomUUID(), ...clean(input), status: 'open', doneAt: null, position: nextPosition(input.day), createdAt: now, updatedAt: now };
    setTasks((all) => [...all, task]);
    return task.id;
  },
  update(id: string, input: TaskInput) {
    const before = getTasks().find((t) => t.id === id);
    patch(id, { ...clean(input), ...(before && before.day !== input.day ? { position: nextPosition(input.day) } : null) });
  },
  setDone(id: string, done: boolean) {
    patch(id, { status: done ? 'done' : 'open', doneAt: done ? Date.now() : null });
  },
  /** Put a task on a day, or back in Someday with null. Its time goes with the day it leaves. */
  setDay(id: string, day: string | null) {
    patch(id, { day, time: null, position: nextPosition(day) });
  },
  /** Delete a task. Returns it, so an undo can put it back. */
  remove(id: string): Task | undefined {
    const gone = getTasks().find((t) => t.id === id);
    setTasks((all) => all.filter((t) => t.id !== id));
    return gone;
  },
  restore(task: Task) {
    setTasks((all) => (all.some((t) => t.id === task.id) ? all : [...all, task]));
  },
};
