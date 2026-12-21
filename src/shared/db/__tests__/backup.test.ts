/// <reference types="jest" />
import { APP_ID, type Backup, buildBackup, fromBackupTables, parseBackup, SCHEMA_VERSION, toBackupTables } from '@/shared/db/backup';

const identity = (id: string, deleted: number | null = null) => ({ id, name: id, created_at: 1, updated_at: 1, deleted_at: deleted });

describe('backup', () => {
  it('round-trips through JSON and counts live rows', () => {
    const b = buildBackup({ identities: [identity('a'), identity('b', 5)], entries: [{ id: 'e', deleted_at: null }] }, 100);
    const parsed = parseBackup(JSON.stringify(b));
    expect(parsed).toMatchObject({ ok: true, counts: { identities: 1, entries: 1 } });
    expect(b).toMatchObject({ app: APP_ID, schema: SCHEMA_VERSION, exportedAt: 100 });
  });

  it('rejects files that aren’t backups', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ hello: 'world' })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'other', schema: 1, exportedAt: 1, tables: {} })).ok).toBe(false);
  });

  it('rejects unknown tables and unsafe column names', () => {
    const base = { app: APP_ID, schema: 1, exportedAt: 1 };
    expect(parseBackup(JSON.stringify({ ...base, tables: { users: [] } })).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...base, tables: { entries: [{ 'id); DROP TABLE x;--': 1 }] } })).ok).toBe(false);
  });

  it('refuses a backup from a newer schema', () => {
    const r = parseBackup(JSON.stringify({ app: APP_ID, schema: SCHEMA_VERSION + 1, exportedAt: 1, tables: {} }));
    expect(r).toMatchObject({ ok: false });
  });

  it('accepts an older schema', () => {
    expect(parseBackup(JSON.stringify({ app: APP_ID, schema: 1, exportedAt: 1, tables: { identities: [identity('a')] } })).ok).toBe(true);
  });
});

describe('backup rows', () => {
  it('round-trips app rows through snake_case columns', () => {
    const settings = { id: 'me', onboardedAt: 5, planningEnabled: true, dayScoreEnabled: false };
    const files = toBackupTables({ settings: [settings as never] });
    expect(files.settings[0]).toMatchObject({ onboarded_at: 5, planning_enabled: 1, day_score_enabled: 0 });
    const back = fromBackupTables(buildBackup(files));
    expect(back.settings![0]).toMatchObject({ onboardedAt: 5, planningEnabled: true, dayScoreEnabled: false, userName: null });
  });

  it('fills columns an older backup lacks and drops unknown ones', () => {
    const old = buildBackup({ identities: [{ ...identity('a'), priority: 'core', marker: 'x', accent: 'runner', archived_at: null, gone: 'x' }] });
    const [row] = fromBackupTables(old).identities!;
    expect(row).toMatchObject({ id: 'a', createdAt: 1, restartedAt: null, description: null });
    expect(row).not.toHaveProperty('gone');
  });
});

describe('backup tables', () => {
  it('include plans', () => {
    const { BACKUP_TABLES } = jest.requireActual('@/shared/db/backup');
    expect(BACKUP_TABLES).toContain('plans');
    expect(BACKUP_TABLES).toContain('days');
  });
});

describe('optional columns', () => {
  it('leaves out an optional column an older backup lacks', () => {
    const [row] = fromBackupTables(buildBackup({ settings: [{ id: 'me', planning_enabled: 1 }] })).settings!;
    expect(row).not.toHaveProperty('planLockTime');
    expect(row).not.toHaveProperty('toughWeekNudges');
    expect(row).toMatchObject({ planningEnabled: true, userName: null });
  });

  it('leaves out a system minimum and completion level an older backup lacks', () => {
    const tables = fromBackupTables(
      buildBackup({
        systems: [{ id: 's', created_at: 1, updated_at: 1, deleted_at: null, name: 'Run', description: null, cue: 'After coffee', frequency: 'weekly', times_per_week: 3 }],
        system_completions: [{ id: 'c', created_at: 1, updated_at: 1, deleted_at: null, system_id: 's', date: '2026-09-01' }],
      }),
    );
    expect(tables.systems![0]).not.toHaveProperty('minimum');
    expect(tables.system_completions![0]).not.toHaveProperty('level');
  });

  it('restores a version 12 backup, dropping the old won/lost call', () => {
    const backup: Backup = { app: APP_ID, schema: 12, exportedAt: 1, tables: { days: [{ id: 'd', created_at: 1, updated_at: 1, deleted_at: null, day: '2026-09-01', intention: 'Run', focus_identity_id: null, started_at: 1, result: 'lost', reflection: null, reviewed_at: 1 }] } };
    const parsed = parseBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    const day = fromBackupTables(backup).days![0];
    expect(day).toMatchObject({ intention: 'Run', steps: null });
    expect('result' in day).toBe(false);
  });
});
