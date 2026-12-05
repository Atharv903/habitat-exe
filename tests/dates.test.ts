import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  getEffectiveDate,
  getWeekStart,
} from '../src/lib/dates';

describe('dates utilities', () => {
  it('handles rollover hour so late-night check-ins count for previous day', () => {
    const at359am = new Date(2026, 11, 6, 3, 59, 0);
    expect(getEffectiveDate(at359am, 4)).toBe('2026-12-05');

    const at400am = new Date(2026, 11, 6, 4, 0, 0);
    expect(getEffectiveDate(at400am, 4)).toBe('2026-12-06');

    const at0000 = new Date(2026, 11, 6, 0, 0, 0);
    expect(getEffectiveDate(at0000, 0)).toBe('2026-12-06');
  });

  it('adds and diffs days accurately across month boundaries and DST', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    // Spring forward / fall back range in US timezones
    expect(diffDays('2026-03-07', '2026-03-10')).toBe(3);
    expect(diffDays('2026-11-01', '2026-11-03')).toBe(2);
  });

  it('calculates week start for Sunday and Monday starts', () => {
    // 2026-12-05 is a Saturday
    expect(getWeekStart('2026-12-05', 1)).toBe('2026-11-30');
    expect(getWeekStart('2026-12-05', 0)).toBe('2026-11-29');
  });
});
