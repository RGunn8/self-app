// The day's hour budget, as pure logic: how much time what's on a day adds up to, against the
// hours the day can hold. System sessions use their system's estimate and tasks their own;
// intentions take no time from the budget.
import { formatMins } from '@/features/tasks/domain';

export const DEFAULT_HOURS = 5;
export const HOURS_MIN = 1;
export const HOURS_MAX = 16;
/** The hours offered when planning a day. */
export const HOUR_CHOICES = [2, 3, 4, 5, 6, 7, 8, 10] as const;

/** One thing on a day, as the budget sees it. */
export interface BudgetItem {
  kind: 'system' | 'intention' | 'task';
  /** Its estimate in minutes; null when it has none. */
  mins: number | null;
  /** The identity whose color it takes in the bar; null for none. */
  identityId: string | null;
  done: boolean;
}

export interface Load {
  mins: number;
  /** Sessions and tasks with no estimate: they count as nothing, and the bar says so. */
  unestimated: number;
  /** What has time on it, done first, for the bar. */
  parts: { identityId: string | null; mins: number; done: boolean }[];
}

export function dayLoad(items: BudgetItem[]): Load {
  const timed = items.filter((i) => i.kind !== 'intention' && i.mins !== null && i.mins > 0);
  return {
    mins: timed.reduce((sum, i) => sum + i.mins!, 0),
    unestimated: items.filter((i) => i.kind !== 'intention' && (i.mins === null || i.mins <= 0)).length,
    parts: [...timed.filter((i) => i.done), ...timed.filter((i) => !i.done)].map((i) => ({ identityId: i.identityId, mins: i.mins!, done: i.done })),
  };
}

/** How the load sits against the day's hours: "1h 40m left open", "A full day", "20m over". */
export function budgetNote(mins: number, capMins: number): string {
  if (mins === capMins) return 'A full day';
  return mins < capMins ? `${formatMins(capMins - mins)} left open` : `${formatMins(mins - capMins)} over`;
}
