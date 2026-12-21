/**
 * A task: one thing to do, with an optional time estimate. It sits on a day, or on no day at all
 * ("Someday") until it's given one. Unlike a plan it doesn't expire: an unfinished task is offered
 * again the next morning. It can serve any number of identities, or none.
 *
 * Tasks are kept on this device for now (see store.ts), not synced with the account.
 */
export interface Task {
  id: string;
  title: string;
  /** The estimate in minutes, or null when none was given. */
  mins: number | null;
  /** YYYY-MM-DD, or null for Someday. */
  day: string | null;
  /** HH:mm, or null for anytime. */
  time: string | null;
  identityIds: string[];
  /** The project it's a win toward, or null. */
  projectId: string | null;
  /** The goal it's a win toward, or null. */
  goalId: string | null;
  link: string | null;
  status: 'open' | 'done';
  /** Epoch ms it was finished. */
  doneAt: number | null;
  /** Order within a day's anytime tasks and within Someday. */
  position: number;
  createdAt: number;
  updatedAt: number;
}
