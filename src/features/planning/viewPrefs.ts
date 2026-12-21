// How the Plan tab was last left: week or month.
// Remembered on this device only.
import { localTable } from '@/shared/db/local';

export type PlanView = 'week' | 'month';

const table = localTable<{ id: 'view'; value: string }>('plan-view:v1');

const set = (id: 'view', value: string) => table.setRows((rows) => [...rows.filter((r) => r.id !== id), { id, value }]);

export const usePlanView = () => table.useRows((s) => (s.rows.find((r) => r.id === 'view')?.value === 'month' ? 'month' : 'week')) as PlanView;
export const setPlanView = (v: PlanView) => set('view', v);
