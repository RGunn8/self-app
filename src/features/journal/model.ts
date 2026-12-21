/**
 * A note in the journal: a thought jotted down, kept under the time it was written and tagged with
 * any identities it's about. A note that read like a task and was turned into one remembers which,
 * so it isn't offered twice.
 *
 * Journal notes are kept on this device for now (see store.ts), not synced with the account.
 */
export interface JournalEntry {
  id: string;
  body: string;
  /** Epoch ms. */
  loggedAt: number;
  identityIds: string[];
  taskId: string | null;
  createdAt: number;
  updatedAt: number;
}
