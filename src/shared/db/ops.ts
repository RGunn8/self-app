// The one shape every write takes. The server applies a batch in a single transaction
// (convex/sync.ts), and the client applies the same batch to its copy of the snapshot as an
// optimistic update, so a write shows on screen before the round trip.
import type { TableName } from '@/shared/db/schema';

export type Cell = string | number | boolean | null;
export type Row = { id: string } & Record<string, Cell>;
/** Equality on every listed field; null matches null. */
export type Where = Record<string, Cell>;

export type Op =
  | { op: 'insert'; table: TableName; row: Row }
  | { op: 'patch'; table: TableName; id: string; set: Record<string, Cell> }
  | { op: 'patchWhere'; table: TableName; where: Where; set: Record<string, Cell> }
  /** Patch the row with this id, or insert `create` + `set` when there isn't one. */
  | { op: 'upsert'; table: TableName; id: string; set: Record<string, Cell>; create: Row };

export type Tables = Partial<Record<TableName, Row[]>>;

export const matches = (row: Record<string, unknown>, where: Where) => Object.entries(where).every(([k, v]) => (row[k] ?? null) === v);

/** The tables after `ops`, copying only the tables they touch. */
export function applyOps<T extends Tables>(tables: T, ops: Op[]): T {
  const out: Tables = { ...tables };
  const copied = new Set<TableName>();
  const rows = (t: TableName) => {
    if (!copied.has(t)) {
      out[t] = [...(out[t] ?? [])];
      copied.add(t);
    }
    return out[t]!;
  };
  for (const o of ops) {
    const list = rows(o.table);
    // An insert can be applied twice (a resent batch over a snapshot that already has it); keep the first.
    if (o.op === 'insert') {
      if (!list.some((r) => r.id === o.row.id)) list.push(o.row);
    }
    else if (o.op === 'patch' || o.op === 'upsert') {
      const i = list.findIndex((r) => r.id === o.id);
      if (i >= 0) list[i] = { ...list[i], ...o.set };
      else if (o.op === 'upsert') list.push({ ...o.create, ...o.set, id: o.id });
    } else {
      for (let i = 0; i < list.length; i++) if (matches(list[i], o.where)) list[i] = { ...list[i], ...o.set };
    }
  }
  return out as T;
}
