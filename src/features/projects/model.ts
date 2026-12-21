/**
 * A project: something with a finish line, reached in wins. Its tasks are ordinary tasks that
 * point at it; a date is optional, and so is the identity it serves.
 *
 * Projects are kept on this device for now (see store.ts), not synced with the account.
 */
export interface Project {
  id: string;
  name: string;
  /** The identity it serves, or null. */
  identityId: string | null;
  /** YYYY-MM-DD to finish by, or null for no date. */
  due: string | null;
  /** Epoch ms it was marked finished; null while it's open. */
  doneAt: number | null;
  createdAt: number;
  updatedAt: number;
}
