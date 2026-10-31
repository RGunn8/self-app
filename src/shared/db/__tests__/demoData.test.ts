/// <reference types="jest" />
import { buildDemo } from '@/shared/db/demoData';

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
