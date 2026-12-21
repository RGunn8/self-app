// In-memory snapshot of the Convex data, refreshed whenever the live query changes (including
// optimistic writes). Screens select from it and derive scores with the pure functions in each feature’s domain.ts.
import { api } from '@convex/_generated/api';
import { AppState } from 'react-native';
import { create } from 'zustand';

import type { Entitlement } from '@/features/billing/model';
import type { DayGoal, DayRecord, IdentityStep } from '@/features/days/model';
import type { Identity, Pause } from '@/features/identities/model';
import type { Entry } from '@/features/logging/model';
import { type EntryPoint, toEntryPoint } from '@/features/metrics/domain';
import type { IdentityMetric, Metric } from '@/features/metrics/model';
import type { Plan } from '@/features/planning/model';
import { DEFAULT_SETTINGS, type Settings } from '@/features/settings/model';
import type { System, SystemCompletion, SystemIdentity, SystemStep } from '@/features/systems/model';
import { convex, resendPending, setPushListener } from '@/shared/db/client';
import { cachedSnapshot, cacheSnapshot, flushSnapshot, pendingBatches, setOfflineOwner } from '@/shared/db/offline';
import { applyOps, type Row, type Tables } from '@/shared/db/ops';
import type { TableName } from '@/shared/db/schema';
import { today } from '@/shared/lib/dates';

export interface Snapshot {
  ready: boolean;
  version: number;
  /** Today's day key when the snapshot was loaded; changes at midnight and on returning to the app. */
  day: string;
  identities: Identity[];
  metrics: Metric[];
  links: IdentityMetric[];
  entries: Entry[];
  points: EntryPoint[];
  /** The same points grouped by metric, newest first, so per-metric work doesn't scan everything. */
  pointsByMetric: Map<string, EntryPoint[]>;
  pauses: Pause[];
  systems: System[];
  steps: SystemStep[];
  systemIdentities: SystemIdentity[];
  completions: SystemCompletion[];
  plans: Plan[];
  /** Each day's intention and steps-forward rating. */
  days: DayRecord[];
  /** Trackers picked as a day's targets. */
  dayGoals: DayGoal[];
  /** Days' ratings broken down by identity. */
  identitySteps: IdentityStep[];
  settings: Settings;
  /** Self Pro, as the server sees it (src/features/billing). Null: free. */
  entitlement: Entitlement | null;
  /** Set when the live query fails (bad URL, schema mismatch); the app shows it instead of a blank screen. */
  error: string | null;
}

const empty: Snapshot = {
  ready: false,
  version: 0,
  day: today(),
  identities: [],
  metrics: [],
  links: [],
  entries: [],
  points: [],
  pointsByMetric: new Map(),
  pauses: [],
  systems: [],
  steps: [],
  systemIdentities: [],
  completions: [],
  plans: [],
  days: [],
  dayGoals: [],
  identitySteps: [],
  settings: DEFAULT_SETTINGS,
  entitlement: null,
  error: null,
};

export const useData = create<Snapshot>(() => empty);

const NO_POINTS: EntryPoint[] = [];
/** A metric's points from the snapshot (empty when it has none). */
export const pointsOf = (s: Pick<Snapshot, 'pointsByMetric'>, metricId: string) => s.pointsByMetric.get(metricId) ?? NO_POINTS;

const live = <T extends { deletedAt: number | null }>(rows: T[]) => rows.filter((r) => r.deletedAt === null);

// Rows arrive as generic cells; each table's validator in its model.ts guarantees the shape.
const as = <T>(rows: Row[] | undefined) => (rows ?? []) as unknown as T[];

/** How to turn each table's rows into the snapshot. */
const loaders: { [K in TableName]?: (rows: Row[] | undefined) => Partial<Snapshot> } = {
  identities: (r) => ({ identities: live(as<Identity>(r)).sort((a, b) => a.createdAt - b.createdAt) }),
  metrics: (r) => ({ metrics: live(as<Metric>(r)) }),
  identity_metrics: (r) => ({
    links: live(as<IdentityMetric>(r)).sort((a, b) => b.weight - a.weight || a.createdAt - b.createdAt),
  }),
  entries: (r) => {
    const all = live(as<Entry>(r));
    all.sort((a, b) => b.loggedAt - a.loggedAt);
    const points = all.map(toEntryPoint);
    const pointsByMetric = new Map<string, EntryPoint[]>();
    for (const p of points) {
      const list = pointsByMetric.get(p.metricId);
      if (list) list.push(p);
      else pointsByMetric.set(p.metricId, [p]);
    }
    return { entries: all, points, pointsByMetric };
  },
  pauses: (r) => ({ pauses: live(as<Pause>(r)) }),
  systems: (r) => ({ systems: live(as<System>(r)).sort((a, b) => a.createdAt - b.createdAt) }),
  system_steps: (r) => ({ steps: live(as<SystemStep>(r)).sort((a, b) => a.position - b.position) }),
  system_identities: (r) => ({ systemIdentities: live(as<SystemIdentity>(r)) }),
  system_completions: (r) => ({ completions: live(as<SystemCompletion>(r)) }),
  plans: (r) => ({ plans: live(as<Plan>(r)) }),
  days: (r) => ({ days: live(as<DayRecord>(r)) }),
  entitlements: (r) => ({ entitlement: as<Entitlement>(r)[0] ?? null }),
  day_goals: (r) => ({ dayGoals: live(as<DayGoal>(r)).sort((a, b) => a.position - b.position) }),
  identity_steps: (r) => ({ identitySteps: live(as<IdentityStep>(r)) }),
  // Defaults fill fields a row predates (optional in the schema); a stored null is kept as null.
  settings: (r) => {
    const row = as<Settings>(r)[0];
    const present = row ? Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) : {};
    return { settings: { ...DEFAULT_SETTINGS, ...present } };
  },
};

/** Cheap change check: every write bumps updatedAt, and soft deletes are writes. */
const signature = (rows: Row[] | undefined) => {
  let sum = 0;
  for (const r of rows ?? []) sum += (r.updatedAt as number) ?? 0;
  return `${rows?.length ?? 0}:${sum}`;
};
let signatures: Partial<Record<TableName, string>> = {};

/**
 * Fold a query result into the snapshot. Only changed tables are rebuilt; every other array keeps
 * its identity, so narrow selectors (`useData((s) => s.metrics)`) skip re-rendering.
 */
function load(tables: Tables, force = false) {
  const patch: Partial<Snapshot> = {};
  let changed = false;
  for (const [t, loader] of Object.entries(loaders) as [TableName, (rows: Row[] | undefined) => Partial<Snapshot>][]) {
    const sig = signature(tables[t]);
    if (!force && signatures[t] === sig) continue;
    signatures[t] = sig;
    Object.assign(patch, loader(tables[t]));
    changed = true;
  }
  if (!changed && useData.getState().ready) return;
  useData.setState((s) => ({ ...patch, ready: true, error: null, version: s.version + 1, day: today() }));
}

let lastResult: Tables | null = null;

/** Re-derive everything from the last result (the date changed). */
export function loadSnapshot() {
  if (lastResult) load(lastResult, true);
}

let dayTimer: ReturnType<typeof setTimeout> | null = null;
let appState: { remove: () => void } | null = null;

/** Reload everything when the date changes, so "today" is never yesterday on screen. */
function checkDay() {
  if (useData.getState().day !== today()) loadSnapshot();
}

function armMidnight() {
  if (dayTimer) clearTimeout(dayTimer);
  const next = new Date();
  next.setHours(24, 0, 1, 0);
  dayTimer = setTimeout(() => {
    checkDay();
    armMidnight();
  }, next.getTime() - Date.now());
}

function watchDay() {
  armMidnight();
  appState?.remove();
  appState = AppState.addEventListener('change', (state) => {
    // iOS may close a backgrounded app without warning; save the snapshot while we still can.
    if (state === 'background') flushSnapshot();
    if (state !== 'active') return;
    checkDay();
    // Timers don't run while suspended; re-arm for the right midnight.
    armMidnight();
  });
}

let unsubscribe: (() => void) | null = null;

/**
 * Subscribe to the signed-in person's live snapshot. Writes from any device, and this one's
 * optimistic ones, arrive here. Until the first result, the snapshot cached on this phone (with
 * any writes not yet sent laid over it) stands in, so the app opens without a connection.
 * Returns the stop that sign-out calls.
 */
export function startDataSync(owner: string | null): () => void {
  watchDay();
  unsubscribe?.();
  signatures = {};
  setOfflineOwner(owner);
  const cached = cachedSnapshot();
  if (cached) {
    lastResult = applyOps(cached, pendingBatches().flatMap((b) => b.ops));
    load(lastResult);
  }
  let client;
  try {
    client = convex();
  } catch (e) {
    useData.setState({ error: e instanceof Error ? e.message : String(e) });
    return stopDataSync;
  }
  const watch = client.watchQuery(api.sync.snapshot, {});
  const hasLiveResult = () => {
    try {
      return !!watch.localQueryResult();
    } catch {
      return false;
    }
  };
  setPushListener((ops) => {
    if (hasLiveResult() || !lastResult) return; // Convex's optimistic update covers it
    lastResult = applyOps(lastResult, ops);
    load(lastResult);
    cacheSnapshot(lastResult);
  });
  const onUpdate = () => {
    try {
      const result = watch.localQueryResult();
      if (!result) return;
      lastResult = result;
      load(result);
      cacheSnapshot(result);
    } catch (e) {
      console.error('Snapshot query failed', e);
      useData.setState({ error: e instanceof Error ? e.message : String(e) });
    }
  };
  unsubscribe = watch.onUpdate(onUpdate);
  onUpdate();
  resendPending();
  return stopDataSync;
}

/** Stop listening and forget the last person's data, so nothing of theirs is on screen after sign-out. */
export function stopDataSync() {
  unsubscribe?.();
  unsubscribe = null;
  setPushListener(() => {});
  flushSnapshot();
  setOfflineOwner(null);
  lastResult = null;
  signatures = {};
  useData.setState({ ...empty, day: today() });
}
