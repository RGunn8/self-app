// Insight cards you've hidden, kept on this device. An insight is known by its type and wording,
// so when the numbers behind it change, the new version shows again.
import type { Insight } from '@/features/insights/domain';
import { localTable } from '@/shared/db/local';

interface Dismissed {
  id: string;
  at: number;
}

const table = localTable<Dismissed>('insights-dismissed:v1');

export const insightKey = (n: Pick<Insight, 'type' | 'text'>) => `${n.type}:${n.text}`;

export const useDismissed = () => table.useRows((s) => s.rows);

export const dismissInsight = (key: string) => table.setRows((rows) => (rows.some((r) => r.id === key) ? rows : [...rows, { id: key, at: Date.now() }]));

export const undismissInsight = (key: string) => table.setRows((rows) => rows.filter((r) => r.id !== key));

/** Bring back every hidden card. */
export const clearDismissed = () => table.setRows(() => []);
