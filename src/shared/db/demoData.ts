// Demo data matching the spec's wireframes (Maya: Runner, Present parent, Writer, Financially steady, Musician).
// Built on the server in one mutation (convex/demo.ts); server code imports this, so it stays pure.
import type { Metric } from '@/features/metrics/model';
import type { Plan } from '@/features/planning/model';
import type { Row, Tables } from '@/shared/db/ops';
import type { TableName } from '@/shared/db/schema';
import { addDays, daysBetween, parseDay, weekStart } from '@/shared/lib/dates';

type MetricDef = Pick<Metric, 'name' | 'aggregation' | 'unit' | 'target' | 'period' | 'direction' | 'defaultAmount' | 'step'>;

// Deterministic PRNG so demo numbers are stable between reloads.
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** What the app sends the server to seed the demo; from these both sides build identical rows. */
export interface DemoArgs {
  /** YYYY-MM-DD in the person's timezone. */
  today: string;
  utcOffsetMinutes: number;
  now: number;
  /** Ids are drawn from this, so the app can show the rows before the server has written them. */
  seed: string;
}

/** Deterministic v4-shaped ids from a seed string. */
export function seededUuid(seed: string): () => string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  const next = rng(h);
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(next() * 16).toString(16)).join('');
  return () => `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(next() * 4)]}${hex(3)}-${hex(12)}`;
}

export function demoClock({ today, utcOffsetMinutes, now, seed }: DemoArgs): DemoClock {
  return {
    today,
    // Local midnight of a day key, in epoch ms: UTC midnight shifted by the person's offset.
    dayStart: (day) => {
      const [y, m, d] = day.split('-').map(Number);
      return Date.UTC(y, m - 1, d) + utcOffsetMinutes * 60_000;
    },
    now,
    uuid: seededUuid(seed),
  };
}

/** Maya's name, and onboarding already done. */
export const demoSettings = (now: number) => ({ onboardedAt: now, userName: 'Maya', updatedAt: now });

/** What the demo needs from where it runs: the person's today, their local midnight, and ids. */
export interface DemoClock {
  /** YYYY-MM-DD in the person's timezone. */
  today: string;
  /** Epoch ms of local midnight on a day key. */
  dayStart: (day: string) => number;
  now: number;
  uuid: () => string;
}

/**
 * Every row of Maya's demo account: 460 days of entries, systems, plans and two weeks of
 * step-forward history, ending on `clock.today`. Pure, so the server can build it in one go.
 */
export function buildDemo(clock: DemoClock): Tables {
  const out: Tables = {};
  const ins = (t: TableName, row: any) => (out[t] ??= []).push(row as Row);
  const rand = rng(42);
  const { now, uuid } = clock;
  const base = () => ({ id: uuid(), createdAt: now, updatedAt: now, deletedAt: null });
  const end = clock.today;
  const start = addDays(end, -460);

  const metricDefs: Record<string, MetricDef> = {
    distance: { name: 'Running distance', aggregation: 'total', unit: 'mi', target: 15, period: 'week', direction: 'atLeast', defaultAmount: 3, step: 0.5 },
    runs: { name: 'Runs', aggregation: 'count', unit: 'runs', target: 3, period: 'week', direction: 'atLeast', defaultAmount: 1, step: 1 },
    longRuns: { name: 'Long runs', aggregation: 'count', unit: 'long runs', target: 1, period: 'week', direction: 'atLeast', defaultAmount: 1, step: 1 },
    strength: { name: 'Strength training', aggregation: 'count', unit: 'sessions', target: 2, period: 'week', direction: 'atLeast', defaultAmount: 1, step: 1 },
    sleep: { name: 'Sleep', aggregation: 'average', unit: 'h', target: 7.5, period: 'day', direction: 'atLeast', defaultAmount: 7, step: 0.25 },
    drinks: { name: 'Drinks', aggregation: 'total', unit: 'drinks', target: 3, period: 'week', direction: 'atMost', defaultAmount: 1, step: 1 },
    leo: { name: 'Quality time with Leo', aggregation: 'total', unit: 'h', target: 12, period: 'week', direction: 'atLeast', defaultAmount: 1, step: 0.5 },
    phoneFree: { name: 'Phone-free evenings', aggregation: 'count', unit: 'evenings', target: 4, period: 'week', direction: 'atLeast', defaultAmount: 1, step: 1 },
    words: { name: 'Words written', aggregation: 'total', unit: 'words', target: 2500, period: 'week', direction: 'atLeast', defaultAmount: 500, step: 50 },
    reading: { name: 'Reading', aggregation: 'total', unit: 'min', target: 120, period: 'week', direction: 'atLeast', defaultAmount: 20, step: 5 },
    saved: { name: 'Money saved', aggregation: 'total', unit: '$', target: 900, period: 'month', direction: 'atLeast', defaultAmount: 50, step: 10 },
    budget: { name: 'Budget check-ins', aggregation: 'count', unit: 'check-ins', target: 1, period: 'week', direction: 'atLeast', defaultAmount: 1, step: 1 },
    guitar: { name: 'Guitar practice', aggregation: 'total', unit: 'min', target: 120, period: 'week', direction: 'atLeast', defaultAmount: 20, step: 5 },
  };
  const mid: Record<string, string> = {};

  const ids: Record<string, string> = {};
  const identityDefs = [
    { key: 'runner', name: 'Runner', priority: 'core', marker: '🏃', accent: 'runner', description: 'I want running to be a steady part of my week, and to run a half marathon next spring.', links: [['distance', 4], ['runs', 2], ['longRuns', 2], ['strength', 1], ['sleep', 1], ['drinks', 1]] },
    { key: 'parent', name: 'Present parent', priority: 'core', marker: '🧸', accent: 'parent', description: 'Fully there for Leo, not half on my phone.', links: [['leo', 4], ['phoneFree', 2], ['sleep', 1], ['drinks', 1]] },
    { key: 'writer', name: 'Writer', priority: 'important', marker: '✍️', accent: 'writer', description: 'Write most days and finish the draft.', links: [['words', 4], ['reading', 2], ['sleep', 1]] },
    { key: 'financial', name: 'Financially steady', priority: 'important', marker: '💰', accent: 'financial', description: 'Spend on purpose and save every month.', links: [['saved', 4], ['budget', 2]] },
    { key: 'musician', name: 'Musician', priority: 'supporting', marker: '🎸', accent: 'musician', description: 'Keep playing, even a little.', links: [['guitar', 4]] },
  ] as const;

  const createdAt = clock.dayStart(start);
  for (const [k, def] of Object.entries(metricDefs)) {
    const row = { ...base(), createdAt, source: 'manual' as const, ...def };
    mid[k] = row.id;
    ins('metrics', row);
  }
  for (const d of identityDefs) {
    const id = uuid();
    ids[d.key] = id;
    ins('identities', { id, createdAt, updatedAt: now, deletedAt: null, name: d.name, description: d.description, priority: d.priority, marker: d.marker, accent: d.accent, archivedAt: null, restartedAt: null });
    ins('identity_priority_history', { ...base(), identityId: id, priority: d.priority, fromDate: start });
    for (const [m, w] of d.links) ins('identity_metrics', { ...base(), identityId: id, metricId: mid[m], weight: w });
  }

  const add = (m: string, day: string, value: number, hour = 7) => {
    const t = clock.dayStart(day) + hour * 3600_000 + Math.floor(rand() * 50) * 60_000;
    ins('entries', { ...base(), metricId: mid[m], value: Math.round(value * 10) / 10, loggedAt: t, source: 'manual', systemCompletionId: null });
  };

  const days = daysBetween(start, end);
  const total = days.length;
  let weekSleepGood = true;
  days.forEach((day, i) => {
    const p = i / total; // 0 → 1 over the period: Maya slowly improves
    const dow = parseDay(day).getDay();
    if (dow === 1) weekSleepGood = rand() < 0.55;

    // Sleep: daily, ~2 skipped nights a month
    if (rand() > 0.07) add('sleep', day, (weekSleepGood ? 7.4 : 6.6) + (rand() - 0.5) * 0.8, 6);

    // Running: Tue / Thu / Sat, mileage grows; better-slept weeks run longer
    const runDay = dow === 2 || dow === 4 || dow === 6;
    if (runDay && rand() < 0.72 + p * 0.22) {
      const longRun = dow === 6 && rand() < 0.8;
      const miles = (longRun ? 3.6 + p * 2.4 : 1.8 + p * 1.2) * (weekSleepGood ? 1.12 : 0.88) + rand() * 0.6;
      add('distance', day, miles, 18);
      add('runs', day, 1, 18);
      if (longRun) add('longRuns', day, 1, 18);
    }
    if ((dow === 1 || dow === 5) && rand() < 0.6 + p * 0.2) add('strength', day, 1, 7);
    if ((dow === 5 || dow === 6) && rand() < 0.6) add('drinks', day, 1 + Math.floor(rand() * 2), 20);

    // Parent
    if (rand() < 0.8) add('leo', day, 0.7 + rand() * 1.1 + (dow === 0 || dow === 6 ? 1.2 : 0), 17);
    if (rand() < 0.5 + p * 0.1) add('phoneFree', day, 1, 21);

    // Writer: steady around 2,100–2,400 words / wk
    if (rand() < 0.62) add('words', day, 350 + rand() * 300, 8);
    if (rand() < 0.5) add('reading', day, 15 + rand() * 25, 22);

    // Financial
    if (dow === 0 && rand() < 0.75) add('budget', day, 1, 19);
    if (parseDay(day).getDate() % 7 === 1) add('saved', day, 110 + rand() * 60 + p * 40, 12);

    // Musician: slipping lately
    if (rand() < 0.35 - (p > 0.9 ? 0.1 : 0)) add('guitar', day, 15 + rand() * 20, 20);
  });

  // Systems
  const sys = [
    { name: 'Run days', cue: 'Tue, Thu and Sat, after coffee', minimum: 'Run 10 minutes', frequency: 'weekly' as const, timesPerWeek: 3, steps: [['Lay out kit the night before', null], ['Five-minute warm-up walk', null], ['Run', 'runs'], ['Stretch for 10 minutes', null]], identities: ['runner'], days: [2, 4, 6], rate: 0.83 },
    { name: 'Strength circuit', cue: 'Monday and Friday, 7 AM', minimum: 'One circuit', frequency: 'weekly' as const, timesPerWeek: 2, steps: [['Mobility warm-up', null], ['Circuit × 3', 'strength']], identities: ['runner'], days: [1, 5], rate: 0.55 },
    { name: 'Wind-down', cue: 'When the 9:30 PM alarm goes off', minimum: 'Phone on the charger', frequency: 'daily' as const, timesPerWeek: 7, steps: [['Phone on the charger in the kitchen', 'phoneFree'], ['Read for 20 minutes', 'reading'], ['Lights out by 10:30', null]], identities: ['runner', 'parent', 'writer'], days: [0, 1, 2, 3, 4, 5, 6], rate: 0.6 },
  ];
  const sysIds: Record<string, string> = {};
  const doneDays = new Set<string>();
  for (const s of sys) {
    const sid = uuid();
    sysIds[s.name] = sid;
    ins('systems', { id: sid, createdAt, updatedAt: now, deletedAt: null, name: s.name, description: null, cue: s.cue, frequency: s.frequency, timesPerWeek: s.timesPerWeek, minimum: s.minimum });
    s.steps.forEach(([name, m], position) =>
      ins('system_steps', { ...base(), systemId: sid, name: name as string, position, metricId: m ? mid[m] : null }),
    );
    for (const k of s.identities) ins('system_identities', { ...base(), systemId: sid, identityId: ids[k] });
    for (const day of daysBetween(addDays(end, -60), addDays(end, -1))) {
      if (s.days.includes(parseDay(day).getDay()) && rand() < s.rate) {
        ins('system_completions', { ...base(), systemId: sid, date: day, level: rand() < 0.28 ? 'minimum' : 'full' });
        doneDays.add(`${sid}:${day}`);
      }
    }
  }

  // Plans: last week and this week of sessions on each system's usual days, plus a few intentions.
  const plan = (day: string, time: string | null, more: Partial<Plan>, position = 0) =>
    ins('plans', { ...base(), day, time, kind: 'system', systemId: null, identityId: null, title: null, metricId: null, amount: null, status: 'planned', entryId: null, position, ...more });
  const times: Record<string, string> = { 'Run days': '07:00', 'Strength circuit': '07:00', 'Wind-down': '21:30' };
  for (const day of daysBetween(addDays(weekStart(end), -7), addDays(weekStart(end), 6))) {
    for (const s of sys) {
      if (!s.days.includes(parseDay(day).getDay())) continue;
      const sid = sysIds[s.name];
      // A past session that didn't happen is sometimes a conscious "not today".
      const skipped = day < end && !doneDays.has(`${sid}:${day}`) && rand() < 0.4;
      plan(day, times[s.name], { kind: 'system', systemId: sid, status: skipped ? 'skipped' : 'planned' });
    }
  }
  const intention = (day: string, time: string | null, identity: string, title: string, status: 'planned' | 'done' = 'planned', metric?: { key: string; amount: number }) =>
    plan(day, time, { kind: 'intention', identityId: ids[identity], title, status, metricId: metric ? mid[metric.key] : null, amount: metric?.amount ?? null }, 1);
  intention(addDays(end, -6), null, 'financial', 'Review this month’s subscriptions', 'done');
  intention(addDays(end, -3), '18:00', 'parent', 'Bike ride with Leo', 'done');
  intention(addDays(end, -1), null, 'musician', 'Learn the bridge of “Blackbird”', 'done');
  intention(addDays(end, -1), '20:00', 'writer', 'Outline chapter 4');
  intention(end, '13:00', 'parent', 'Call mom after lunch');
  intention(end, null, 'writer', 'Draft the opening scene', 'planned', { key: 'words', amount: 500 });
  intention(addDays(end, 1), '17:30', 'parent', 'Pick Leo up and go to the park');

  // Step forward: the last two weeks of intentions and ratings, some broken down by identity,
  // with one slow day and one rest day; today just started.
  type DemoDay = [number, string, string | null, number | null, string | null, Record<string, number>?];
  const dayPlans: DemoDay[] = [
    [-13, 'Run before work, no snooze', 'runner', 7, 'Kit laid out the night before made it easy.', { runner: 8 }],
    [-12, 'Phone in the kitchen by 8', 'parent', 6, null, { parent: 6 }],
    [-11, 'Write 500 words before email', 'writer', 2, 'Opened Slack first. Notebook on the desk tomorrow.', { writer: 1 }],
    [-10, 'Long run and an early night', 'runner', 8, 'Felt strong on the hills.', { runner: 9, parent: 4 }],
    [-9, 'Park with Leo, no phone', 'parent', 7, null, { parent: 8 }],
    [-8, 'Budget check-in', 'financial', null, null],
    [-7, 'Get the week planned', null, 6, 'Planned all seven days in 15 minutes.'],
    [-6, 'Strength circuit at 7', 'runner', 5, null, { runner: 6 }],
    [-5, 'Finish the chapter 3 draft', 'writer', 9, 'Done by lunch!', { writer: 10 }],
    [-4, 'Run, then dinner with Leo', 'parent', 0, 'Work ran late. A rest day; moving the run to mornings.'],
    [-3, 'Bike ride with Leo', 'parent', 8, 'Best afternoon in weeks.', { parent: 9, runner: 5 }],
    [-2, 'Practise guitar 20 minutes', 'musician', 6, null, { musician: 7 }],
    [-1, 'Outline chapter 4', 'writer', null, null],
    [0, 'Call mom and write the opening scene', 'writer', null, null],
  ];
  for (const [offset, intention, who, steps, reflection, moved] of dayPlans) {
    const day = addDays(end, offset);
    const at = (hour: number) => clock.dayStart(day) + hour * 3600_000;
    ins('days', {
      ...base(),
      day,
      intention,
      focusIdentityId: who ? ids[who] : null,
      startedAt: at(7),
      steps,
      reflection,
      reviewedAt: steps !== null ? at(21) : null,
    });
    for (const [key, n] of Object.entries(moved ?? {})) ins('identity_steps', { ...base(), day, identityId: ids[key], steps: n });
  }
  // Today has trackers as targets: the Today card shows them filling in as Maya logs.
  [['words', 500], ['leo', 1]].forEach(([key, target], position) => ins('day_goals', { ...base(), day: end, metricId: mid[key], target, position }));

  return out;
}
