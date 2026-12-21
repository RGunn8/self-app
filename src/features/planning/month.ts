// The month calendar's pure parts: the grid of days and how full each day reads.
import { addDays, monthEnd, monthStart, parseDay } from '@/shared/lib/dates';

/** The month as Monday-first weeks; days outside the month are null. */
export function monthGrid(key: string): (string | null)[][] {
  const first = monthStart(key);
  const last = monthEnd(key);
  const lead = (parseDay(first).getDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** How full a day is: 0 is free, 1 to 4 are quarters of its hours, 'over' is past them. */
export type Heat = 0 | 1 | 2 | 3 | 4 | 'over';

export function heatOf(mins: number, capMins: number): Heat {
  if (mins <= 0) return 0;
  if (capMins <= 0 || mins > capMins) return 'over';
  return Math.min(4, Math.ceil((mins / capMins) * 4)) as 1 | 2 | 3 | 4;
}

/** "62h" or "1h 30m" for a month header. */
export function hoursLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}
