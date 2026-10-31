// Derived, read-only win-the-day views over the snapshot.
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { allTime, recentWeeks, recordOn, type ResolvedDay, resolveDays, weekRecord, winStreak } from '@/features/days/domain';
import { identityInputs } from '@/features/identities/views';
import { dayPlan } from '@/features/planning/domain';
import { planDataOf } from '@/features/planning/views';
import { type DayWin, weekWins } from '@/features/week/domain';
import { addDays, daysBetween, today, weekStart } from '@/shared/lib/dates';
import { pointsOf, useData } from '@/shared/store/data';

/** Every day with its win trackers resolved against what's been logged; recomputes as entries land. */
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

/** The week's record, the latest few weeks, the current streak and the all-time record. */
export function useRecord(weekStartKey: string, weeks = 8) {
  const days = useResolvedDays();
  const t = useData((s) => s.day);
  return useMemo(
    () => ({
      week: weekRecord(days, weekStartKey, t),
      recent: recentWeeks(days, weekStart(t), t, weeks),
      streak: winStreak(days, t),
      allTime: allTime(days),
    }),
    [days, weekStartKey, t, weeks],
  );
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
