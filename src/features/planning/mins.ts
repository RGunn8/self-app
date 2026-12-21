/** The estimates offered for a system's session, in minutes. */
export const ESTIMATES = [5, 10, 15, 30, 45, 60, 90, 120] as const;

/** 45 → "45m", 60 → "1h", 90 → "1h 30m". */
export function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
