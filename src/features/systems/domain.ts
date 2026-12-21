import { activePause, type PauseRange } from '@/features/identities/domain';
import type { CompletionLevel, Frequency, System, SystemCompletion, SystemIdentity } from '@/features/systems/model';
import { addDays, dayKey, daysBetween, parseDay, weekStart } from '@/shared/lib/dates';

export type HealthTag = 'onTrack' | 'slipping' | 'reset' | 'asNeeded';

export const HEALTH_LABEL: Record<HealthTag, string> = {
  onTrack: 'On track',
  slipping: 'Slipping',
  reset: 'Needs a reset',
  asNeeded: 'As needed',
};

export type DayMark = 'full' | 'minimum' | 'miss' | 'idle';

export interface Adherence {
  tag: HealthTag;
  completed: number;
  /** null for as-needed systems, which show a count only. */
  expected: number | null;
  /** 28 days, oldest first, for the 7 × 4 dot grid. */
  days: { day: string; done: boolean; mark: DayMark }[];
  /** Of missed expected sessions, how many were followed by a completion next time. Null if nothing was missed. */
  returnRate: number | null;
  returns: number;
  misses: number;
}

export interface RecoveryData {
  systems: System[];
  systemIdentities: SystemIdentity[];
  completions: SystemCompletion[];
  identities: { id: string; archivedAt: number | null }[];
  pauses: (PauseRange & { identityId: string })[];
  plans: { kind: string; systemId: string | null; day: string; status: string }[];
}

const HISTORY_WEEKS = 12;
const weekdayIndex = (day: string) => (parseDay(day).getDay() + 6) % 7;

export function expectedIn28(frequency: Frequency, timesPerWeek: number): number | null {
  if (frequency === 'daily') return 28;
  if (frequency === 'weekly') return timesPerWeek * 4;
  return null;
}

/** Missing `level` on an older completion reads as the full system. */
export function completionLevel(c: { level?: CompletionLevel | null } | undefined): CompletionLevel | null {
  if (!c) return null;
  return c.level === 'minimum' ? 'minimum' : 'full';
}

/** Stored minimum, else the first step, else “Show up”. */
export function minimumOf(system: { minimum?: string | null }, steps: { name: string }[]): string {
  const stored = system.minimum?.trim();
  if (stored) return stored;
  const first = steps[0]?.name.trim();
  return first || 'Show up';
}

/**
 * Completions over the last 28 days vs. what the cadence expects.
 * ≥75% On track, ≥45% Slipping, else Needs a reset. No streaks, by design.
 */
export function adherence(
  system: { frequency: Frequency; timesPerWeek: number },
  completionDays: string[],
  asOf: string,
  extras?: {
    levels?: Map<string, CompletionLevel>;
    expectedDays?: Set<string>;
    returnRate?: { rate: number | null; returns: number; misses: number };
  },
): Adherence {
  const from = addDays(asOf, -27);
  const doneSet = new Set(completionDays.filter((d) => d >= from && d <= asOf));
  const days = daysBetween(from, asOf).map((day) => {
    const done = doneSet.has(day);
    const expected = extras?.expectedDays?.has(day) ?? true;
    const mark: DayMark = done ? (extras?.levels?.get(day) === 'minimum' ? 'minimum' : 'full') : expected ? 'miss' : 'idle';
    return { day, done, mark };
  });
  const completed = doneSet.size;
  const expected = expectedIn28(system.frequency, system.timesPerWeek);
  const returns = extras?.returnRate ?? { rate: null, returns: 0, misses: 0 };
  if (expected === null) return { tag: 'asNeeded', completed, expected, days, returnRate: returns.rate, returns: returns.returns, misses: returns.misses };
  const ratio = completed / expected;
  const tag: HealthTag = ratio >= 0.75 ? 'onTrack' : ratio >= 0.45 ? 'slipping' : 'reset';
  return { tag, completed, expected, days, returnRate: returns.rate, returns: returns.returns, misses: returns.misses };
}

export function cadenceLabel(frequency: Frequency, timesPerWeek: number): string {
  if (frequency === 'daily') return 'Daily';
  if (frequency === 'asNeeded') return 'As needed';
  return `${timesPerWeek}× a week`;
}

/** "This week 0 of 2" style status for weekly systems. */
export function weekProgress(completionDays: string[], weekStartKey: string, asOf: string): number {
  return completionDays.filter((d) => d >= weekStartKey && d <= asOf).length;
}

const systemIdentityIds = (data: Pick<RecoveryData, 'systemIdentities'>, systemId: string) =>
  data.systemIdentities.filter((l) => l.systemId === systemId).map((l) => l.identityId);

/** A system is on hold when every identity it serves is paused or archived that day. */
export function onHold(data: RecoveryData, systemId: string, day: string): boolean {
  const ids = systemIdentityIds(data, systemId);
  if (ids.length === 0) return true;
  return ids.every((id) => {
    const identity = data.identities.find((i) => i.id === id);
    if (!identity || identity.archivedAt !== null) return true;
    return !!activePause(
      data.pauses.filter((p) => p.identityId === id),
      day,
    );
  });
}

function spreadDays(n: number): number[] {
  if (n >= 7) return [0, 1, 2, 3, 4, 5, 6];
  if (n >= 5) return Array.from({ length: n }, (_, i) => i);
  return Array.from({ length: n }, (_, i) => Math.floor((i * 7) / n));
}

/** Weekdays this system usually lands on: planned days, then completion history, then an even spread. */
export function usualWeekdays(system: System, data: RecoveryData, before: string): Set<number> {
  const planned = new Set<number>();
  for (const p of data.plans) {
    if (p.kind === 'system' && p.systemId === system.id && p.status !== 'skipped') planned.add(weekdayIndex(p.day));
  }
  if (planned.size) return planned;
  const from = addDays(before, -7 * HISTORY_WEEKS);
  const counts = new Array(7).fill(0);
  for (const c of data.completions) {
    if (c.systemId !== system.id || c.date < from || c.date >= before) continue;
    counts[weekdayIndex(c.date)]++;
  }
  const usual = counts
    .map((c, i) => ({ c, i }))
    .filter((x) => x.c > 0)
    .sort((a, b) => b.c - a.c || a.i - b.i)
    .map((x) => x.i)
    .slice(0, Math.max(1, system.timesPerWeek));
  if (usual.length) return new Set(usual);
  return new Set(spreadDays(Math.max(1, system.timesPerWeek)));
}

function plannedOn(data: RecoveryData, systemId: string, day: string): boolean {
  return data.plans.some((p) => p.kind === 'system' && p.systemId === systemId && p.day === day && p.status !== 'skipped');
}

function doneOn(data: RecoveryData, systemId: string, day: string): boolean {
  return data.completions.some((c) => c.systemId === systemId && c.date === day);
}

function weekDoneBefore(data: RecoveryData, systemId: string, day: string): number {
  const start = weekStart(day);
  return data.completions.filter((c) => c.systemId === systemId && c.date >= start && c.date < day).length;
}

/**
 * Whether this day asked for a session. Daily: every unpaused day. Weekly: a planned day, or a
 * usual weekday while the week is still behind cadence. As-needed never expects a session.
 */
export function isExpectedDay(system: System, day: string, data: RecoveryData): boolean {
  if (system.frequency === 'asNeeded') return false;
  if (dayKey(system.createdAt) > day) return false;
  if (onHold(data, system.id, day)) return false;
  if (system.frequency === 'daily') return true;
  if (plannedOn(data, system.id, day)) return true;
  if (weekDoneBefore(data, system.id, day) >= system.timesPerWeek) return false;
  return usualWeekdays(system, data, day).has(weekdayIndex(day));
}

/** Expected days in `[from, to]`, oldest first. */
export function expectedDays(system: System, data: RecoveryData, from: string, to: string): string[] {
  return daysBetween(from, to).filter((day) => isExpectedDay(system, day, data));
}

/** Last expected session before `day`, looking back far enough to clear a pause. */
export function lastExpectedBefore(system: System, day: string, data: RecoveryData, lookback = 60): string | null {
  for (let i = 1; i <= lookback; i++) {
    const d = addDays(day, -i);
    if (isExpectedDay(system, d, data)) return d;
  }
  return null;
}

/** The previous expected session was missed, and today still asks for one. */
export function isReturnDay(system: System, day: string, data: RecoveryData): boolean {
  if (!isExpectedDay(system, day, data) || doneOn(data, system.id, day)) return false;
  const prev = lastExpectedBefore(system, day, data);
  return prev !== null && !doneOn(data, system.id, prev);
}

/** Two missed expected sessions in a row: the state never-miss-twice is meant to interrupt. */
export function missedTwice(system: System, day: string, data: RecoveryData): boolean {
  const prev = lastExpectedBefore(system, day, data);
  if (!prev || doneOn(data, system.id, prev)) return false;
  const before = lastExpectedBefore(system, prev, data);
  return before !== null && !doneOn(data, system.id, before);
}

export interface ReturnStats {
  rate: number | null;
  returns: number;
  misses: number;
}

/**
 * Of missed expected sessions whose next expected session has already happened (or is today and
 * done), how many were followed by a completion. A miss whose next session is still open is left out.
 */
export function returnRate(system: System, data: RecoveryData, asOf: string, windowDays = 28): ReturnStats {
  if (system.frequency === 'asNeeded') return { rate: null, returns: 0, misses: 0 };
  const from = addDays(asOf, -(windowDays - 1));
  const sessions = expectedDays(system, data, addDays(from, -14), asOf);
  let misses = 0;
  let returns = 0;
  for (let i = 0; i < sessions.length; i++) {
    const day = sessions[i];
    if (day < from || doneOn(data, system.id, day)) continue;
    const next = sessions[i + 1];
    if (!next) continue;
    if (next === asOf && !doneOn(data, system.id, next)) continue;
    misses++;
    if (doneOn(data, system.id, next)) returns++;
  }
  return { rate: misses === 0 ? null : returns / misses, returns, misses };
}

export function recoveryFor(system: System, data: RecoveryData, asOf: string) {
  const levels = new Map<string, CompletionLevel>();
  for (const c of data.completions) {
    if (c.systemId === system.id) levels.set(c.date, completionLevel(c)!);
  }
  const expected = new Set(expectedDays(system, data, addDays(asOf, -27), asOf));
  const stats = returnRate(system, data, asOf);
  return {
    levels,
    expected,
    stats,
    returnDay: isReturnDay(system, asOf, data),
    missedTwice: missedTwice(system, asOf, data),
    lastExpected: lastExpectedBefore(system, asOf, data),
  };
}

export function returnRateLabel(stats: ReturnStats): string | null {
  if (stats.rate === null) return null;
  return `Returned after ${stats.returns} of ${stats.misses} ${stats.misses === 1 ? 'miss' : 'misses'}`;
}
