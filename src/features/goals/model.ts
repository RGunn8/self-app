/**
 * A goal: an outcome by a date, measured either by a number that moves (miles, dollars, words) or
 * by milestones reached. Tasks can point at it as wins toward it.
 *
 * Goals are kept on this device for now (see store.ts), not synced with the account.
 */
export interface Milestone {
  id: string;
  label: string;
  /** YYYY-MM-DD to reach it by, or null for no date. */
  due: string | null;
  /** Epoch ms it was reached; null while it's ahead. */
  doneAt: number | null;
}

/** A logged value on a day, for goals measured by a number. One per day; a later one replaces it. */
export interface CheckIn {
  day: string;
  value: number;
}

export interface Goal {
  id: string;
  title: string;
  /** The identity it serves, or null. */
  identityId: string | null;
  /** YYYY-MM-DD to reach it by, or null for no date. */
  due: string | null;
  why: string | null;
  measure: 'number' | 'milestones';
  /** For a number: what's being counted ("Longest run"), where it started, where it's going, and its unit. */
  counting: string | null;
  start: number;
  target: number;
  unit: string;
  milestones: Milestone[];
  checkIns: CheckIn[];
  /** The day it was set, which the even pace is counted from. */
  startDay: string;
  /** Epoch ms it was marked reached; null while it's open. */
  doneAt: number | null;
  createdAt: number;
  updatedAt: number;
}
