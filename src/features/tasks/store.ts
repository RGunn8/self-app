// Tasks, kept on this device only while the backend is being replaced. Everything else reads
// through useTasks and writes through repo.ts, so swapping this for an API touches only here.
import type { Task } from '@/features/tasks/model';
import { localTable } from '@/shared/db/local';

const table = localTable<Task>('tasks:v1');
// Tasks saved before projects and goals existed lack those fields; fill them in once, on load.
table.setRows((rows) =>
  rows.some((t) => t.projectId === undefined || t.goalId === undefined) ? rows.map((t) => ({ ...t, projectId: t.projectId ?? null, goalId: t.goalId ?? null })) : rows,
);

export const useTasks = () => table.useRows((s) => s.rows);
export const getTasks = table.getRows;
export const setTasks = table.setRows;
