// All writes for this feature go through here.
import { randomUUID } from 'expo-crypto';

import type { Priority } from '@/features/identities/model';
import type { Weight } from '@/features/metrics/model';
import { push } from '@/shared/db/client';
import type { Op } from '@/shared/db/ops';
import { removed, stamp, touched } from '@/shared/db/rows';
import { addDays, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

export interface IdentityInput {
  name: string;
  description?: string | null;
  priority: Priority;
  marker: string;
  accent: string;
}

const fieldsOf = (input: IdentityInput) => ({
  name: input.name.trim(),
  description: input.description?.trim() || null,
  priority: input.priority,
  marker: input.marker,
  accent: input.accent,
});

const priorityFrom = (identityId: string, priority: Priority): Op => ({
  op: 'insert',
  table: 'identity_priority_history',
  row: { ...stamp(), identityId, priority, fromDate: today() },
});

export const identitiesRepo = {
  /** Writes the identity and its metric links in one transaction. */
  create(input: IdentityInput, links: { metricId: string; weight: Weight }[]) {
    const id = randomUUID();
    const now = Date.now();
    push([
      { op: 'insert', table: 'identities', row: { id, createdAt: now, updatedAt: now, deletedAt: null, ...fieldsOf(input), archivedAt: null, restartedAt: null } },
      priorityFrom(id, input.priority),
      ...links.map((l): Op => ({ op: 'insert', table: 'identity_metrics', row: { ...stamp(), identityId: id, metricId: l.metricId, weight: l.weight } })),
    ]);
    return id;
  },
  update(id: string, input: IdentityInput) {
    const current = useData.getState().identities.find((i) => i.id === id);
    const ops: Op[] = [{ op: 'patch', table: 'identities', id, set: { ...fieldsOf(input), ...touched() } }];
    // Priority changes apply from today; past weeks keep the priority they had.
    if (current && current.priority !== input.priority) ops.push(priorityFrom(id, input.priority));
    push(ops);
  },
  /** Fresh start from `day` (null undoes it). Nothing is deleted. */
  restart(id: string, day: string | null) {
    push([{ op: 'patch', table: 'identities', id, set: { restartedAt: day, ...touched() } }]);
  },
  archive(id: string, archived: boolean) {
    push([{ op: 'patch', table: 'identities', id, set: { archivedAt: archived ? Date.now() : null, ...touched() } }]);
  },
  /** Removes the identity. Metrics used elsewhere stay. */
  /** Soft-deletes the identity and its links; returns the delete time so it can be undone exactly. */
  remove(id: string): number {
    const stampNow = removed();
    push([
      { op: 'patch', table: 'identities', id, set: stampNow },
      { op: 'patchWhere', table: 'identity_metrics', where: { identityId: id, deletedAt: null }, set: stampNow },
      { op: 'patchWhere', table: 'system_identities', where: { identityId: id, deletedAt: null }, set: stampNow },
    ]);
    return stampNow.deletedAt;
  },
  /** Undo a delete: brings back the identity and only the links that delete removed. */
  restore(id: string, deletedAt: number) {
    const back = { deletedAt: null, ...touched() };
    push([
      { op: 'patch', table: 'identities', id, set: back },
      { op: 'patchWhere', table: 'identity_metrics', where: { identityId: id, deletedAt }, set: back },
      { op: 'patchWhere', table: 'system_identities', where: { identityId: id, deletedAt }, set: back },
    ]);
  },
};

export const pausesRepo = {
  create(identityId: string, startDate: string, endDate: string | null, reason: string | null) {
    push([{ op: 'insert', table: 'pauses', row: { ...stamp(), identityId, startDate, endDate, reason } }]);
  },
  /** Resume: the pause ends yesterday so today is scored again. */
  resume(pauseId: string, startDate: string) {
    const t = today();
    const set = startDate >= t ? removed() : { endDate: addDays(t, -1), ...touched() };
    push([{ op: 'patch', table: 'pauses', id: pauseId, set }]);
  },
};
