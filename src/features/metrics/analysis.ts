// What one tracker's history says, without AI: whether its target fits, how this period is pacing,
// how often it's met, when it tends to happen, and whether it's gone quiet. Every line is templated
// from the numbers, with the basis it was read from. No streaks: a missed day isn't a broken chain.
import { aggregate, type EntryPoint, type MetricDef, periodStart } from '@/features/metrics/domain';
import type { Period } from '@/features/metrics/model';
import { formatTracker, trackerKind } from '@/features/metrics/trackers';
import { addDays, addMonths, daysBetween, diffDays, fmt, monthEnd, parseDay } from '@/shared/lib/dates';

export type FindingType = 'target' | 'pace' | 'consistency' | 'quiet' | 'weekday';

export interface Finding {
  type: FindingType;
  text: string;
  /** What it was read from, e.g. "Last 8 weeks". */
  basis: string;
  /** A target that fits the history better, offered as a one-tap change. */
  suggestedTarget?: number;
}

/** How many past periods to read, and the fewest needed before judging the target. */
const LOOKBACK: Record<Period, number> = { day: 28, week: 8, month: 6 };
const MIN_PERIODS = 4;
const MAX_FINDINGS = 4;
const NOUN: Record<Period, string> = { day: 'days', week: 'weeks', month: 'months' };
const THIS: Record<Period, string> = { day: 'today', week: 'this week', month: 'this month' };

const isAdditive = (m: MetricDef) => m.aggregation === 'total' || m.aggregation === 'count';
const met = (m: MetricDef, v: number) => (m.direction === 'atLeast' ? v >= m.target : v <= m.target);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

function periodEnd(period: Period, from: string): string {
  if (period === 'week') return addDays(from, 6);
  if (period === 'month') return monthEnd(from);
  return from;
}

function shiftPeriod(period: Period, from: string, n: number): string {
  if (period === 'week') return addDays(from, 7 * n);
  if (period === 'month') return addMonths(from, n);
  return addDays(from, n);
}

interface PastPeriod {
  from: string;
  value: number;
}

/**
 * The finished periods before this one, oldest first, from the first full period after tracking
 * began. Paused periods are skipped. Daily trackers only count days something was logged, so a
 * day off the app isn't read as a miss.
 */
export function pastPeriods(m: MetricDef, points: EntryPoint[], asOf: string, excluded: Set<string> = new Set()): PastPeriod[] {
  const mine = points.filter((e) => e.metricId === m.id && e.day < periodStart(m.period, asOf));
  if (mine.length === 0) return [];
  const first = mine.reduce((a, e) => (e.day < a ? e.day : a), mine[0].day);
  const out: PastPeriod[] = [];
  const current = periodStart(m.period, asOf);
  for (let k = LOOKBACK[m.period]; k >= 1; k--) {
    const from = shiftPeriod(m.period, current, -k);
    const to = periodEnd(m.period, from);
    if (from < first) continue;
    if (daysBetween(from, to).some((d) => excluded.has(d))) continue;
    const vals = mine.filter((e) => e.day >= from && e.day <= to).map((e) => e.value);
    if (vals.length === 0 && (m.period === 'day' || !isAdditive(m))) continue;
    out.push({ from, value: aggregate(vals, m.aggregation) ?? 0 });
  }
  return out;
}

/** A round number near v, in steps that suit its size: 0.5 h of sleep, 5 min, 50 words. */
export function niceRound(v: number, m: MetricDef, mode: 'down' | 'up'): number {
  const fractional = m.aggregation === 'average' || m.aggregation === 'max' || m.aggregation === 'min';
  const step = v < 10 ? (fractional ? 0.5 : 1) : v < 50 ? 5 : v < 200 ? 10 : v < 1000 ? 50 : 100;
  const r = (mode === 'down' ? Math.floor(v / step) : Math.ceil(v / step)) * step;
  return Math.max(step, r);
}

/** Yes/no trackers can't ask for more days than the period has. */
function capped(m: MetricDef, v: number): number {
  if (trackerKind(m) !== 'yesno') return v;
  return Math.min(v, m.period === 'week' ? 7 : m.period === 'month' ? 30 : 1);
}

function targetFinding(m: MetricDef, periods: PastPeriod[]): Finding | null {
  if (periods.length < MIN_PERIODS) return null;
  const values = periods.map((p) => p.value);
  const hits = values.filter((v) => met(m, v)).length;
  const rate = hits / values.length;
  const typical = median(values);
  const basis = `Last ${values.length} ${NOUN[m.period]}`;
  const f = (v: number) => formatTracker(m, v);
  const of = `${hits} of the last ${values.length} ${NOUN[m.period]}`;

  if (m.direction === 'atLeast') {
    if (rate >= 0.8 && typical >= m.target * 1.25) {
      const next = capped(m, niceRound(typical, m, 'down'));
      if (next > m.target) {
        return { type: 'target', text: `You met your target in ${of}, usually with room to spare. ${f(next)} would keep it a stretch.`, basis, suggestedTarget: next };
      }
    }
    if (rate <= 0.25) {
      const nonzero = values.filter((v) => v > 0);
      const base = typical > 0 ? typical : nonzero.length ? nonzero.reduce((a, b) => a + b, 0) / nonzero.length : 0;
      const next = base > 0 ? niceRound(base, m, 'down') : 0;
      if (next > 0 && next < m.target) {
        return {
          type: 'target',
          text: `You met ${f(m.target)} in ${of}. A target of ${f(next)} matches where you are now; raise it once it feels easy.`,
          basis,
          suggestedTarget: next,
        };
      }
    }
    return null;
  }

  if (rate <= 0.25 && typical > m.target) {
    const next = niceRound(typical, m, 'up');
    if (next > m.target) {
      return {
        type: 'target',
        text: `You stayed under ${f(m.target)} in ${of}. A limit of ${f(next)} is closer to where you are, and easier to keep while you bring it down.`,
        basis,
        suggestedTarget: next,
      };
    }
  }
  if (rate >= 0.8 && typical <= m.target * 0.6) {
    const next = niceRound(typical, m, 'up');
    if (next < m.target) {
      return { type: 'target', text: `You stayed well under your limit in ${of}. Tightening it to ${f(next)} would lock in the progress.`, basis, suggestedTarget: next };
    }
  }
  return null;
}

function consistencyFinding(m: MetricDef, periods: PastPeriod[]): Finding | null {
  if (periods.length < 2) return null;
  const hits = periods.filter((p) => met(m, p.value)).length;
  const verb = m.direction === 'atLeast' ? 'Met your target' : 'Stayed under your limit';
  const span = m.period === 'day' ? `on ${hits} of the ${periods.length} days you logged it` : `in ${hits} of the last ${periods.length} ${NOUN[m.period]}`;
  return { type: 'consistency', text: `${verb} ${span}.`, basis: m.period === 'day' ? 'Last 4 weeks' : `Last ${periods.length} ${NOUN[m.period]}` };
}

/** How the current week or month is going, for trackers that add up toward a goal. */
function paceFinding(m: MetricDef, points: EntryPoint[], asOf: string): Finding | null {
  if (m.period === 'day' || !isAdditive(m) || m.direction !== 'atLeast') return null;
  const from = periodStart(m.period, asOf);
  const end = periodEnd(m.period, from);
  const sofar = aggregate(
    points.filter((e) => e.metricId === m.id && e.day >= from && e.day <= asOf).map((e) => e.value),
    m.aggregation,
  ) ?? 0;
  const basis = `${m.period === 'week' ? 'This week' : 'This month'} so far`;
  if (sofar >= m.target) return { type: 'pace', text: `Target met ${THIS[m.period]}.`, basis };
  const daysLeft = diffDays(end, asOf) + 1;
  const left = m.target - sofar;
  const when = daysLeft === 1 ? 'with today left' : `with ${daysLeft} days left`;
  if (trackerKind(m) === 'yesno') {
    const text = left > daysLeft ? `${formatTracker(m, left)} to go and ${daysLeft} left. Every day you do still counts.` : `${formatTracker(m, left)} to go ${when}.`;
    return { type: 'pace', text, basis };
  }
  if (m.aggregation === 'count' || daysLeft === 1) return { type: 'pace', text: `${formatTracker(m, left)} to go ${when}.`, basis };
  return { type: 'pace', text: `${formatTracker(m, left)} to go ${when}, about ${formatTracker(m, left / daysLeft)} a day.`, basis };
}

/** Days with anything logged, oldest first. */
const loggedDays = (m: MetricDef, points: EntryPoint[], asOf: string) =>
  [...new Set(points.filter((e) => e.metricId === m.id && e.day <= asOf).map((e) => e.day))].sort();

/** Gone quiet: much longer since the last log than the usual gap between logs. */
function quietFinding(days: string[], asOf: string): Finding | null {
  if (days.length < 5) return null;
  const gaps = days.slice(1).map((d, i) => diffDays(d, days[i]));
  const usual = Math.max(1, Math.round(median(gaps)));
  const since = diffDays(asOf, days[days.length - 1]);
  if (since < Math.max(4, usual * 2)) return null;
  const every = usual === 1 ? 'most days' : `every ${usual} days or so`;
  return { type: 'quiet', text: `Last logged ${since} days ago, when it’s usually ${every}. One small log gets it going again.`, basis: `${days.length} days logged` };
}

/** The weekday most logs land on, over the last 12 weeks, when one clearly leads. */
function weekdayFinding(days: string[], asOf: string): Finding | null {
  const recent = days.filter((d) => d > addDays(asOf, -84));
  if (recent.length < 8) return null;
  const byDow = new Array(7).fill(0);
  for (const d of recent) byDow[parseDay(d).getDay()]++;
  const top = byDow.indexOf(Math.max(...byDow));
  if (byDow[top] / recent.length < 0.35) return null;
  return { type: 'weekday', text: `Most of your logs land on ${fmt.dayName(top)}s (${byDow[top]} of ${recent.length} days).`, basis: 'Last 12 weeks' };
}

/** Up to four findings, most useful first. Empty until there's something worth saying. */
export function analyzeTracker(m: MetricDef, points: EntryPoint[], asOf: string, excluded: Set<string> = new Set()): Finding[] {
  const periods = pastPeriods(m, points, asOf, excluded);
  const days = loggedDays(m, points, asOf);
  if (days.length === 0) return [];
  const target = targetFinding(m, periods);
  const out = [
    target,
    paceFinding(m, points, asOf),
    // The target finding already says how often it was met.
    target ? null : consistencyFinding(m, periods),
    quietFinding(days, asOf),
    weekdayFinding(days, asOf),
  ].filter((f): f is Finding => f !== null);
  return out.slice(0, MAX_FINDINGS);
}
