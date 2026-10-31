// Win the day: set an intention in the morning, then either pick trackers that decide the win
// automatically, or make the call yourself in the evening. Either way the record adds up.
import type { DayGoal, DayRecord } from '@/features/days/model';
import { aggregate, type EntryPoint, type MetricDef } from '@/features/metrics/domain';
import { addDays, daysBetween } from '@/shared/lib/dates';

/** From this hour, Today asks for the review instead of the intention. */
export const EVENING_HOUR = 17;

export type DayStatus = 'won' | 'lost' | 'open' | 'none' | 'future';

export interface WeekDay {
  day: string;
  /** won / lost: reviewed · open: intention set, not reviewed yet · none: no intention · future */
  status: DayStatus;
  record: DayRecord | null;
}

export interface WeekRecord {
  weekStart: string;
  days: WeekDay[];
  won: number;
  lost: number;
}

export const recordOn = (days: DayRecord[], day: string) => days.find((d) => d.day === day) ?? null;

/** A day was started when it has an intention, win trackers, or both. */
const started = (record: DayRecord | null) => !!record?.intention || (record as ResolvedDay | null)?.goals?.length;

export function statusOf(record: DayRecord | null, day: string, asOf: string): DayStatus {
  if (day > asOf) return 'future';
  if (record?.result) return record.result;
  return started(record) ? 'open' : 'none';
}

/** Each day of the week and the week's won–lost record, as of `asOf`. */
export function weekRecord(days: DayRecord[], weekStartKey: string, asOf: string): WeekRecord {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const week = daysBetween(weekStartKey, addDays(weekStartKey, 6)).map((day) => {
    const record = byDay.get(day) ?? null;
    return { day, record, status: statusOf(record, day, asOf) };
  });
  return {
    weekStart: weekStartKey,
    days: week,
    won: week.filter((d) => d.status === 'won').length,
    lost: week.filter((d) => d.status === 'lost').length,
  };
}

/** The last `n` weeks' records ending with the week of `weekStartKey`, oldest first. */
export function recentWeeks(days: DayRecord[], weekStartKey: string, asOf: string, n: number): WeekRecord[] {
  return Array.from({ length: n }, (_, i) => weekRecord(days, addDays(weekStartKey, -7 * (n - 1 - i)), asOf));
}

/**
 * Days won in a row, counting back from `asOf`. Today not reviewed yet doesn't break it, and
 * neither does a day with no intention: only a day called lost does.
 */
export function winStreak(days: DayRecord[], asOf: string): number {
  const byDay = new Map(days.filter((d) => d.result).map((d) => [d.day, d.result]));
  const reviewed = [...byDay.keys()].sort();
  let n = 0;
  for (let i = reviewed.length - 1; i >= 0; i--) {
    if (reviewed[i] > asOf) continue;
    if (byDay.get(reviewed[i]) !== 'won') break;
    n++;
  }
  return n;
}

/** Won and lost days between two day keys, inclusive. */
export function rangeRecord(days: DayRecord[], from: string, to: string): { won: number; lost: number } {
  const inRange = days.filter((d) => d.day >= from && d.day <= to);
  return allTime(inRange);
}

export function allTime(days: DayRecord[]): { won: number; lost: number } {
  return {
    won: days.filter((d) => d.result === 'won').length,
    lost: days.filter((d) => d.result === 'lost').length,
  };
}

/** 4–1 */
export const formatRecord = (won: number, lost: number) => `${won}–${lost}`;

export type DayPhase = 'start' | 'underway' | 'review' | 'done';

/** What Today should offer: set an intention, carry it, review it, or show how it went. */
export function phaseOf(record: DayRecord | null, hour: number): DayPhase {
  if (record?.result) return 'done';
  if (hour >= EVENING_HOUR) return 'review';
  return started(record) ? 'underway' : 'start';
}

/** Yesterday, when its intention was set but never reviewed: Today offers to close it out. */
export function unreviewedYesterday(days: DayRecord[], today: string): DayRecord | null {
  const y = recordOn(days, addDays(today, -1));
  return started(y) && !y!.result ? y : null;
}

// ── Trackers as win conditions ────────────────────────────────────────────────────────────────

/** How many trackers a day can be won on. Few enough to be a clear target. */
export const MAX_GOALS = 3;

export interface GoalProgress {
  goal: DayGoal;
  metric: MetricDef;
  /** The day's value so far, aggregated the way the tracker aggregates. */
  value: number;
  met: boolean;
}

export function goalProgress(goal: DayGoal, metric: MetricDef, points: EntryPoint[]): GoalProgress {
  const value = aggregate(points.filter((p) => p.metricId === metric.id && p.day === goal.day).map((p) => p.value), metric.aggregation) ?? 0;
  const met = metric.direction === 'atLeast' ? value >= goal.target : value <= goal.target;
  return { goal, metric, value, met };
}

/**
 * The win a day's trackers decide, or null while it's still open. Won once every goal is met.
 * "At most" goals hold all day, so on the day itself they can only win alongside an "at least"
 * goal that's been reached; once the day is over, a limit that held counts as met.
 */
export function trackedResult(progress: GoalProgress[], day: string, asOf: string): DayRecord['result'] {
  if (progress.length === 0 || day > asOf) return null;
  const allMet = progress.every((p) => p.met);
  if (day < asOf) return allMet ? 'won' : 'lost';
  const reached = progress.some((p) => p.metric.direction === 'atLeast');
  return allMet && reached ? 'won' : null;
}

/** A day with its goals' progress and the result that counts: the person's own call, else the trackers'. */
export interface ResolvedDay extends DayRecord {
  goals: GoalProgress[];
  /** What the trackers alone say, for showing beside an override. */
  trackedResult: DayRecord['result'];
}

/** Every day with its goals resolved against what was logged. Goals on missing trackers are dropped. */
export function resolveDays(days: DayRecord[], goals: DayGoal[], metrics: MetricDef[], pointsOf: (metricId: string) => EntryPoint[], asOf: string): ResolvedDay[] {
  const metricById = new Map(metrics.map((m) => [m.id, m]));
  const goalsByDay = new Map<string, DayGoal[]>();
  for (const g of goals) goalsByDay.set(g.day, [...(goalsByDay.get(g.day) ?? []), g]);
  return days.map((d) => {
    const progress = (goalsByDay.get(d.day) ?? []).flatMap((g) => {
      const metric = metricById.get(g.metricId);
      return metric ? [goalProgress(g, metric, pointsOf(metric.id))] : [];
    });
    const tracked = trackedResult(progress, d.day, asOf);
    return { ...d, goals: progress, trackedResult: tracked, result: d.result ?? tracked };
  });
}

/** A sensible target for today: the tracker's own goal when it's daily, otherwise one usual log. */
export function defaultTarget(metric: Pick<MetricDef, 'period' | 'target' | 'aggregation'> & { defaultAmount: number }): number {
  if (metric.period === 'day') return metric.target;
  return metric.aggregation === 'count' ? 1 : metric.defaultAmount;
}

// ── Locking the plan ──────────────────────────────────────────────────────────────────────────

/**
 * Whether a day's win trackers can no longer change: past days always, today from the lock time
 * (HH:mm, null for never), future days never. Keeps the target from moving once the day is underway.
 */
export function trackersLocked(day: string, today: string, now: string, lockTime: string | null): boolean {
  if (day < today) return true;
  if (day > today) return false;
  return lockTime !== null && now >= lockTime;
}

// ── Tough weeks ───────────────────────────────────────────────────────────────────────────────

export interface WeekOutlook {
  /** More lost than won (at least two lost), or the last two decided days both lost. */
  tough: boolean;
  won: number;
  lost: number;
  /** Today (unless already decided) and the days after it this week. */
  daysLeft: number;
}

export function weekOutlook(week: WeekRecord, today: string): WeekOutlook {
  const decided = week.days.filter((d) => d.status === 'won' || d.status === 'lost');
  const lastTwo = decided.slice(-2);
  const daysLeft = week.days.filter((d) => d.day >= today && d.status !== 'won' && d.status !== 'lost').length;
  const tough = (week.lost >= 2 && week.lost > week.won) || (lastTwo.length === 2 && lastTwo.every((d) => d.status === 'lost'));
  return { tough, won: week.won, lost: week.lost, daysLeft };
}

/** The honest, hopeful math: how the week can still end. */
export function finishStrongText({ won, lost, daysLeft }: WeekOutlook): string {
  if (daysLeft === 0) return 'A new week starts tomorrow, and it starts at 0–0.';
  const best = `${won + daysLeft}–${lost}`;
  const days = daysLeft === 1 ? 'today' : `the next ${daysLeft}`;
  return won + daysLeft > lost
    ? `Win ${days} and you finish ${best}. Still a winning week.`
    : `Win ${days} and you finish ${best}. Every day you win from here still counts.`;
}

// ── Small wins ────────────────────────────────────────────────────────────────────────────────

const RECENT_DAYS = 14;

/**
 * An easy target to rebuild momentum after a loss: the tracker you've hit most often lately (or
 * your most important one), at half its usual target. Only "at least" trackers; a smaller limit
 * would be harder, not easier.
 */
export function smallWin<M extends MetricDef & { defaultAmount: number; step: number }>(
  trackers: M[],
  days: ResolvedDay[],
  asOf: string,
): { metric: M; target: number } | null {
  const candidates = trackers.filter((m) => m.direction === 'atLeast');
  if (candidates.length === 0) return null;
  const from = addDays(asOf, -RECENT_DAYS);
  const hits = new Map<string, number>();
  for (const d of days) {
    if (d.day < from || d.day >= asOf) continue;
    for (const g of d.goals) if (g.met) hits.set(g.metric.id, (hits.get(g.metric.id) ?? 0) + 1);
  }
  const metric = [...candidates].sort((a, b) => (hits.get(b.id) ?? 0) - (hits.get(a.id) ?? 0))[0];
  const half = defaultTarget(metric) / 2;
  const target = Math.max(metric.step, Math.round(half / metric.step) * metric.step);
  return { metric, target };
}
