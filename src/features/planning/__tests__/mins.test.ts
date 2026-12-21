/// <reference types="jest" />
import { formatMins } from '@/features/planning/mins';

describe('formatMins', () => {
  it('reads minutes and hours', () => {
    expect([5, 45, 60, 90, 125].map(formatMins)).toEqual(['5m', '45m', '1h', '1h 30m', '2h 5m']);
  });
});
