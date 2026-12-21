/// <reference types="jest" />
import { heatOf, hoursLabel, monthGrid } from '@/features/planning/month';

describe('monthGrid', () => {
  it('starts on Monday and pads both ends', () => {
    // November 2026 starts on a Sunday and has 30 days.
    const weeks = monthGrid('2026-11-12');
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-11-01']);
    expect(weeks.flat().filter(Boolean)).toHaveLength(30);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[weeks.length - 1][0]).toBe('2026-11-30');
  });
});

describe('heatOf', () => {
  it('steps by quarters of the day and marks over', () => {
    expect(heatOf(0, 300)).toBe(0);
    expect(heatOf(30, 300)).toBe(1);
    expect(heatOf(150, 300)).toBe(2);
    expect(heatOf(200, 300)).toBe(3);
    expect(heatOf(300, 300)).toBe(4);
    expect(heatOf(301, 300)).toBe('over');
  });
});

describe('hoursLabel', () => {
  it('reads as hours and minutes', () => {
    expect(hoursLabel(3720)).toBe('62h');
    expect(hoursLabel(90)).toBe('1h 30m');
    expect(hoursLabel(45)).toBe('45m');
  });
});
