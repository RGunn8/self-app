// Demo data for the signed-in account. The rows are built and written by the server in one
// mutation (convex/demo.ts), so the app sees a single snapshot update instead of dozens.
import { api } from '@convex/_generated/api';

import { DATA_TABLES } from '@/shared/db/backup';
import { convex, replaceTables } from '@/shared/db/client';
import { today } from '@/shared/lib/dates';

/** Erase every data table (settings stay). */
export const clearAll = () => replaceTables(DATA_TABLES, {});

/** Fill an empty account with Maya's demo. Pass `replace` to erase what's there first (dev tools). */
export async function seedDemo({ replace = false } = {}) {
  if (replace) await clearAll();
  // The server works in UTC; the offset puts entries on the person's own days.
  await convex().mutation(api.demo.seed, { today: today(), utcOffsetMinutes: new Date().getTimezoneOffset() });
}
