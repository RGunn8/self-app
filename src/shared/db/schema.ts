// Every table, by its Convex name. Each feature owns its tables in its own model.ts;
// convex/schema.ts builds the deployment's schema from this.
import { entitlementFields, entitlements, usage, usageFields } from '@/features/billing/model';
import { dayFields, dayGoalFields, dayGoals, days, identityStepFields, identitySteps } from '@/features/days/model';
import { identities, identityFields, identityPriorityHistory, identityPriorityHistoryFields, pauseFields, pauses } from '@/features/identities/model';
import { entries, entryFields } from '@/features/logging/model';
import { identityMetricFields, identityMetrics, metricFields, metrics } from '@/features/metrics/model';
import { planFields, plans } from '@/features/planning/model';
import { settings, settingsFields } from '@/features/settings/model';
import { systemCompletionFields, systemCompletions, systemFields, systemIdentities, systemIdentityFields, systems, systemStepFields, systemSteps } from '@/features/systems/model';

export const tables = {
  identities,
  identity_priority_history: identityPriorityHistory,
  pauses,
  metrics,
  identity_metrics: identityMetrics,
  entries,
  systems,
  system_steps: systemSteps,
  system_identities: systemIdentities,
  system_completions: systemCompletions,
  plans,
  days,
  day_goals: dayGoals,
  identity_steps: identitySteps,
  settings,
  entitlements,
  usage,
};

/** Each table's row validator, for filling and checking rows that arrive from outside (backups). */
export const fields = {
  identities: identityFields,
  identity_priority_history: identityPriorityHistoryFields,
  pauses: pauseFields,
  metrics: metricFields,
  identity_metrics: identityMetricFields,
  entries: entryFields,
  systems: systemFields,
  system_steps: systemStepFields,
  system_identities: systemIdentityFields,
  system_completions: systemCompletionFields,
  plans: planFields,
  days: dayFields,
  day_goals: dayGoalFields,
  identity_steps: identityStepFields,
  settings: settingsFields,
  entitlements: entitlementFields,
  usage: usageFields,
};

export type TableName = keyof typeof tables;

/** Tables whose rows are soft-deleted (they carry deletedAt and the by_user_deleted index). */
export const softDeleted = (t: TableName) => 'deletedAt' in fields[t].fields;

/** Written only by the server (billing, usage counters); the app's ops may never touch them. */
export const SERVER_TABLES: readonly TableName[] = ['entitlements', 'usage'];
export const TABLE_NAMES = Object.keys(tables) as TableName[];
export const isTableName = (t: string): t is TableName => t in tables;
