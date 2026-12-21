// All writes for this feature go through here. One live row per day, made by whichever half comes first.
import { randomUUID } from 'expo-crypto';

import type { DayRecord } from '@/features/days/model';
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
    steps: null,
    reflection: null,
    reviewedAt: null,
  };
  return { op: 'upsert', table: 'days', id: create.id, set: { ...set, ...touched() } as Record<string, Cell>, create };
}

const write = (day: string, set: Partial<DayRecord>) => push([dayOp(day, set)]);

export const daysRepo = {
  /**
   * The morning half: what would be a step forward today, who it's for, and the trackers that are its targets.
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
  /**
   * The evening half: steps forward, what helped, and how far each chosen identity moved. Identities
   * left out of the breakdown lose their row; it all goes as one batch.
   */
  review(day: string, steps: number, reflection: string, perIdentity: { identityId: string; steps: number }[]) {
    const existing = useData.getState().identitySteps.filter((r) => r.day === day);
    const keep = new Set(perIdentity.map((x) => x.identityId));
    push([
      dayOp(day, { steps, reflection: reflection.trim() || null, reviewedAt: Date.now() }),
      ...existing.filter((r) => !keep.has(r.identityId)).map((r): Op => ({ op: 'patch', table: 'identity_steps', id: r.id, set: removed() })),
      ...perIdentity.map((x): Op => {
        const row = existing.find((r) => r.identityId === x.identityId);
        return row
          ? { op: 'patch', table: 'identity_steps', id: row.id, set: { steps: x.steps, ...touched() } }
          : { op: 'insert', table: 'identity_steps', row: { ...stamp(), day, identityId: x.identityId, steps: x.steps } };
      }),
    ]);
  },
  /** Take the rating back; the intention and the breakdown stay, so a new review starts from them. */
  reopen(day: string) {
    write(day, { steps: null, reviewedAt: null });
  },
};
