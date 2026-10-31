// Round numbers worth noticing: the 100th run, 500 miles in total. Only for trackers that add up
// (counts and totals of "at least" goals); averages and limits don't have milestones.
import { type EntryPoint, formatAmount, type MetricDef } from '@/features/metrics/domain';

export interface Milestone {
  metricId: string;
  /** The round number crossed. */
  amount: number;
  /** The day it was crossed. */
  day: string;
  text: string;
}

const STEPS = [1, 2.5, 5];
/** 10, 25, 50, 100, 250, 500, 1,000, 2,500 … */
function roundNumbers(max: number): number[] {
  const out: number[] = [];
  for (let scale = 10; scale <= max; scale *= 10) for (const s of STEPS) if (s * scale <= max) out.push(s * scale);
  return out;
}

/** Every milestone reached, newest first. Points must belong to `metrics`; any order. */
export function milestones(metrics: MetricDef[], pointsOf: (metricId: string) => EntryPoint[]): Milestone[] {
  const out: Milestone[] = [];
  for (const m of metrics) {
    if (m.direction !== 'atLeast' || (m.aggregation !== 'count' && m.aggregation !== 'total')) continue;
    const points = [...pointsOf(m.id)].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    let sum = 0;
    let next = 0;
    const total = points.reduce((s, p) => s + (m.aggregation === 'count' ? 1 : p.value), 0);
    const marks = roundNumbers(total);
    for (const p of points) {
      sum += m.aggregation === 'count' ? 1 : p.value;
      while (next < marks.length && sum >= marks[next]) {
        const amount = marks[next++];
        out.push({ metricId: m.id, amount, day: p.day, text: m.aggregation === 'count' ? `${amount.toLocaleString('en-US')} ${m.unit}` : `${formatAmount(amount, m.unit)} in total` });
      }
    }
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.amount - a.amount));
}
