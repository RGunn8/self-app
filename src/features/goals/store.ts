// Goals, kept on this device only while the backend is being replaced. Everything else reads
// through useGoals and writes through repo.ts, so swapping this for an API touches only here.
import type { Goal } from '@/features/goals/model';
import { localTable } from '@/shared/db/local';

const table = localTable<Goal>('goals:v1', (a, b) => a.createdAt - b.createdAt);
// Milestones saved before they could carry a date lack the field; fill it in once, on load.
table.setRows((rows) =>
  rows.some((g) => g.milestones.some((m) => m.due === undefined)) ? rows.map((g) => ({ ...g, milestones: g.milestones.map((m) => ({ ...m, due: m.due ?? null })) })) : rows,
);

export const useGoals = () => table.useRows((s) => s.rows);
export const getGoals = table.getRows;
export const setGoals = table.setRows;
