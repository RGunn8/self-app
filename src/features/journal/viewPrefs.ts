// How the journal is grouped: by day, week, month or year. Remembered on this device only.
import type { GroupBy } from '@/features/journal/domain';
import { localTable } from '@/shared/db/local';

const table = localTable<{ id: 'groupBy'; value: GroupBy }>('journal-view:v1');
const GROUPS: GroupBy[] = ['day', 'week', 'month', 'year'];

export const useGroupBy = () =>
  table.useRows((s) => {
    const v = s.rows.find((r) => r.id === 'groupBy')?.value;
    return v && GROUPS.includes(v) ? v : 'day';
  });
export const setGroupBy = (value: GroupBy) => table.setRows(() => [{ id: 'groupBy', value }]);
