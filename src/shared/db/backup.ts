// Full backup and restore as one JSON file: every row of every table, soft-deleted rows included,
// so a restore is an exact copy. Snake_case column names keep it independent of the TypeScript
// models, and keep files from the SQLite version of the app restorable.
import { z } from 'zod';

import type { Row as AppRow, Tables } from '@/shared/db/ops';
import { fields, type TableName } from '@/shared/db/schema';

export const APP_ID = 'identity-dashboard';

/** Every table that holds user data, in an order that restores cleanly. */
export const DATA_TABLES = [
  'identities',
  'identity_priority_history',
  'pauses',
  'metrics',
  'identity_metrics',
  'entries',
  'systems',
  'system_steps',
  'system_identities',
  'system_completions',
  'plans',
  'days',
  'day_goals',
  'identity_steps',
] as const satisfies readonly TableName[];
export const BACKUP_TABLES = [...DATA_TABLES, 'settings'] as const;

/**
 * The schema version this build writes and reads. 1–9 were SQLite migrations; 10 moved to Convex
 * and added days; 11 added day_goals; 12 added the plan lock and tough-week settings; 13 replaced a
 * day's won/lost with steps forward and added identity_steps; 14 added a system's minimum and
 * whether a completion was the full system or that minimum; 15 added how the day is sectioned.
 * Bump it when a table or column is added.
 */
export const SCHEMA_VERSION = 15;

type Cell = string | number | null;
export type Row = Record<string, Cell>;

export interface Backup {
  app: typeof APP_ID;
  schema: number;
  exportedAt: number;
  tables: Record<string, Row[]>;
}

const cell = z.union([z.string(), z.number(), z.null()]);
const column = z.string().regex(/^[a-z_]+$/);
const backupSchema = z.object({
  app: z.literal(APP_ID),
  schema: z.number().int().positive(),
  exportedAt: z.number(),
  tables: z.partialRecord(z.enum(BACKUP_TABLES), z.array(z.record(column, cell))),
});

export function buildBackup(tables: Record<string, Row[]>, now = Date.now()): Backup {
  return { app: APP_ID, schema: SCHEMA_VERSION, exportedAt: now, tables };
}

export type ParsedBackup = { ok: true; backup: Backup; counts: { identities: number; entries: number } } | { ok: false; reason: string };

/** Check a backup file before anything is replaced. Newer backups need a newer app. */
export function parseBackup(text: string): ParsedBackup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'That file isn’t a backup from this app.' };
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'That file isn’t a backup from this app, or it’s damaged.' };
  const backup = parsed.data as Backup;
  if (backup.schema > SCHEMA_VERSION) return { ok: false, reason: 'This backup is from a newer version of the app. Update the app, then restore.' };
  const live = (t: string) => (backup.tables[t] ?? []).filter((r) => r.deleted_at === null || r.deleted_at === undefined).length;
  return { ok: true, backup, counts: { identities: live('identities'), entries: live('entries') } };
}

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** App rows → backup rows. Booleans are stored as 0/1, as SQLite did. */
export function toBackupTables(tables: Tables): Record<string, Row[]> {
  const out: Record<string, Row[]> = {};
  for (const t of BACKUP_TABLES) {
    out[t] = (tables[t] ?? []).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), typeof v === 'boolean' ? Number(v) : v])));
  }
  return out;
}

/**
 * Backup rows → app rows, shaped to this build's schema: columns an older backup lacks become null,
 * 0/1 become booleans where the schema says boolean, and anything unknown is dropped.
 */
export function fromBackupTables(backup: Backup): Tables {
  const out: Tables = {};
  for (const t of BACKUP_TABLES) {
    const shape = fields[t].fields as Record<string, { kind: string; isOptional: string }>;
    out[t] = (backup.tables[t] ?? []).map((raw) => {
      const byCamel = Object.fromEntries(Object.entries(raw).map(([k, v]) => [camel(k), v]));
      const row: Record<string, string | number | boolean | null> = {};
      for (const [k, validator] of Object.entries(shape)) {
        // An optional column the backup predates is left out; null isn't valid for it.
        if (byCamel[k] === undefined && validator.isOptional === 'optional') continue;
        const v = byCamel[k] ?? null;
        row[k] = validator.kind === 'boolean' && typeof v === 'number' ? v !== 0 : v;
      }
      return row as AppRow;
    });
  }
  return out;
}
