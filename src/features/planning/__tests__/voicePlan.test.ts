/// <reference types="jest" />
import { matchSystem, normalizeSpoken, readSpokenDay, splitSpoken } from '@/features/planning/voicePlan';

const systems = [
  { id: 'run', name: 'Morning run' },
  { id: 'read', name: 'Read before bed' },
  { id: 'guitar', name: 'Guitar practice' },
];

describe('normalizeSpoken', () => {
  it('turns spoken times and lengths into the short forms', () => {
    expect(normalizeSpoken('run at 7 a.m. for half an hour')).toBe('run at 7am for 30m');
    expect(normalizeSpoken('lunch at noon')).toBe('lunch at 12pm');
    expect(normalizeSpoken('report for two hours')).toBe('report for 2 hours');
    expect(normalizeSpoken('call at 3:30 PM')).toBe('call at 3:30pm');
  });
});

describe('splitSpoken', () => {
  it('splits at commas, then, and "and" between whole things', () => {
    expect(splitSpoken('I want to go for a run at 7am, then call mom and finish the report')).toEqual(['go for a run at 7am', 'call mom', 'finish the report']);
  });
  it('keeps "and" inside one thing', () => {
    expect(splitSpoken('call mom and dad')).toEqual(['call mom and dad']);
  });
  it('drops lead-ins', () => {
    expect(splitSpoken('Today I need to email Sam. Also I should read')).toEqual(['email Sam', 'read']);
  });
});

describe('matchSystem', () => {
  it('finds the system a piece names', () => {
    expect(matchSystem('Go for a run', systems)).toBe('run');
    expect(matchSystem('Reading', systems)).toBe('read');
    expect(matchSystem('Practice guitar', systems)).toBe('guitar');
  });
  it('is null when nothing or more than one fits', () => {
    expect(matchSystem('Call mom', systems)).toBeNull();
  });
});

describe('readSpokenDay', () => {
  it('reads each piece with its time, length and system', () => {
    const items = readSpokenDay('go for a run at 7 a.m. for 30 minutes, then finish the report for two hours, and call mom at 6 p.m.', [], systems, '2026-11-12');
    expect(items.map(({ title, time, mins, systemId }) => ({ title, time, mins, systemId }))).toEqual([
      { title: 'Go for a run', time: '07:00', mins: 30, systemId: 'run' },
      { title: 'Finish the report', time: null, mins: 120, systemId: null },
      { title: 'Call mom', time: '18:00', mins: null, systemId: null },
    ]);
  });
});
