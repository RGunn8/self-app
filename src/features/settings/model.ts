import { type Infer, v } from 'convex/values';

import { nullable, userTable } from '@/shared/db/columns';

export const settingsFields = v.object({
  id: v.string(), // always 'me'
  onboardedAt: nullable(v.number()),
  userName: nullable(v.string()),
  distanceUnit: v.union(v.literal('mi'), v.literal('km')),
  checkinEnabled: v.boolean(),
  checkinDay: v.number(), // 0 = Sunday
  checkinTime: v.string(), // HH:mm
  scoreDisplay: v.union(v.literal('badge'), v.literal('bar'), v.literal('hidden')),
  appearance: v.union(v.literal('system'), v.literal('light'), v.literal('dark')),
  /** Opt-in: notify at the times you planned. */
  planReminders: v.boolean(),
  /** Planning is optional. Off hides Today, plan prompts and reminders; plans are kept. */
  planningEnabled: v.boolean(),
  /** How many plans make a full day. Past it, Today suggests leaving room; it never blocks. */
  dayPlanLimit: v.number(),
  /** A gentle daily read on how you're doing. Optional. */
  dayScoreEnabled: v.boolean(),
  /** Unused since Today became the home tab; kept so existing rows still match the schema. */
  startTab: v.union(v.literal('identities'), v.literal('today')),
  // Added after launch, so optional: rows written before them lack the field (defaults fill in on read).
  /** Today's win trackers lock at this time (HH:mm) so the target can't move late in the day. Null: never. */
  planLockTime: v.optional(nullable(v.string())),
  /** Opt-in: an encouraging evening notification when the week is going badly. */
  toughWeekNudges: v.optional(v.boolean()),
  updatedAt: v.number(),
});

// One row per person, never deleted.
export const settings = userTable(settingsFields);

export type Settings = Infer<typeof settingsFields>;

export const DEFAULT_SETTINGS: Settings = {
  id: 'me',
  onboardedAt: null,
  userName: null,
  distanceUnit: 'mi',
  checkinEnabled: false,
  checkinDay: 0,
  checkinTime: '18:00',
  scoreDisplay: 'badge',
  appearance: 'system',
  planReminders: false,
  planningEnabled: true,
  dayPlanLimit: 6,
  dayScoreEnabled: false,
  startTab: 'identities',
  planLockTime: '12:00',
  toughWeekNudges: false,
  updatedAt: 0,
};
