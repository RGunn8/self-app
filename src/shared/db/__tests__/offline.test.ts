/// <reference types="jest" />
import {
  cachedSnapshot,
  cacheSnapshot,
  clearOffline,
  enqueue,
  flushSnapshot,
  pendingBatches,
  setOfflineOwner,
  settle,
  userIdOfToken,
} from '@/shared/db/offline';
import { applyOps, type Op, type Row } from '@/shared/db/ops';

jest.mock('expo-sqlite/kv-store', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (k: string) => store.get(k) ?? null,
      setItemSync: (k: string, v: string) => void store.set(k, v),
      removeItemSync: (k: string) => store.delete(k),
      getAllKeysSync: () => [...store.keys()],
    },
  };
});

const row = (id: string, name = id): Row => ({ id, name, createdAt: 0, updatedAt: 0, deletedAt: null });
const insert = (id: string): Op => ({ op: 'insert', table: 'identities', row: row(id) });

beforeEach(() => {
  setOfflineOwner('alice');
  clearOffline();
});

describe('applyOps', () => {
  it('applies an insert once, however often the batch is replayed', () => {
    const ops: Op[] = [insert('a'), { op: 'patch', table: 'identities', id: 'a', set: { name: 'Runner' } }];
    const once = applyOps({ identities: [] }, ops);
    const twice = applyOps(once, ops);
    expect(twice.identities).toEqual([{ ...row('a'), name: 'Runner' }]);
  });

  it('keeps later edits when an earlier insert is replayed over them', () => {
    const edited = applyOps({ identities: [] }, [insert('a'), { op: 'patch', table: 'identities', id: 'a', set: { name: 'Writer' } }]);
    expect(applyOps(edited, [insert('a')]).identities).toEqual([{ ...row('a'), name: 'Writer' }]);
  });
});

describe('outbox', () => {
  it('keeps batches in order until the server answers for each', () => {
    const a = enqueue([insert('a')]);
    const b = enqueue([insert('b')]);
    expect(pendingBatches().map((x) => x.id)).toEqual([a.id, b.id]);
    settle(a.id);
    expect(pendingBatches()).toEqual([b]);
    settle(b.id);
    expect(pendingBatches()).toEqual([]);
  });

  it('belongs to one account', () => {
    enqueue([insert('a')]);
    setOfflineOwner('bob');
    expect(pendingBatches()).toEqual([]);
    setOfflineOwner(null);
    expect(pendingBatches()).toEqual([]);
  });
});

describe('snapshot cache', () => {
  it('is written on flush, per account, and cleared on sign-out', () => {
    cacheSnapshot({ identities: [row('a')] });
    expect(cachedSnapshot()).toBeNull(); // coalesced until flushed
    flushSnapshot();
    expect(cachedSnapshot()).toEqual({ identities: [row('a')] });
    setOfflineOwner('bob');
    expect(cachedSnapshot()).toBeNull();
    setOfflineOwner('alice');
    clearOffline();
    expect(cachedSnapshot()).toBeNull();
  });
});

describe('userIdOfToken', () => {
  const jwt = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, '')}.s`;

  it('reads the user id from the session token', () => {
    expect(userIdOfToken(jwt({ sub: 'user123|session9' }))).toBe('user123');
  });

  it('is null without a usable token', () => {
    expect(userIdOfToken(null)).toBeNull();
    expect(userIdOfToken('not-a-jwt')).toBeNull();
  });
});
