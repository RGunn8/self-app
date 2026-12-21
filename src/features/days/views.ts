// Derived, read-only step-forward views over the snapshot.
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { rangeSteps, recentWeeks, recordOn, type ResolvedDay, resolveDays, stepTotals, suggestedSteps, weekSteps } from '@/features/days/domain';
import type { IdentityStep } from '@/features/days/model';
import { identityInputs } from '@/features/identities/views';
import { dayPlan } from '@/features/planning/domain';
import { planDataOf } from '@/features/planning/views';
import { dayScore } from '@/features/progress/dayScore';
import { dayDataOf } from '@/features/progress/views';
import { type DayWin, weekWins } from '@/features/week/domain';
import { addDays, daysBetween, monthStart, today, weekStart } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';

/** Every day with its targets resolved against what's been logged; recomputes as entries land. */
export function useResolvedDays(): ResolvedDay[] {
  const { days, dayGoals, metrics, pointsByMetric, day } = useData(
    useShallow((s) => ({ days: s.days, dayGoals: s.dayGoals, metrics: s.metrics, pointsByMetric: s.pointsByMetric, day: s.day })),
  );
  return useMemo(() => resolveDays(days, dayGoals, metrics, (id) => pointsOf({ pointsByMetric }, id), day), [days, dayGoals, metrics, pointsByMetric, day]);
}

export function useDayRecord(day: string): ResolvedDay | null {
  const days = useResolvedDays();
  return useMemo(() => recordOn(days, day) as ResolvedDay | null, [days, day]);
}

/** The week's days and steps, the latest few weeks, this month's and all-time totals. */
export function useSteps(weekStartKey: string, weeks = 8) {
  const days = useResolvedDays();
  const t = useData((s) => s.day);
  return useMemo(
    () => ({
      week: weekSteps(days, weekStartKey, t),
      recent: recentWeeks(days, weekStart(t), t, weeks),
      month: rangeSteps(days, monthStart(t), t),
      allTime: stepTotals(days),
    }),
    [days, weekStartKey, t, weeks],
  );
}

const NO_STEPS: IdentityStep[] = [];

/** A day's rating broken down by identity, in identity order. */
export function useIdentitySteps(day: string): IdentityStep[] {
  const rows = useData((s) => s.identitySteps);
  const identities = useData((s) => s.identities);
  return useMemo(() => {
    const mine = rows.filter((r) => r.day === day);
    if (mine.length === 0) return NO_STEPS;
    const order = new Map(identities.map((i, n) => [i.id, n]));
    return mine.sort((a, b) => (order.get(a.identityId) ?? 0) - (order.get(b.identityId) ?? 0));
  }, [rows, identities, day]);
}

/** Where a day's rating starts: its day score (even with the ring hidden), raised by the targets it hit. */
export function useSuggestedSteps(day: string): number {
  const data = useData(useShallow(dayDataOf));
  const planning = useData((s) => s.settings.planningEnabled);
  const record = useDayRecord(day);
  return useMemo(() => suggestedSteps(dayScore(day, data, planning), record?.goals ?? []), [day, data, planning, record]);
}

export interface DayEvidence {
  /** Goals met, bests and the like, worked out from what was logged. */
  wins: DayWin[];
  kept: number;
  planned: number;
}

/** What actually happened each day of a week, to judge the day by (never to judge it for you). */
export function useWeekEvidence(weekStartKey: string): Map<string, DayEvidence> {
  const version = useData((s) => s.version);
  const planData = useData(useShallow(planDataOf));
  return useMemo(() => {
    const s = useData.getState();
    const wins = weekWins(identityInputs(s), s.points, weekStartKey);
    const out = new Map<string, DayEvidence>();
    for (const day of daysBetween(weekStartKey, addDays(weekStartKey, 6))) {
      const items = dayPlan(day, planData).filter((x) => x.status !== 'skipped');
      out.set(day, { wins: wins.filter((w) => w.day === day), planned: items.length, kept: items.filter((x) => x.status === 'done').length });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, weekStartKey, planData]);
}

/** One day's evidence. */
export function useDayEvidence(day: string): DayEvidence {
  const byDay = useWeekEvidence(weekStart(day));
  return byDay.get(day) ?? { wins: [], kept: 0, planned: 0 };
}

export const thisWeek = () => weekStart(today());
