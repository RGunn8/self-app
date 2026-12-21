// Trackers as Today and the Log sheet show them: what kind each one is, how far along it is in its
// period, and reading a typed or spoken log ("ran 3 miles", "wrote 400 words") onto the right one.
// A tracker is a metric; its kind is read from what it already stores, so nothing new is saved.
import { aggregate, type EntryPoint, formatAmount, formatValue, type MetricDef, periodStart } from '@/features/metrics/domain';
import { normalizeSpoken } from '@/features/planning/voicePlan';
import { formatMins } from '@/features/planning/mins';
import { addDays, weekStart } from '@/shared/lib/dates';

export type TrackerKind = 'number' | 'time' | 'money' | 'yesno';

const CURRENCY = new Set(['$', '€', '£', '¥', '₹']);
const MINUTES = /^(min|mins|minutes?)$/i;
const DAYS = /^days?$/i;

/** Yes/no counts the days it was done; time is in minutes; money has a currency unit; the rest are numbers. */
export function trackerKind(m: Pick<MetricDef, 'aggregation' | 'unit'>): TrackerKind {
  const unit = m.unit.trim();
  if (m.aggregation === 'count' && DAYS.test(unit)) return 'yesno';
  if (MINUTES.test(unit)) return 'time';
  if (CURRENCY.has(unit)) return 'money';
  return 'number';
}

/** The smallest log that still counts: the tracker's default amount, or showing up for yes/no. */
export function minimumLine(m: Pick<MetricDef, 'aggregation' | 'unit'> & { defaultAmount: number }): string {
  if (trackerKind(m) === 'yesno') return 'Showing up counts';
  return `${formatTracker(m, m.defaultAmount)} counts`;
}

/** A value in the tracker's own terms: "3h 45m", "$20", "7.5 mi", "4 days". */
export function formatTracker(m: Pick<MetricDef, 'aggregation' | 'unit'>, v: number): string {
  const kind = trackerKind(m);
  if (kind === 'time') return formatMins(Math.round(v));
  if (kind === 'yesno') return `${formatValue(v)} ${v === 1 ? 'day' : 'days'}`;
  return formatAmount(v, m.unit);
}

/** Everything logged for the tracker from `from` through `to`, combined its own way (summed, counted, averaged…). */
function valueBetween(m: MetricDef, points: EntryPoint[], from: string, to: string): number | null {
  const vals = points.filter((e) => e.metricId === m.id && e.day >= from && e.day <= to).map((e) => e.value);
  return aggregate(vals, m.aggregation);
}

export interface TrackerStatus {
  /** So far in the tracker's period (today, this week or this month), against its target. */
  sofar: number;
  /** "7.5 / 15 mi", "3h 45m / 10h 45m", "4 of 7 days". */
  line: string;
  /** "45m today", "Done today", or "Nothing yet today". */
  todayLine: string;
  loggedToday: boolean;
  /** The period's own word, for "this week" in sentences. */
  periodWord: 'today' | 'this week' | 'this month';
}

export function trackerStatus(m: MetricDef, points: EntryPoint[], today: string): TrackerStatus {
  const kind = trackerKind(m);
  const sofar = valueBetween(m, points, periodStart(m.period, today), today) ?? 0;
  const todays = points.filter((e) => e.metricId === m.id && e.day === today);
  const todayValue = aggregate(
    todays.map((e) => e.value),
    m.aggregation,
  );
  const loggedToday = todays.length > 0;
  let line: string;
  if (kind === 'yesno') line = `${formatValue(sofar)} of ${formatValue(m.target)} days`;
  else if (kind === 'time') line = `${formatMins(Math.round(sofar))} / ${formatMins(Math.round(m.target))}`;
  else if (kind === 'money') line = `${formatAmount(sofar, m.unit)} / ${formatAmount(m.target, m.unit)}`;
  else line = `${formatValue(sofar)} / ${formatAmount(m.target, m.unit)}`;
  const todayLine = !loggedToday ? 'Nothing yet today' : kind === 'yesno' ? 'Done today' : `${formatTracker(m, todayValue ?? 0)} today`;
  return { sofar, line, todayLine, loggedToday, periodWord: m.period === 'day' ? 'today' : m.period === 'week' ? 'this week' : 'this month' };
}

/** The last seven days' values, oldest first, for a tracker card's bars. Days with nothing are 0. */
export function lastSevenDays(m: MetricDef, points: EntryPoint[], today: string): { day: string; value: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    return { day, value: valueBetween(m, points, day, day) ?? 0 };
  });
}

/** This week so far and all of last week, Monday to Sunday, for "7.5 mi this week · last week 15 mi". */
export function weekAndLast(m: MetricDef, points: EntryPoint[], today: string): { now: number; last: number } {
  const ws = weekStart(today);
  return { now: valueBetween(m, points, ws, today) ?? 0, last: valueBetween(m, points, addDays(ws, -7), addDays(ws, -1)) ?? 0 };
}

// --- Reading a log -----------------------------------------------------------------------------

export interface LogMatch {
  metricId: string;
  value: number;
  /** "+3 mi", "+2h", "Done". */
  label: string;
}

// Past-tense words, so "ran 3 miles" logs and "run 3 miles tomorrow" doesn't.
const IRREGULAR_PAST: Record<string, string> = {
  ran: 'run',
  wrote: 'write',
  read: 'read',
  did: 'do',
  spent: 'spend',
  swam: 'swim',
  rode: 'ride',
  slept: 'sleep',
  ate: 'eat',
  drank: 'drink',
  went: 'go',
  got: 'get',
  made: 'make',
  gave: 'give',
  took: 'take',
  sat: 'sit',
  meditated: 'meditate',
};
const FUTURE = /\b(tomorrow|tonight|later|next|will|gonna|going to|need to|have to|want to|mon(day)?|tue(s|sday)?|wed(nesday)?|thu(rs|rsday)?|fri(day)?|saturday|sunday)\b/i;
const AMOUNT = /(?:([$€£¥₹])\s?(\d+(?:\.\d+)?)|(\d+(?:[.,]\d+)?)\s*([a-z$€£¥₹]+)?)/gi;

const UNIT_ALIASES: Record<string, string[]> = {
  mi: ['mi', 'mile', 'miles'],
  km: ['km', 'kilometer', 'kilometers', 'kilometre', 'kilometres', 'k'],
  min: ['m', 'min', 'mins', 'minute', 'minutes'],
  h: ['h', 'hr', 'hrs', 'hour', 'hours'],
  $: ['$', 'dollar', 'dollars', 'bucks', 'usd'],
};

const stem = (w: string) => {
  const lower = w.toLowerCase();
  const base = IRREGULAR_PAST[lower] ?? lower;
  return base.replace(/(ing|ed|es|s)$/, '').replace(/(.)\1$/, '$1').replace(/e$/, '');
};
const STOP = new Set(['the', 'a', 'an', 'my', 'to', 'for', 'of', 'and', 'in', 'on', 'at', 'with', 'this', 'today', 'morning', 'evening', 'time', 'some', 'just', 'i']);
const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);

/** Every word a unit might be written as: "mi" is also "mile" and "miles"; "words" is also "word". */
function aliasesFor(unit: string): Set<string> {
  const u = unit.trim().toLowerCase();
  for (const list of Object.values(UNIT_ALIASES)) if (list.includes(u)) return new Set(list);
  const single = u.replace(/s$/, '');
  return new Set([u, single, `${single}s`]);
}

const isPast = (text: string) => /\b\w{3,}ed\b/i.test(text) || text.toLowerCase().split(/[^a-z]+/).some((w) => w in IRREGULAR_PAST);

/**
 * Read "ran 3 miles", "wrote 400 words", "saved $50", "practiced guitar 30 minutes" or "did my
 * wind-down" onto one tracker. Only past tense counts, so tasks ("call mom 20m", "run 3 miles
 * tomorrow") are left alone. Null when nothing fits, or two trackers fit equally well.
 */
export function parseLog(text: string, trackers: Pick<MetricDef, 'id' | 'name' | 'unit' | 'aggregation'>[]): LogMatch | null {
  const t = normalizeSpoken(text);
  if (!t || !isPast(t) || FUTURE.test(t) || trackers.length === 0) return null;
  const words = new Set(wordsOf(t));

  // The amounts written, with the word after each ("3 miles", "$50", "30 minutes").
  const amounts: { value: number; unit: string }[] = [];
  for (const m of t.matchAll(AMOUNT)) {
    if (m[1]) amounts.push({ value: Number(m[2]), unit: m[1] });
    else if (m[3]) amounts.push({ value: Number(m[3].replace(',', '.')), unit: (m[4] ?? '').toLowerCase() });
  }

  type Scored = { metricId: string; value: number; label: string; score: number };
  const scored: Scored[] = [];
  for (const tr of trackers) {
    const kind = trackerKind(tr);
    const nameHits = wordsOf(tr.name).filter((w) => words.has(w)).length;
    if (kind === 'yesno' || tr.aggregation === 'count') {
      // Done-or-not: the name (or the unit, "went for a run" → runs) is enough.
      const unitHit = kind !== 'yesno' && wordsOf(tr.unit).some((w) => words.has(w));
      if (nameHits || unitHit) scored.push({ metricId: tr.id, value: 1, label: kind === 'yesno' ? 'Done' : `+1 ${tr.unit.replace(/s$/, '')}`, score: nameHits + (unitHit ? 1 : 0) });
      continue;
    }
    const aliases = aliasesFor(tr.unit);
    for (const a of amounts) {
      let value: number | null = null;
      if (kind === 'time') {
        if (UNIT_ALIASES.min.includes(a.unit)) value = a.value;
        else if (UNIT_ALIASES.h.includes(a.unit)) value = a.value * 60;
      } else if (kind === 'money') {
        if (a.unit === tr.unit.trim() || UNIT_ALIASES.$.includes(a.unit)) value = a.value;
      } else if (aliases.has(a.unit)) value = a.value;
      // A bare number counts when the tracker's name is in the line ("read 20 for pages read" doesn't, "read 20 pages" does).
      else if (a.unit === '' && nameHits > 0) value = a.value;
      if (value !== null && value > 0) {
        scored.push({ metricId: tr.id, value, label: `+${formatTracker(tr, value)}`, score: 2 + nameHits });
        break;
      }
    }
  }
  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  if (scored.length > 1 && scored[0].score === scored[1].score) return null;
  const { metricId, value, label } = scored[0];
  return { metricId, value, label };
}
