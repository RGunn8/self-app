// Pause, resume and restart, shared by the identity actions sheet and the edit screen; and starting a new one.
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { canAddIdentity } from '@/features/billing/domain';
import { isProNow, openPaywall } from '@/features/billing/views';
import type { Identity, Pause } from '@/features/identities/model';
import { identitiesRepo, pausesRepo } from '@/features/identities/repo';
import { toast } from '@/shared/components/toast';
import { fmt, today } from '@/shared/lib/dates';
import { useData } from '@/shared/store/data';

/** Start creating an identity, or show Self Pro when a free account already has three (archived ones count, as on the server). */
export function createIdentity() {
  if (canAddIdentity(useData.getState().identities.length, isProNow())) router.push('/identity/create');
  else openPaywall('identities');
}

export function resumeIdentity(identity: Identity, pause: Pause) {
  pausesRepo.resume(pause.id, pause.startDate);
  toast(`${identity.name} resumed`);
}

/** Fresh start from today. Nothing is deleted, and it can be undone. */
export function confirmRestart(identity: Identity, onDone?: () => void) {
  Alert.alert(
    `Restart ${identity.name}?`,
    'Alignment, votes and your getting-started path count from today. Your history stays in charts and the calendar, and you can undo this.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restart',
        onPress: () => {
          const previous = identity.restartedAt;
          identitiesRepo.restart(identity.id, today());
          onDone?.();
          toast(`${identity.name} starts fresh today`, { label: 'Undo', onPress: () => identitiesRepo.restart(identity.id, previous) });
        },
      },
    ],
  );
}

export function undoRestart(identity: Identity) {
  const was = identity.restartedAt;
  identitiesRepo.restart(identity.id, null);
  toast(`Restart undone. ${identity.name} counts all its history again`, { label: 'Undo', onPress: () => identitiesRepo.restart(identity.id, was) });
}

/**
 * Delete with a way out: archiving keeps everything, and a delete can be undone from the toast.
 * Metrics shared with other identities keep their history either way.
 */
export function confirmDelete(identity: Identity, onDone?: () => void) {
  Alert.alert(
    `Delete ${identity.name}?`,
    'This removes the identity and its links to metrics and systems. Metrics used by other identities stay, with their history. Archiving hides it instead and keeps everything.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive instead',
        onPress: () => {
          identitiesRepo.archive(identity.id, true);
          onDone?.();
          toast(`${identity.name} archived. Find it in Settings`, { label: 'Undo', onPress: () => identitiesRepo.archive(identity.id, false) });
        },
      },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const at = identitiesRepo.remove(identity.id);
          onDone?.();
          toast(`${identity.name} deleted`, { label: 'Undo', onPress: () => identitiesRepo.restore(identity.id, at) });
        },
      },
    ],
  );
}

export const restartedLabel = (identity: Identity) => (identity.restartedAt ? `Restarted ${fmt.short(identity.restartedAt)}` : null);
