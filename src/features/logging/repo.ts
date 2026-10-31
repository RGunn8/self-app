// All writes for this feature go through here.
import type { Source } from '@/features/metrics/model';
import { push } from '@/shared/db/client';
import { removed, stamp, touched } from '@/shared/db/rows';

export const entriesRepo = {
  add(metricId: string, value: number, loggedAt: number, source: Source = 'manual') {
    const row = { ...stamp(), metricId, value, loggedAt, source, systemCompletionId: null };
    push([{ op: 'insert', table: 'entries', row }]);
    return row.id;
  },
  update(id: string, value: number, loggedAt: number) {
    push([{ op: 'patch', table: 'entries', id, set: { value, loggedAt, ...touched() } }]);
  },
  /** Deleting an entry an intention logged puts that plan back to planned, so it doesn't look done with nothing behind it. */
  remove(id: string) {
    push([
      { op: 'patch', table: 'entries', id, set: removed() },
      { op: 'patchWhere', table: 'plans', where: { entryId: id, status: 'done' }, set: { status: 'planned', ...touched() } },
    ]);
  },
  /** Undoing the delete marks that plan done again. */
  restore(id: string) {
    push([
      { op: 'patch', table: 'entries', id, set: { deletedAt: null, ...touched() } },
      { op: 'patchWhere', table: 'plans', where: { entryId: id, status: 'planned' }, set: { status: 'done', ...touched() } },
    ]);
  },
};
