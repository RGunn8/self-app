// Pure task logic: what's on a day, what's left over, and how estimates read.
import type { Task } from '@/features/tasks/model';
import { addDays } from '@/shared/lib/dates';

/** The estimates offered when making a task, in minutes. */
export const ESTIMATES = [5, 10, 15, 30, 45, 60, 90, 120] as const;

/** 45 → "45m", 60 → "1h", 90 → "1h 30m". */
export function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Timed ones by time, then anytime ones in their own order. */
const inOrder = (a: Task, b: Task) => {
  if (a.time && b.time) return a.time < b.time ? -1 : a.time > b.time ? 1 : 0;
  if (a.time) return -1;
  if (b.time) return 1;
  return a.position - b.position || a.createdAt - b.createdAt;
};

/** A day's tasks, open and done. */
export const tasksOn = (tasks: Task[], day: string): Task[] => tasks.filter((t) => t.day === day).sort(inOrder);

/** Tasks with no day yet, open ones only, newest first. */
export const someday = (tasks: Task[]): Task[] => tasks.filter((t) => t.day === null && t.status === 'open').sort((a, b) => b.createdAt - a.createdAt);

/** Open tasks from earlier days: they don't expire, so each waits for a decision. Oldest first. */
export const leftOver = (tasks: Task[], today: string): Task[] =>
  tasks.filter((t) => t.day !== null && t.day < today && t.status === 'open').sort((a, b) => (a.day! < b.day! ? -1 : a.day! > b.day! ? 1 : inOrder(a, b)));

/** The minutes a set of tasks adds up to; tasks without an estimate count as nothing. */
export const totalMins = (tasks: Pick<Task, 'mins'>[]): number => tasks.reduce((sum, t) => sum + (t.mins ?? 0), 0);

/** The next few days a task can be put on, starting today. */
export const dayChoices = (today: string, n = 5): string[] => Array.from({ length: n }, (_, i) => addDays(today, i));
