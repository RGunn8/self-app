import { defineTable } from 'convex/server';
import { type GenericValidator, v, type VObject } from 'convex/values';

/** `T | null`. Fields are always present; absence is spelled null, as it was in SQLite. */
export const nullable = <T extends GenericValidator>(x: T) => v.union(x, v.null());

// Every synced table carries id (a client-made uuid) + createdAt/updatedAt/deletedAt (epoch ms).
// The uuid, not Convex's _id, is what rows reference, so writes can name a row before the server has it.
export const base = {
  id: v.string(),
  createdAt: v.number(),
  updatedAt: v.number(),
  deletedAt: nullable(v.number()),
};

type Fields = VObject<any, any, 'required'>;

/**
 * The stored row: the app's fields plus the owner. userId is stamped and checked by the server
 * (convex/sync.ts) and never sent to or from the app, so it isn't part of the row types.
 */
const owned = (fields: Fields) => v.object({ ...fields.fields, userId: v.id('users') });

/** A soft-deleted table, read per person: by uuid, and live rows through by_user_deleted. */
export const syncedTable = (fields: Fields) =>
  defineTable(owned(fields)).index('by_user_uuid', ['userId', 'id']).index('by_user_deleted', ['userId', 'deletedAt']);

/** A per-person table that's never deleted from (settings). */
export const userTable = (fields: Fields) => defineTable(owned(fields)).index('by_user_uuid', ['userId', 'id']);
