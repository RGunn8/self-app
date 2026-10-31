/// <reference types="jest" />
import { cleanIdentitySuggestions, cleanSuggestions, type RawIdentitySuggestions, type RawSuggestions } from '@/features/identities/suggestions';

type Raw = RawSuggestions['suggestions'][number];
const s = (over: Partial<Raw> = {}): Raw => ({
  name: 'Runs',
  why: 'Each run is a vote.',
  aggregation: 'count',
  unit: 'runs',
  target: 3,
  period: 'week',
  direction: 'atLeast',
  defaultAmount: 1,
  step: 1,
  importance: 'high',
  ...over,
});

describe('cleanSuggestions', () => {
  it('maps importance to weight and keeps the tracker as given', () => {
    const [t] = cleanSuggestions({ suggestions: [s()] }, []);
    expect(t).toMatchObject({ name: 'Runs', weight: 4, target: 3, period: 'week', source: 'manual', defaultAmount: 1, step: 1 });
  });

  it('drops duplicates of each other and of existing trackers, ignoring case', () => {
    const out = cleanSuggestions({ suggestions: [s(), s({ name: 'runs ' }), s({ name: 'Sleep' }), s({ name: 'Words' })] }, ['sleep']);
    expect(out.map((t) => t.name)).toEqual(['Runs', 'Words']);
  });

  it('repairs numbers a tracker can’t work with', () => {
    const [t] = cleanSuggestions({ suggestions: [s({ aggregation: 'total', unit: 'mi', target: -5, defaultAmount: 0, step: Number.NaN })] }, []);
    expect(t).toMatchObject({ target: 1, defaultAmount: 1, step: 1 });
  });

  it('counts always log one at a time', () => {
    const [t] = cleanSuggestions({ suggestions: [s({ defaultAmount: 7, step: 3 })] }, []);
    expect(t).toMatchObject({ defaultAmount: 1, step: 1 });
  });

  it('keeps at most five and trims long labels', () => {
    const many = Array.from({ length: 8 }, (_, i) => s({ name: `Tracker ${i} ${'x'.repeat(60)}` }));
    const out = cleanSuggestions({ suggestions: many }, []);
    expect(out).toHaveLength(5);
    expect(out[0].name.length).toBeLessThanOrEqual(40);
  });
});

describe('cleanIdentitySuggestions', () => {
  type RawIdentity = RawIdentitySuggestions['identities'][number];
  const who = (name: string, over: Partial<RawIdentity> = {}): RawIdentity => ({
    name,
    marker: '🏃',
    accent: 'runner',
    priority: 'core',
    description: `Being a ${name}.`,
    trackers: [s({ name: `${name} sessions` })],
    ...over,
  });

  it('keeps distinct identities with distinct colours', () => {
    const out = cleanIdentitySuggestions({ identities: [who('Runner'), who('Writer'), who('runner ')] });
    expect(out.map((i) => i.name)).toEqual(['Runner', 'Writer']);
    expect(new Set(out.map((i) => i.accent)).size).toBe(2);
  });

  it('caps identities, trackers each, and core priorities', () => {
    const many = Array.from({ length: 6 }, (_, i) => who(`Id ${i}`, { trackers: Array.from({ length: 7 }, (_, j) => s({ name: `T${i}-${j}` })) }));
    const out = cleanIdentitySuggestions({ identities: many });
    expect(out).toHaveLength(4);
    expect(out.every((i) => i.trackers.length === 4)).toBe(true);
    expect(out.map((i) => i.priority)).toEqual(['core', 'core', 'important', 'important']);
  });

  it('replaces a marker that isn’t an emoji', () => {
    const [a, b] = cleanIdentitySuggestions({ identities: [who('Runner', { marker: 'run' }), who('Writer', { marker: '✍️' })] });
    expect([a.marker, b.marker]).toEqual(['🌱', '✍️']);
  });

  it('shares a tracker named the same under two identities', () => {
    const sleep = s({ name: 'Sleep', aggregation: 'average', unit: 'h', target: 7.5, period: 'day' });
    const [runner, parent] = cleanIdentitySuggestions({
      identities: [who('Runner', { trackers: [s(), sleep] }), who('Parent', { trackers: [s({ name: 'Time with kids' }), { ...sleep, name: 'sleep', target: 8 }] })],
    });
    expect(runner.trackers[1]).toBe(parent.trackers[1]);
    expect(parent.trackers[1]).toMatchObject({ name: 'Sleep', target: 7.5 });
  });
});
