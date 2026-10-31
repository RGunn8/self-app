/// <reference types="jest" />
import { SERVER_TABLES, softDeleted, TABLE_NAMES } from '@/shared/db/schema';

describe('schema', () => {
  // The snapshot reads soft-deleted tables through by_user_deleted; the rest must be read whole.
  it('knows which tables are soft-deleted', () => {
    expect(TABLE_NAMES.filter((t) => !softDeleted(t)).sort()).toEqual(['entitlements', 'settings', 'usage']);
  });

  it('keeps billing tables server-only', () => {
    expect([...SERVER_TABLES].sort()).toEqual(['entitlements', 'usage']);
  });
});
