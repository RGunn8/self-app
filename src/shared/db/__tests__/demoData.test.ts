/// <reference types="jest" />
import { buildDemo, demoClock, seededUuid } from '@/shared/db/demoData';

let n = 0;
const demo = buildDemo({ today: '2026-10-31', dayStart: (d) => Date.parse(`${d}T00:00:00Z`), now: 0, uuid: () => `id${n++}` });
const count = (t: keyof typeof demo) => demo[t]?.length ?? 0;

describe('buildDemo', () => {
  it('fits in one Convex transaction', () => {
    const total = Object.values(demo).reduce((s, rows) => s + (rows?.length ?? 0), 0);
    // Convex allows 16,000 document writes per mutation; keep well clear of it.
    expect(total).toBeLessThan(12_000);
  });

  it('has Maya’s identities, a year of entries and two weeks of days', () => {
    expect(count('identities')).toBe(5);
    expect(count('entries')).toBeGreaterThan(1000);
    expect(count('days')).toBe(14);
    expect(demo.days!.at(-1)).toMatchObject({ day: '2026-10-31' });
  });
});

// The app shows the demo before the server has written it, so both must build the very same rows.
describe('demo steps', () => {
  it('rates days 0 to 10 and breaks them down by real identities', () => {
    const ids = new Set(demo.identities!.map((r) => r.id));
    expect(demo.days!.every((r) => r.steps === null || (Number.isInteger(r.steps) && (r.steps as number) >= 0 && (r.steps as number) <= 10))).toBe(true);
    expect(demo.days!.some((r) => r.steps === 0)).toBe(true);
    expect(demo.identity_steps!.length).toBeGreaterThan(0);
    expect(demo.identity_steps!.every((r) => ids.has(r.identityId as string))).toBe(true);
    expect(demo.days!.some((r) => 'result' in r)).toBe(false);
  });
});

describe('demoClock', () => {
  const args = { today: '2026-10-31', utcOffsetMinutes: 300, now: 1_793_000_000_000, seed: 'a-seed-from-the-app' };

  it('builds identical rows from the same arguments', () => {
    expect(buildDemo(demoClock(args))).toEqual(buildDemo(demoClock(args)));
  });

  it('gives every row its own id, and a different seed different ids', () => {
    const ids = Object.values(buildDemo(demoClock(args))).flatMap((rows) => rows!.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(seededUuid('other-seed')()).not.toBe(seededUuid(args.seed)());
    expect(seededUuid(args.seed)()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
