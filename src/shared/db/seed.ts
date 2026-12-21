// Demo data. The server builds and writes the rows in one transaction (convex/demo.ts); the app
// builds the same rows from the same clock and seed (src/shared/db/demoData.ts) and shows them
// at once, instead of waiting for the write to commit and ~2,500 rows to come back.
import { api } from '@convex/_generated/api';
import { randomUUID } from 'expo-crypto';

import { grantedEntitlement } from '@/features/billing/domain';
import { DEFAULT_SETTINGS } from '@/features/settings/model';
import { DATA_TABLES } from '@/shared/db/backup';
import { convex, replaceTables } from '@/shared/db/client';
import { buildDemo, demoClock, type DemoArgs, demoSettings } from '@/shared/db/demoData';
import type { Row, Tables } from '@/shared/db/ops';
import { today } from '@/shared/lib/dates';

/** Erase every data table (settings stay). */
export const clearAll = () => replaceTables(DATA_TABLES, {});

/** This phone's day, offset and clock, and a fresh seed. The server works in UTC; the offset puts entries on the person's own days. */
export const newDemoArgs = (): DemoArgs => ({ today: today(), utcOffsetMinutes: new Date().getTimezoneOffset(), now: Date.now(), seed: randomUUID() });

/**
 * The whole snapshot the server will hold once it has seeded from `args`. Settings are laid over
 * `current`'s when there are some; a demo account counts as Pro (as convex/sync.ts reports it).
 */
export function demoSnapshot(args: DemoArgs, { current, demo }: { current?: Tables | null; demo: boolean }): Tables {
  const settings = current?.settings?.length ? current.settings : [DEFAULT_SETTINGS as unknown as Row];
  return {
    ...buildDemo(demoClock(args)),
    settings: settings.map((r) => ({ ...r, ...demoSettings(args.now) })),
    entitlements: demo ? [grantedEntitlement('DEMO') as unknown as Row] : (current?.entitlements ?? []),
  };
}

/**
 * Fill the signed-in account with Maya's demo. It's on screen at once (the optimistic update),
 * while the server takes a couple of seconds to commit ~2,500 rows. Pass `replace` to erase what's
 * there first (dev tools), and `demo` for a demo account, which the server counts as Pro.
 */
export async function seedDemo({ replace = false, demo = false } = {}) {
  if (replace) await clearAll();
  const args = newDemoArgs();
  await convex().mutation(api.demo.seed, args, {
    optimisticUpdate: (store) => {
      store.setQuery(api.sync.snapshot, {}, demoSnapshot(args, { current: store.getQuery(api.sync.snapshot, {}), demo }));
    },
  });
}
