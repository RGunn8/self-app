import { authTables } from '@convex-dev/auth/server';
import { defineSchema } from 'convex/server';

import { revenuecatEvents } from '../src/features/billing/model';
import { tables } from '../src/shared/db/schema';

export default defineSchema({ ...authTables, ...tables, revenuecat_events: revenuecatEvents });
