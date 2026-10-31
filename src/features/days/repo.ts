// All writes for this feature go through here. One live row per day, made by whichever half comes first.
import { randomUUID } from 'expo-crypto';

import type { DayRecord, DayResult } from '@/features/days/model';
import { push } from '@/shared/db/client';
import type { Cell, Op } from '@/shared/db/ops';
import { removed, stamp, touched } from '@/shared/db/rows';
import { useData } from '@/shared/store/data';

function dayOp(day: string, set: Partial<DayRecord>): Op {
  const existing = useData.getState().days.find((d) => d.day === day);
  const now = Date.now();
  const create: DayRecord = {
    id: existing?.id ?? randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    day,
    intention: null,
    focusIdentityId: null,
    startedAt: null,
    result: null,
    reflection: null,
    reviewedAt: null,
  };
  return { op: 'upsert', table: 'days', id: create.id, set: { ...set, ...touched() } as Record<string, Cell>, create };
}

const write = (day: string, set: Partial<DayRecord>) => push([dayOp(day, set)]);

export const daysRepo = {
  /**
   * The morning half: what would make today a win, who it's for, and the trackers that decide it.
   * The day's goals are replaced as a set, in the same transaction; pass no goals to leave them as
   * they are (once they're locked).
   */
  start(day: string, intention: string, focusIdentityId: string | null, goals?: { metricId: string; target: number }[]) {
    const s = useData.getState();
    const existing = s.days.find((d) => d.day === day);
    push([
      dayOp(day, { intention: intention.trim() || null, focusIdentityId, startedAt: existing?.startedAt ?? Date.now() }),
      ...(goals ? s.dayGoals.filter((g) => g.day === day) : []).map((g): Op => ({ op: 'patch', table: 'day_goals', id: g.id, set: removed() })),
      ...(goals ?? []).map((g, position): Op => ({ op: 'insert', table: 'day_goals', row: { ...stamp(), day, metricId: g.metricId, target: g.target, position } })),
    ]);
  },
  /** The evening half: the call, and what made the difference. */
  review(day: string, result: DayResult, reflection: string) {
    write(day, { result, reflection: reflection.trim() || null, reviewedAt: Date.now() });
  },
  /** Take the call back; the intention stays. */
  reopen(day: string) {
    write(day, { result: null, reviewedAt: null });
  },
};
