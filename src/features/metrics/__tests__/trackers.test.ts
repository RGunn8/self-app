/// <reference types="jest" />
import type { EntryPoint, MetricDef } from '@/features/metrics/domain';
import { lastSevenDays, parseLog, trackerKind, trackerStatus, weekAndLast } from '@/features/metrics/trackers';

const def = (id: string, name: string, unit: string, target: number, aggregation: MetricDef['aggregation'] = 'total', period: MetricDef['period'] = 'week'): MetricDef => ({
  id,
  name,
  unit,
  target,
  aggregation,
  period,
  direction: 'atLeast',
});
const running = def('run', 'Running', 'mi', 15);
const words = def('words', 'Words written', 'words', 2500);
const leo = def('leo', 'Time with Leo', 'min', 645);
const saved = def('save', 'Saved', '$', 100);
const winddown = def('wind', 'Wind-down by 9:30', 'days', 7, 'count');
const guitar = def('guitar', 'Guitar', 'min', 120);
const all = [running, words, leo, saved, winddown, guitar];

describe('trackerKind', () => {
  it('reads the kind from what the tracker stores', () => {
    expect(trackerKind(running)).toBe('number');
    expect(trackerKind(leo)).toBe('time');
    expect(trackerKind(saved)).toBe('money');
    expect(trackerKind(winddown)).toBe('yesno');
  });
});

describe('trackerStatus', () => {
  // Fri Nov 13 2026; the week started Mon Nov 9.
  const t = '2026-11-13';
  const pts: EntryPoint[] = [
    { metricId: 'run', value: 4.5, day: '2026-11-10' },
    { metricId: 'run', value: 3, day: '2026-11-13' },
    { metricId: 'run', value: 6, day: '2026-11-08' },
    { metricId: 'leo', value: 180, day: '2026-11-11' },
    { metricId: 'leo', value: 45, day: '2026-11-13' },
    { metricId: 'wind', value: 1, day: '2026-11-09' },
    { metricId: 'wind', value: 1, day: '2026-11-10' },
  ];
  it('says the week so far against the aim, and what was logged today', () => {
    expect(trackerStatus(running, pts, t)).toMatchObject({ line: '7.5 / 15 mi', todayLine: '3 mi today', loggedToday: true });
    expect(trackerStatus(leo, pts, t)).toMatchObject({ line: '3h 45m / 10h 45m', todayLine: '45m today' });
    expect(trackerStatus(winddown, pts, t)).toMatchObject({ line: '2 of 7 days', todayLine: 'Nothing yet today', loggedToday: false });
    expect(trackerStatus(words, pts, t).todayLine).toBe('Nothing yet today');
  });
  it('compares this week with last, and lists the last seven days', () => {
    expect(weekAndLast(running, pts, t)).toEqual({ now: 7.5, last: 6 });
    expect(lastSevenDays(running, pts, t).map((d) => d.value)).toEqual([0, 6, 0, 4.5, 0, 0, 3]);
  });
});

describe('parseLog', () => {
  const read = (s: string) => parseLog(s, all);
  it('logs past tense with an amount onto the tracker with that unit', () => {
    expect(read('ran 3 miles')).toEqual({ metricId: 'run', value: 3, label: '+3 mi' });
    expect(read('wrote 400 words this morning')).toEqual({ metricId: 'words', value: 400, label: '+400 words' });
    expect(read('saved $50')).toEqual({ metricId: 'save', value: 50, label: '+$50' });
  });
  it('turns hours into minutes for time trackers, using the name to choose', () => {
    expect(read('spent 2 hours with Leo')).toEqual({ metricId: 'leo', value: 120, label: '+2h' });
    expect(read('practiced guitar for half an hour')).toEqual({ metricId: 'guitar', value: 30, label: '+30m' });
  });
  it('marks a yes/no tracker done by name', () => {
    expect(read('did my wind-down')).toEqual({ metricId: 'wind', value: 1, label: 'Done' });
  });
  it('leaves tasks and plans alone', () => {
    expect(read('call mom 20m')).toBeNull();
    expect(read('run 3 miles tomorrow')).toBeNull();
    expect(read('ran 3 miles tomorrow')).toBeNull();
  });
  it('is null when two time trackers fit equally', () => {
    expect(read('spent 30 minutes')).toBeNull();
  });
});
