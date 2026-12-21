// Align: intended vs actual for each tracker, and an honest read of the week.
import { scoreOf, type Alignment } from '@/features/identities/domain';
import { type EntryPoint } from '@/features/metrics/domain';
import type { Metric } from '@/features/metrics/model';
import { formatTracker, trackerKind, trackerStatus } from '@/features/metrics/trackers';

export interface AlignRow {
  metric: Metric;
  identityId: string;
  identityName: string;
  intended: string;
  actual: string;
  /** 0..1+ of the period target. Caps display at 1 for bars. */
  ratio: number;
  behind: boolean;
}

/** Mean of scored identities. Null until at least one identity has a score. */
export function overallAlignment(views: { alignment: Alignment }[]): number | null {
  const scores = views.map((v) => scoreOf(v.alignment)).filter((n): n is number => n !== null);
  if (scores.length === 0) return null;
  return Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length);
}

function intendedLabel(m: Metric): string {
  const kind = trackerKind(m);
  const period = m.period === 'day' ? 'today' : m.period === 'week' ? 'this week' : 'this month';
  if (kind === 'yesno') return `${m.target} ${m.target === 1 ? 'day' : 'days'} ${period}`;
  return `${formatTracker(m, m.target)} ${period}`;
}

function rowFor(metric: Metric, identityId: string, identityName: string, pointsOf: (metricId: string) => EntryPoint[], today: string): AlignRow {
  const status = trackerStatus(metric, pointsOf(metric.id), today);
  const ratio = metric.target > 0 ? status.sofar / metric.target : 0;
  const behind = metric.direction === 'atMost' ? status.sofar > metric.target : status.sofar < metric.target;
  return {
    metric,
    identityId,
    identityName,
    intended: intendedLabel(metric),
    actual: formatTracker(metric, status.sofar),
    ratio,
    behind,
  };
}

const byDrift = (a: AlignRow, b: AlignRow) => Number(b.behind) - Number(a.behind) || a.ratio - b.ratio;

/** Each live identity–tracker link: what the period asked for, and what was actually logged. A shared tracker appears under each identity. */
export function intendedVsActual(
  metrics: Metric[],
  links: { metricId: string; identityId: string }[],
  identities: { id: string; name: string; archivedAt: number | null }[],
  pointsOf: (metricId: string) => EntryPoint[],
  today: string,
): AlignRow[] {
  const live = identities.filter((i) => i.archivedAt === null);
  const byId = new Map(live.map((i) => [i.id, i]));
  const rows: AlignRow[] = [];
  for (const link of links) {
    const identity = byId.get(link.identityId);
    const metric = metrics.find((m) => m.id === link.metricId);
    if (!identity || !metric) continue;
    rows.push(rowFor(metric, identity.id, identity.name, pointsOf, today));
  }
  return rows.sort(byDrift);
}

/** One row per tracker, for week review and the overall “one change”. */
export function uniqueAlignRows(rows: AlignRow[]): AlignRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (seen.has(r.metric.id)) return false;
    seen.add(r.metric.id);
    return true;
  });
}

/** Tracker rows grouped in identity order, drifting first within each identity. */
export function groupAlignRows(rows: AlignRow[], identityIds: string[]): { identityId: string; identityName: string; rows: AlignRow[] }[] {
  return identityIds
    .map((identityId) => {
      const mine = rows.filter((r) => r.identityId === identityId).sort(byDrift);
      return { identityId, identityName: mine[0]?.identityName ?? '', rows: mine };
    })
    .filter((g) => g.rows.length > 0);
}

export interface WeekHonesty {
  aligned: number | null;
  planned: AlignRow[];
  worked: AlignRow[];
  slipped: AlignRow[];
  oneChange: string | null;
}

/** The week's trackers as planned vs done, plus one change for next week. */
export function weekHonesty(rows: AlignRow[], aligned: number | null): WeekHonesty {
  const weekRows = uniqueAlignRows(rows);
  const worked = weekRows.filter((r) => !r.behind);
  const slipped = weekRows.filter((r) => r.behind);
  const worst = slipped[0];
  let oneChange: string | null = null;
  if (worst) {
    const half = Math.max(worst.metric.defaultAmount, Math.round(worst.metric.target / 2));
    oneChange =
      worst.metric.direction === 'atMost'
        ? `Give ${worst.metric.name} a clearer limit next week.`
        : `Shrink ${worst.metric.name} to ${formatTracker(worst.metric, half)} so the minimum can carry the week.`;
  }
  return { aligned, planned: weekRows, worked, slipped, oneChange };
}
