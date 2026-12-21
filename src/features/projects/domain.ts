// Pure project logic: where a project stands, what's next, and how its date reads.
import type { Project } from '@/features/projects/model';
import type { Task } from '@/features/tasks/model';
import { addDays, diffDays, fmt, parseDay } from '@/shared/lib/dates';

export interface ProjectStats {
  done: number;
  total: number;
  /** Minutes of estimated work still open. */
  leftMins: number;
  open: Task[];
  finished: Task[];
  /** The next win: the open task on the nearest day, else the oldest one with no day. */
  next: Task | null;
}

/** Open tasks in the order to do them: dated ones by day and time, then undated ones as added. */
const nextFirst = (a: Task, b: Task) => {
  if (a.day && b.day) return a.day < b.day ? -1 : a.day > b.day ? 1 : (a.time ?? '99') < (b.time ?? '99') ? -1 : 1;
  if (a.day) return -1;
  if (b.day) return 1;
  return a.createdAt - b.createdAt;
};

export function projectStats(project: Project, tasks: Task[]): ProjectStats {
  const mine = tasks.filter((t) => t.projectId === project.id);
  const open = mine.filter((t) => t.status === 'open').sort(nextFirst);
  const finished = mine.filter((t) => t.status === 'done').sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  return { done: finished.length, total: mine.length, leftMins: open.reduce((sum, t) => sum + (t.mins ?? 0), 0), open, finished, next: open[0] ?? null };
}

/** How far off the date is: "today", "tomorrow", "in 12 days", "3 days ago". */
export function dueIn(due: string, today: string): string {
  const d = diffDays(due, today);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d === -1) return 'yesterday';
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}

/** Due within a week, or already past. */
export const dueSoon = (due: string | null, today: string) => due !== null && diffDays(due, today) <= 7;

/**
 * A plain read on the pace, never a grade: how many wins a week gets it there by its date.
 * Says nothing about speed when there's no date or nothing open.
 */
export function paceLine(project: Project, stats: ProjectStats, today: string): string {
  if (project.doneAt !== null) return 'Finished.';
  if (stats.total === 0) return 'No wins yet. Start with one small first step.';
  if (stats.open.length === 0) return 'Every win is done. Add the next one, or mark it finished.';
  if (!project.due) return 'No date. It moves when you do.';
  const days = diffDays(project.due, today);
  if (days < 0) return 'Its date has passed. Pick a new one, or take the next win.';
  if (days === 0) return `Due today, with ${stats.open.length} ${stats.open.length === 1 ? 'win' : 'wins'} left.`;
  const perWeek = Math.ceil(stats.open.length / Math.max(1, days / 7));
  return days <= 7 ? `${stats.open.length} ${stats.open.length === 1 ? 'win' : 'wins'} left this week.` : `About ${perWeek} ${perWeek === 1 ? 'win' : 'wins'} a week gets you there.`;
}

export type DueChoice = 'week' | 'twoWeeks' | 'month' | 'date' | 'none';
export const DUE_CHOICES: { key: DueChoice; label: string }[] = [
  { key: 'week', label: 'This week' },
  { key: 'twoWeeks', label: 'In 2 weeks' },
  { key: 'month', label: 'In a month' },
  { key: 'date', label: 'Pick a date' },
  { key: 'none', label: 'No date' },
];

/** The date a quick choice stands for: this Sunday, 14 days out, or 30. */
export function dueFor(choice: Exclude<DueChoice, 'date' | 'none'>, today: string): string {
  if (choice === 'week') return addDays(today, (7 - parseDay(today).getDay()) % 7);
  return addDays(today, choice === 'twoWeeks' ? 14 : 30);
}

/** "Due Nov 8", or "No date". */
export const dueLabel = (due: string | null) => (due ? `Due ${fmt.short(due)}` : 'No date');

/** Open projects first by date (dated before undated), then finished ones. */
export function inOrder(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    if ((a.doneAt === null) !== (b.doneAt === null)) return a.doneAt === null ? -1 : 1;
    if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : a.createdAt - b.createdAt;
    if (a.due) return -1;
    if (b.due) return 1;
    return a.createdAt - b.createdAt;
  });
}
