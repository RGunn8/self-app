// Where the hour budget's numbers live: each system's estimate, the hours a day holds by default,
// and any single day given different hours. On this device only for now, like tasks.
import { useMemo } from 'react';

import { type BudgetItem, DEFAULT_HOURS } from '@/features/planning/budget';
import type { PlanItem } from '@/features/planning/domain';
import type { Task } from '@/features/tasks/model';
import { localTable } from '@/shared/db/local';

const estimates = localTable<{ id: string; mins: number }>('system-mins:v1');
/** id is a day key, or 'default'. */
const hours = localTable<{ id: string; hours: number }>('day-hours:v1');

const put = <T extends { id: string }>(table: { setRows: (u: (rows: T[]) => T[]) => void }, row: T | null, id: string) =>
  table.setRows((rows) => [...rows.filter((r) => r.id !== id), ...(row ? [row] : [])]);

/** A system's estimate in minutes; null clears it. */
export const setSystemMins = (systemId: string, mins: number | null) => put(estimates, mins ? { id: systemId, mins } : null, systemId);
export const setDefaultHours = (n: number) => put(hours, { id: 'default', hours: n }, 'default');
/** Hours for one day; null goes back to the default. */
export const setDayHours = (day: string, n: number | null) => put(hours, n ? { id: day, hours: n } : null, day);

/** Each system's estimate, by id. */
export function useSystemMins(): (systemId: string | null | undefined) => number | null {
  const rows = estimates.useRows((s) => s.rows);
  return useMemo(() => {
    const byId = new Map(rows.map((r) => [r.id, r.mins]));
    return (id) => (id ? (byId.get(id) ?? null) : null);
  }, [rows]);
}

export function useDefaultHours(): number {
  return hours.useRows((s) => s.rows.find((r) => r.id === 'default')?.hours ?? DEFAULT_HOURS);
}

/** The hours a day holds: its own if it was given some, else the default. */
export function useDayHours(day: string): number {
  const fallback = useDefaultHours();
  return hours.useRows((s) => s.rows.find((r) => r.id === day)?.hours ?? fallback);
}

/** The hours any day holds, for views that cover many days (the month). */
export function useHoursFor(): (day: string) => number {
  const rows = hours.useRows((s) => s.rows);
  return useMemo(() => {
    const byDay = new Map(rows.map((r) => [r.id, r.hours]));
    const fallback = byDay.get('default') ?? DEFAULT_HOURS;
    return (day) => byDay.get(day) ?? fallback;
  }, [rows]);
}

/** A day's plans and tasks as the budget sees them. Skipped plans are left out. */
export function budgetItems(items: PlanItem[], tasks: Task[], systemMins: (id: string | null) => number | null): BudgetItem[] {
  return [
    ...items
      .filter((i) => i.status !== 'skipped')
      .map((i): BudgetItem => ({ kind: i.kind, mins: i.kind === 'system' ? systemMins(i.plan.systemId) : null, identityId: i.identityIds[0] ?? null, done: i.status === 'done' })),
    ...tasks.map((t): BudgetItem => ({ kind: 'task', mins: t.mins, identityId: t.identityIds[0] ?? null, done: t.status === 'done' })),
  ];
}
