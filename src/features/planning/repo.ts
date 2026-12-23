// All plan writes. Plans are soft-deleted like every other row.
import type { PlanStatus } from '@/features/planning/model';
import { push } from '@/shared/db/client';
import type { Op } from '@/shared/db/ops';
import { removed, stamp, touched } from '@/shared/db/rows';
import { addDays } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

function nextPosition(day: string): number {
  return useData.getState().plans.reduce((m, p) => (p.day === day ? Math.max(m, p.position + 1) : m), 0);
}

const session = (systemId: string, day: string, time: string | null, position: number) => ({
  ...stamp(),
  day,
  time,
  kind: 'system' as const,
  systemId,
  identityId: null,
  title: null,
  metricId: null,
  amount: null,
  status: 'planned' as const,
  entryId: null,
  position,
});

export interface IntentionInput {
  day: string;
  time: string | null;
  identityId: string;
  title: string;
  metricId: string | null;
  amount: number | null;
}

export const plansRepo = {
  /** Returns null when the system isn’t saved yet or isn’t linked to an identity (plan would be hidden on Today). */
  addSession(systemId: string, day: string, time: string | null): string | null {
    const s = useData.getState();
    if (!s.systems.some((x) => x.id === systemId && x.deletedAt === null)) return null;
    if (!s.systemIdentities.some((l) => l.systemId === systemId && l.deletedAt === null)) return null;
    const existing = s.plans.find(
      (p) =>
        p.kind === 'system' &&
        p.systemId === systemId &&
        p.day === day &&
        p.status !== 'skipped' &&
        p.deletedAt === null,
    );
    if (existing) return existing.id;
    const row = session(systemId, day, time, nextPosition(day));
    push([{ op: 'insert', table: 'plans', row }]);
    return row.id;
  },
  addIntention(input: IntentionInput) {
    const row = {
      ...stamp(),
      day: input.day,
      time: input.time,
      kind: 'intention' as const,
      systemId: null,
      identityId: input.identityId,
      title: input.title.trim(),
      metricId: input.metricId,
      amount: input.metricId ? input.amount : null,
      status: 'planned' as const,
      entryId: null,
      position: nextPosition(input.day),
    };
    push([{ op: 'insert', table: 'plans', row }]);
    return row.id;
  },
  setTime(id: string, time: string | null) {
    push([{ op: 'patch', table: 'plans', id, set: { time, ...touched() } }]);
  },
  /** Move to another day as a fresh plan there. */
  moveTo(id: string, day: string) {
    push([{ op: 'patch', table: 'plans', id, set: { day, status: 'planned', position: nextPosition(day), ...touched() } }]);
  },
  /** Save a new order: each plan's position becomes its index in `ids`. Only changed rows are written. */
  reorder(ids: string[]) {
    const plans = useData.getState().plans;
    const ops: Op[] = [];
    ids.forEach((id, position) => {
      if (plans.find((p) => p.id === id)?.position !== position) ops.push({ op: 'patch', table: 'plans', id, set: { position, ...touched() } });
    });
    if (ops.length) push(ops);
  },
  setStatus(id: string, status: PlanStatus, entryId: string | null = null) {
    push([{ op: 'patch', table: 'plans', id, set: { status, entryId, ...touched() } }]);
  },
  remove(id: string) {
    push([{ op: 'patch', table: 'plans', id, set: removed() }]);
  },
  restore(id: string) {
    push([{ op: 'patch', table: 'plans', id, set: { deletedAt: null, ...touched() } }]);
  },
  /**
   * Save a week's sessions: for each system, the days (Monday-first indexes) and a usual time.
   * Only still-planned sessions from `from` on are replaced. Earlier days are history, and done
   * sessions and intentions are always kept.
   */
  planWeek(
    weekStartKey: string,
    from: string,
    sessions: { systemId: string; days: number[]; time: string | null }[],
    isDone: (systemId: string, day: string) => boolean,
  ) {
    const weekEnd = addDays(weekStartKey, 6);
    const start = from > weekStartKey ? from : weekStartKey;
    const existing = useData.getState().plans.filter((p) => p.kind === 'system' && p.day >= start && p.day <= weekEnd);
    const ops: Op[] = [];
    const keep = new Set<string>();
    for (const p of existing) {
      if (p.systemId && isDone(p.systemId, p.day)) keep.add(`${p.systemId}:${p.day}`);
      else ops.push({ op: 'patch', table: 'plans', id: p.id, set: removed() });
    }
    const positions = new Map<string, number>();
    for (const { systemId, days, time } of sessions) {
      for (const d of days) {
        const day = addDays(weekStartKey, d);
        if (day < start) continue;
        if (keep.has(`${systemId}:${day}`) || isDone(systemId, day)) continue;
        const position = positions.get(day) ?? 0;
        positions.set(day, position + 1);
        ops.push({ op: 'insert', table: 'plans', row: session(systemId, day, time, position) });
      }
    }
    push(ops);
  },
};
