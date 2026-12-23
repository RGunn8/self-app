// Step forward: set an intention in the morning (optionally with trackers as the day's targets),
// then rate in the evening how far you got, 0 to 10. Steps only add up; no day counts against you.
import { type DayGoal, type DayRecord, type IdentityStep, MAX_STEPS } from '@/features/days/model';
import { aggregate, type EntryPoint, type MetricDef } from '@/features/metrics/domain';
import { addDays, daysBetween } from '@/shared/lib/dates';

/** From this hour, Today asks for the review instead of the intention. */
export const EVENING_HOUR = 17;

/** Evening close-out on today: look back, close loops, rate, set up tomorrow. */
export const SHUTDOWN = {
  name: 'Shutdown',
  startAction: 'Start shutdown',
  finishAction: 'Finish shutdown',
  complete: 'Shutdown complete.',
  doneLine: 'Shutdown done.',
  eveningLead: 'Evening shutdown: look back, close open loops, and rate how far you got.',
  moonHint: 'Start shutdown',
  editHint: 'Change today’s shutdown rating',
} as const;

export type DayStatus = 'rated' | 'open' | 'none' | 'future';

export interface WeekDay {
  day: string;
  /** rated: steps set · open: intention set, not rated yet · none: no intention · future */
  status: DayStatus;
  steps: number | null;
  record: DayRecord | null;
}

export interface WeekSteps {
  weekStart: string;
  days: WeekDay[];
  /** Steps forward across the week's rated days. */
  total: number;
  rated: number;
}

export const recordOn = (days: DayRecord[], day: string) => days.find((d) => d.day === day) ?? null;

/** A day was started when it has an intention, targets, or both. */
const started = (record: DayRecord | null) => !!record?.intention || (record as ResolvedDay | null)?.goals?.length;

export function statusOf(record: DayRecord | null, day: string, asOf: string): DayStatus {
  if (day > asOf) return 'future';
  if (record && record.steps !== null) return 'rated';
  return started(record) ? 'open' : 'none';
}

/** Each day of the week and the steps it adds up to, as of `asOf`. */
export function weekSteps(days: DayRecord[], weekStartKey: string, asOf: string): WeekSteps {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const week = daysBetween(weekStartKey, addDays(weekStartKey, 6)).map((day) => {
    const record = byDay.get(day) ?? null;
    const status = statusOf(record, day, asOf);
    return { day, record, status, steps: status === 'rated' ? record!.steps : null };
  });
  const rated = week.filter((d) => d.steps !== null);
  return { weekStart: weekStartKey, days: week, total: rated.reduce((a, d) => a + d.steps!, 0), rated: rated.length };
}

/** The last `n` weeks ending with the week of `weekStartKey`, oldest first. */
export function recentWeeks(days: DayRecord[], weekStartKey: string, asOf: string, n: number): WeekSteps[] {
  return Array.from({ length: n }, (_, i) => weekSteps(days, addDays(weekStartKey, -7 * (n - 1 - i)), asOf));
}

export interface StepTotals {
  total: number;
  /** Days rated, rest days (0) included. */
  rated: number;
  /** The most steps in one day, 0 when none. */
  best: number;
}

/** Steps across the given days' ratings. */
export function stepTotals(days: DayRecord[]): StepTotals {
  let total = 0;
  let rated = 0;
  let best = 0;
  for (const d of days) {
    if (d.steps === null) continue;
    total += d.steps;
    rated++;
    best = Math.max(best, d.steps);
  }
  return { total, rated, best };
}

/** Steps between two day keys, inclusive. */
export const rangeSteps = (days: DayRecord[], from: string, to: string) => stepTotals(days.filter((d) => d.day >= from && d.day <= to));

/** Each identity's steps between two day keys, inclusive, from the days whose rating was broken down. */
export function stepsByIdentity(rows: IdentityStep[], from: string, to: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) if (r.day >= from && r.day <= to) out.set(r.identityId, (out.get(r.identityId) ?? 0) + r.steps);
  return out;
}

/** A rating the server accepts: a whole number of steps from 0 to MAX_STEPS, or null (not rated) where allowed. */
export function validSteps(n: unknown, nullable: boolean): boolean {
  if (n === null) return nullable;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_STEPS;
}

/** "6 steps", "1 step". */
export const formatSteps = (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`;

/** What a rating says, in words. Zero is a rest day, never a failure. */
export function stepsLabel(n: number): string {
  if (n <= 0) return 'Rest day. That’s allowed';
  if (n <= 3) return 'A small step';
  if (n <= 6) return 'Solid steps';
  if (n < MAX_STEPS) return 'Big strides';
  return 'A leap forward';
}

/** Steps a target rating starts from when every target is hit. */
const ALL_TARGETS_STEPS = 7;

/**
 * Where the evening rating starts: the day ring's fill as steps, raised when the day's targets
 * were hit (all of them: at least 7). Only a starting point; the person sets the rating.
 */
export function suggestedSteps(score: { state: string; fill: number } | null, goals: Pick<GoalProgress, 'met'>[]): number {
  const fromRing = score?.state === 'scored' ? Math.round(score.fill * MAX_STEPS) : 0;
  const fromTargets = goals.length ? Math.round((ALL_TARGETS_STEPS * goals.filter((g) => g.met).length) / goals.length) : 0;
  return Math.max(0, Math.min(MAX_STEPS, Math.max(fromRing, fromTargets)));
}

export type DayPhase = 'start' | 'underway' | 'review' | 'done';

/** What Today should offer: set an intention, carry it, review it, or show how it went. */
export function phaseOf(record: DayRecord | null, hour: number): DayPhase {
  if (record && record.steps !== null) return 'done';
  if (hour >= EVENING_HOUR) return 'review';
  return started(record) ? 'underway' : 'start';
}

/** Yesterday, when its intention was set but never rated: Today offers to close it out. */
export function unreviewedYesterday(days: DayRecord[], today: string): DayRecord | null {
  const y = recordOn(days, addDays(today, -1));
  return started(y) && y!.steps === null ? y : null;
}

// ── Trackers as the day's targets ─────────────────────────────────────────────────────────────

/** How many trackers a day can have as targets. Few enough to be clear. */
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
 * Whether every target is hit. "At most" targets hold all day, so on the day itself they only
 * count alongside an "at least" target that's been reached; once the day is over, a limit that
 * held counts as met.
 */
export function targetsHit(progress: GoalProgress[], day: string, asOf: string): boolean {
  if (progress.length === 0 || day > asOf) return false;
  const allMet = progress.every((p) => p.met);
  if (day < asOf) return allMet;
  return allMet && progress.some((p) => p.metric.direction === 'atLeast');
}

/** A day with its targets' progress. */
export interface ResolvedDay extends DayRecord {
  goals: GoalProgress[];
  /** Every target hit (see targetsHit). */
  allMet: boolean;
}

/** Every day with its targets resolved against what was logged. Targets on missing trackers are dropped. */
export function resolveDays(days: DayRecord[], goals: DayGoal[], metrics: MetricDef[], pointsOf: (metricId: string) => EntryPoint[], asOf: string): ResolvedDay[] {
  const metricById = new Map(metrics.map((m) => [m.id, m]));
  const goalsByDay = new Map<string, DayGoal[]>();
  for (const g of goals) goalsByDay.set(g.day, [...(goalsByDay.get(g.day) ?? []), g]);
  return days.map((d) => {
    const progress = (goalsByDay.get(d.day) ?? []).flatMap((g) => {
      const metric = metricById.get(g.metricId);
      return metric ? [goalProgress(g, metric, pointsOf(metric.id))] : [];
    });
    return { ...d, goals: progress, allMet: targetsHit(progress, d.day, asOf) };
  });
}

/** A sensible target for today: the tracker's own goal when it's daily, otherwise one usual log. */
export function defaultTarget(metric: Pick<MetricDef, 'period' | 'target' | 'aggregation'> & { defaultAmount: number }): number {
  if (metric.period === 'day') return metric.target;
  return metric.aggregation === 'count' ? 1 : metric.defaultAmount;
}

// ── Locking the plan ──────────────────────────────────────────────────────────────────────────

/**
 * Whether a day's targets can no longer change: past days always, today from the lock time
 * (HH:mm, null for never), future days never. Keeps the target from moving once the day is underway.
 */
export function trackersLocked(day: string, today: string, now: string, lockTime: string | null): boolean {
  if (day < today) return true;
  if (day > today) return false;
  return lockTime !== null && now >= lockTime;
}

// ── Slow stretches ────────────────────────────────────────────────────────────────────────────

/** A rating at or under this is a slow day. Never a failure; just a cue to offer a small target. */
export const LOW_STEPS = 2;
const SLOW_WINDOW_DAYS = 4;

/** The last two rated days, both in the past few days, were slow: time for an easy, small target. */
export function slowStretch(days: DayRecord[], asOf: string): boolean {
  const from = addDays(asOf, -SLOW_WINDOW_DAYS);
  const recent = days
    .filter((d) => d.steps !== null && d.day >= from && d.day <= asOf)
    .sort((a, b) => (a.day < b.day ? 1 : -1))
    .slice(0, 2);
  return recent.length === 2 && recent.every((d) => d.steps! <= LOW_STEPS);
}

// ── Small wins ────────────────────────────────────────────────────────────────────────────────

const RECENT_DAYS = 14;

/**
 * An easy target to rebuild momentum after a slow stretch: the tracker you've hit most often lately (or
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
