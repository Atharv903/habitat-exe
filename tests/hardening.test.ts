import { describe, expect, it } from 'vitest';
import { getEffectiveDate } from '../src/lib/dates';
import { computeHabitStats, isHabitScheduledOnDate } from '../src/lib/streaks';
import { parseQuickAdd } from '../src/lib/quickAddParser';
import { parseBackupPayload } from '../src/shared/validation/schemas';
import type { Completion, Habit } from '../src/types/habitat';

const BASE_HABIT: Habit = {
  id: 'h-hard-1',
  name: 'Read 20 pages',
  icon: 'book',
  color: '#1f6e8c',
  category: 'Mind',
  description: '',
  type: 'boolean',
  isQuit: false,
  target: 1,
  unit: 'session',
  frequency: { kind: 'daily' },
  startDate: '2026-12-01',
  reminderTimes: [],
  graceDaysPerWeek: 1,
  sortOrder: 0,
  archived: false,
  createdAt: 1000,
  updatedAt: 1000,
};

describe('phase 7 hardening matrix', () => {
  it('keeps local date key stable across rollover boundary', () => {
    const beforeRollover = new Date(2026, 11, 12, 3, 55, 0);
    const afterRollover = new Date(2026, 11, 12, 4, 5, 0);
    expect(getEffectiveDate(beforeRollover, 4)).toBe('2026-12-11');
    expect(getEffectiveDate(afterRollover, 4)).toBe('2026-12-12');
  });

  it('respects startDate/endDate scheduling bounds and grace days', () => {
    const bounded: Habit = { ...BASE_HABIT, endDate: '2026-12-10' };
    expect(isHabitScheduledOnDate(bounded, '2026-11-30')).toBe(false);
    expect(isHabitScheduledOnDate(bounded, '2026-12-05')).toBe(true);
    expect(isHabitScheduledOnDate(bounded, '2026-12-11')).toBe(false);

    const completions: Record<string, Completion> = {
      'h-hard-1_2026-12-09': {
        id: 'h-hard-1_2026-12-09',
        habitId: 'h-hard-1',
        date: '2026-12-09',
        status: 'completed',
        value: 1,
        updatedAt: 2000,
      },
      'h-hard-1_2026-12-11': {
        id: 'h-hard-1_2026-12-11',
        habitId: 'h-hard-1',
        date: '2026-12-11',
        status: 'completed',
        value: 1,
        updatedAt: 3000,
      },
    };
    const recent: Habit = { ...BASE_HABIT, startDate: '2026-12-09' };
    const stats = computeHabitStats(recent, completions, '2026-12-11', 1);
    expect(stats.currentStreak).toBe(2);
    expect(stats.graceUsedThisWeek).toBe(1);
    expect(stats.totalCompletions).toBe(2);
  });

  it('parses natural language quick-add inputs accurately', () => {
    const water = parseQuickAdd('water 8 glasses');
    expect(water.type).toBe('count');
    expect(water.target).toBe(8);

    const run = parseQuickAdd('run mon wed fri 7am');
    expect(run.frequency.kind).toBe('weekdays');
    expect(run.frequency.weekdays).toEqual([1, 3, 5]);
    expect(run.reminderTimes).toEqual(['07:00']);

    const quit = parseQuickAdd('no sugar every day');
    expect(quit.isQuit).toBe(true);
    expect(quit.frequency.kind).toBe('daily');
  });

  it('rejects malformed backup JSON and validates compliant backups', () => {
    const bad = parseBackupPayload('{"habits": [{"id": ""}]}');
    expect(bad.ok).toBe(false);

    const good = parseBackupPayload(
      JSON.stringify({
        habits: [BASE_HABIT],
        completions: [],
      })
    );
    expect(good.ok).toBe(true);
  });
});
