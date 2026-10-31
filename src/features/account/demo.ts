// The demo: a private anonymous account filled with Maya's sample data, straight into the app.
// Leaving deletes it; any left behind are removed after a week (convex/crons.ts).
import { create } from 'zustand';

import { deleteAccount } from '@/features/account/actions';
import { seedDemo } from '@/shared/db/seed';
import { useData } from '@/shared/store/data';

type SignIn = (provider: string, params?: Record<string, string>) => Promise<unknown>;
type SignOut = () => Promise<void>;

/** seeding: signed in and loading sample data; the root layout holds a loading screen meanwhile. */
export const useDemo = create<{ status: 'idle' | 'starting' | 'seeding' }>(() => ({ status: 'idle' }));

const SNAPSHOT_TIMEOUT_MS = 20_000;

/** Resolves once the signed-in snapshot has arrived (writes need it for their optimistic update). */
function snapshotReady(): Promise<void> {
  if (useData.getState().ready) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error('Timed out waiting for data'));
    }, SNAPSHOT_TIMEOUT_MS);
    const stop = useData.subscribe((s) => {
      if (!s.ready) return;
      clearTimeout(timer);
      stop();
      resolve();
    });
  });
}

export async function startDemo(signIn: SignIn) {
  if (useDemo.getState().status !== 'idle') return;
  // 'seeding' from the moment the session lands, so the app never shows an empty account first.
  useDemo.setState({ status: 'starting' });
  try {
    await signIn('anonymous');
    useDemo.setState({ status: 'seeding' });
    await snapshotReady();
    // One server transaction, which also names the account Maya and skips onboarding.
    await seedDemo();
  } finally {
    useDemo.setState({ status: 'idle' });
  }
}

/** Delete the demo and everything in it, then sign out. */
export async function leaveDemo(signOut: SignOut) {
  await deleteAccount();
  await signOut().catch(() => {});
}
