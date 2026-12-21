// The demo: a private anonymous account filled with Maya's sample data, straight into the app.
// Leaving deletes it; any left behind are removed after a week (convex/crons.ts).
import { create } from 'zustand';

import { deleteAccount } from '@/features/account/actions';
import { seedDemo } from '@/shared/db/seed';
import { type Snapshot, useData } from '@/shared/store/data';

type SignIn = (provider: string, params?: Record<string, string>) => Promise<unknown>;
type SignOut = () => Promise<void>;

/** starting: signing in to a new demo; the root layout holds a loading screen until Maya's data is shown. */
export const useDemo = create<{ status: 'idle' | 'starting' }>(() => ({ status: 'idle' }));

const WAIT_MS = 20_000;

/** Resolves once the snapshot store passes `test`. */
function storeWhere(test: (s: Snapshot) => boolean): Promise<void> {
  if (test(useData.getState())) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error('Timed out waiting for data'));
    }, WAIT_MS);
    const stop = useData.subscribe((s) => {
      if (!test(s)) return;
      clearTimeout(timer);
      stop();
      resolve();
    });
  });
}

/**
 * Sign in to a new demo account and show Maya's data. The app builds the same rows the server
 * writes and shows them at once (the seed's optimistic update); the server takes a couple of
 * seconds to commit them in the background. If that write fails, the demo is left and
 * `onFailed` says so.
 */
export async function startDemo(signIn: SignIn, signOut: SignOut, onFailed: () => void) {
  if (useDemo.getState().status !== 'idle') return;
  // From before the session lands, so the app never shows an empty account first.
  useDemo.setState({ status: 'starting' });
  try {
    await signIn('anonymous');
    // The first (empty) snapshot means the connection carries the new session; a write sent
    // before then would arrive signed out. Writes after the seed queue behind it, so none can
    // reach the server before Maya's rows exist.
    await storeWhere((s) => s.ready);
    seedDemo({ demo: true }).catch((e) => {
      console.error('Demo seed failed', e);
      onFailed();
      signOut().catch(() => {});
    });
    await storeWhere((s) => s.identities.length > 0);
  } finally {
    useDemo.setState({ status: 'idle' });
  }
}

/** Delete the demo and everything in it, then sign out. */
export async function leaveDemo(signOut: SignOut) {
  await deleteAccount();
  await signOut().catch(() => {});
}
