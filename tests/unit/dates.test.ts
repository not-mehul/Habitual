import { describe, expect, it } from 'vitest';
import { addDays, addWeeks, daysBetween, isoWeek, weekStart, weekday, dateRange, isDate } from '../../src/domain/dates';

describe('dates', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
  });

  it('is immune to daylight saving: every day is one day', () => {
    // Europe and the US change clocks in late March and early November.
    expect(dateRange('2026-03-27', '2026-04-02')).toHaveLength(7);
    expect(dateRange('2026-10-30', '2026-11-03')).toHaveLength(5);
  });

  it('finds ISO weeks, including the ones that cross a year', () => {
    expect(isoWeek('2026-11-30')).toBe('2026-W49'); // a Monday
    expect(isoWeek('2026-11-29')).toBe('2026-W48'); // the Sunday before
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
    expect(isoWeek('2025-12-29')).toBe('2026-W01');
    expect(weekStart('2026-W49')).toBe('2026-11-30');
    expect(addWeeks('2026-W52', 2)).toBe('2027-W01');
    expect(weekday('2026-11-29')).toBe(0);
  });

  it('checks dates', () => {
    expect(isDate('2026-02-29')).toBe(false);
    expect(isDate('2028-02-29')).toBe(true);
    expect(isDate('nope')).toBe(false);
  });
});
