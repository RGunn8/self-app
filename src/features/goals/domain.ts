// Pure goal logic: how far along a goal is, where an even pace would have it, and how that reads.
import type { Goal, Milestone } from '@/features/goals/model';
import type { Task } from '@/features/tasks/model';
import { dayKey, diffDays, fmt } from '@/shared/lib/dates';

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** 12.5 → "12.5", 5000 → "5,000". */
export const formatNumber = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-US');

/** The latest logged value, or where it started. */
export function currentValue(goal: Goal): number {
  const latest = [...goal.checkIns].sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  return latest ? latest.value : goal.start;
}

/** How far along, 0 to 1: the number's share of the way from start to target, or milestones reached. */
export function progress(goal: Goal): number {
  if (goal.measure === 'milestones') return goal.milestones.length ? goal.milestones.filter((m) => m.doneAt !== null).length / goal.milestones.length : 0;
  const span = goal.target - goal.start;
  return span === 0 ? 0 : clamp01((currentValue(goal) - goal.start) / span);
}

/** Where an even pace would have it today, 0 to 1. Null without a date. */
export function evenPace(goal: Goal, today: string): number | null {
  if (!goal.due) return null;
  const total = diffDays(goal.due, goal.startDay);
  return total <= 0 ? 1 : clamp01(diffDays(today, goal.startDay) / total);
}

export type GoalStatus = 'reached' | 'ahead' | 'onPace' | 'catchingUp' | 'pastDate' | 'open';

/** A slack of a tenth either side counts as on pace, so a quiet week doesn't flip the word. */
const SLACK = 0.1;

export function statusOf(goal: Goal, today: string): GoalStatus {
  const now = progress(goal);
  if (goal.doneAt !== null || now >= 1) return 'reached';
  const pace = evenPace(goal, today);
  if (pace === null) return 'open';
  if (goal.due! < today) return 'pastDate';
  if (now >= pace + SLACK) return 'ahead';
  return now >= pace - SLACK ? 'onPace' : 'catchingUp';
}

export const STATUS_LABEL: Record<GoalStatus, string> = {
  reached: 'Reached',
  ahead: 'Ahead',
  onPace: 'On pace',
  catchingUp: 'Catching up',
  pastDate: 'Past its date',
  open: 'No date',
};

/** "12 of 21 km", or "2 of 5 milestones". */
export function progressLabel(goal: Goal): string {
  if (goal.measure === 'milestones') return `${goal.milestones.filter((m) => m.doneAt !== null).length} of ${goal.milestones.length} milestones`;
  return `${formatNumber(currentValue(goal))} of ${formatNumber(goal.target)}${goal.unit ? ` ${goal.unit}` : ''}`;
}

/** What it's measured by, in a few words. */
export const measureLabel = (goal: Goal) => (goal.measure === 'milestones' ? 'Milestones' : goal.counting || goal.unit || 'A number');

/** Milestones still ahead, in the order to reach them: dated ones soonest first, then undated ones as listed. */
export function ahead(goal: Goal): Milestone[] {
  const open = goal.milestones.filter((m) => m.doneAt === null);
  return [...open.filter((m) => m.due).sort((a, b) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : 0)), ...open.filter((m) => !m.due)];
}

/** The line under a milestone: when it was reached, or the date it's for and how far off that is. Null with neither. */
export function milestoneWhen(m: Milestone, today: string): string | null {
  if (m.doneAt !== null) return `Reached ${fmt.short(dayKey(m.doneAt))}`;
  if (!m.due) return null;
  const d = diffDays(m.due, today);
  const off = d === 0 ? 'today' : d === 1 ? 'tomorrow' : d > 1 ? `in ${d} days` : d === -1 ? 'yesterday' : `${-d} days ago`;
  return `By ${fmt.short(m.due)} · ${off}`;
}

/** What comes next: the nearest milestone still ahead, else the first open task toward it. */
export function nextUp(goal: Goal, tasks: Task[]): string | null {
  const milestone = ahead(goal)[0];
  if (milestone) return milestone.label;
  return tasks.find((t) => t.goalId === goal.id && t.status === 'open')?.title ?? null;
}

/** Open goals first by date (dated before undated), then reached ones. */
export function inOrder(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => {
    if ((a.doneAt === null) !== (b.doneAt === null)) return a.doneAt === null ? -1 : 1;
    if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : a.createdAt - b.createdAt;
    if (a.due) return -1;
    if (b.due) return 1;
    return a.createdAt - b.createdAt;
  });
}
