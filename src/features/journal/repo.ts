// All journal writes. Local for now (store.ts); the calls are what an API-backed version keeps.
import { randomUUID } from 'expo-crypto';

import type { JournalEntry } from '@/features/journal/model';
import { setEntries } from '@/features/journal/store';

const patch = (id: string, set: (e: JournalEntry) => Partial<JournalEntry>) =>
  setEntries((all) => all.map((e) => (e.id === id ? { ...e, ...set(e), updatedAt: Date.now() } : e)));

export const journalRepo = {
  /** A new note, tagged with any identities. */
  add(body: string, identityIds: string[] = [], loggedAt = Date.now()) {
    const now = Date.now();
    const entry: JournalEntry = { id: randomUUID(), body: body.trim(), loggedAt, identityIds: [...new Set(identityIds)], taskId: null, createdAt: now, updatedAt: now };
    setEntries((all) => [...all, entry]);
    return entry.id;
  },
  /** Tag or untag a note with an identity. */
  toggleIdentity(id: string, identityId: string) {
    patch(id, (e) => ({ identityIds: e.identityIds.includes(identityId) ? e.identityIds.filter((x) => x !== identityId) : [...e.identityIds, identityId] }));
  },
  /** Remember the task a note became (null to offer it again). */
  setTask(id: string, taskId: string | null) {
    patch(id, () => ({ taskId }));
  },
  /** Delete a note. Returns it, so an undo can put it back. */
  remove(id: string): JournalEntry | undefined {
    let gone: JournalEntry | undefined;
    setEntries((all) =>
      all.filter((e) => {
        if (e.id === id) gone = e;
        return e.id !== id;
      }),
    );
    return gone;
  },
  restore(entry: JournalEntry) {
    setEntries((all) => (all.some((e) => e.id === entry.id) ? all : [...all, entry]));
  },
  /** Sample notes for trying the journal out, tagged with whichever of these identities exist. Only when it's empty. */
  seedSamples(identities: { id: string; name: string }[], now = Date.now()) {
    const who = (name: string) => identities.filter((i) => i.name.toLowerCase().includes(name)).map((i) => i.id);
    const hour = 3_600_000;
    const samples: [number, string, string[]][] = [
      [70, 'Leo asked for one more chapter and I said yes. Phone stayed in the kitchen the whole evening.', who('parent')],
      [49, 'Legs heavy for the first mile, then it clicked. Easy pace is still a pace.', who('runner')],
      [27, 'The chapter 4 outline is closer than I thought. The middle needs a scene from her point of view.', who('writer')],
      [20, 'Played the bridge of “Blackbird” slowly, four times through. It’s starting to sit under my fingers.', who('musician')],
      [3, 'Woke up before the alarm. Kit by the door again, which keeps working.', who('runner')],
      [1, 'Email editor about chapter 3 tomorrow 15m', who('writer')],
    ];
    setEntries((all) =>
      all.length
        ? all
        : samples.map(([hoursAgo, body, identityIds]) => ({ id: randomUUID(), body, loggedAt: now - hoursAgo * hour, identityIds, taskId: null, createdAt: now, updatedAt: now })),
    );
  },
};
