import { describe, expect, it } from 'vitest';
import {
  computeHabitStats,
  isHabitScheduledOnDate,
} from '../src/lib/streaks';
import type { Completion, Habit } from '../src/types/habitat';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: 'Test Habit',
    icon: 'sun',
    color: '#008080',
    category: 'General',
    description: '',
    type: 'boolean',
    isQuit: false,
    target: 1,
    unit: '',
    frequency: { kind: 'daily' },
    startDate: '2026-12-01',
    reminderTimes: [],
    graceDaysPerWeek: 0,
    sortOrder: 0,
    archived: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeCompletion(
  habitId: string,
  date: string,
  status: Completion['status'] = 'completed'
): Completion {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    status,
    value: status === 'completed' ? 1 : 0,
    updatedAt: 1000,
  };
}

describe('streak engine', () => {
  it('keeps yesterday streak alive if today is not logged yet, and breaks if missed', () => {
    const habit = makeHabit({ startDate: '2026-12-01' });
    const completions: Record<string, Completion> = {
      'h1_2026-12-01': makeCompletion('h1', '2026-12-01'),
      'h1_2026-12-02': makeCompletion('h1', '2026-12-02'),
      'h1_2026-12-03': makeCompletion('h1', '2026-12-03'),
      'h1_2026-12-04': makeCompletion('h1', '2026-12-04'),
    };

    const stats = computeHabitStats(habit, completions, '2026-12-05');
    expect(stats.currentStreak).toBe(4);
    expect(stats.longestStreak).toBe(4);

    // Explicitly marking today as missed resets current streak while preserving longestStreak
    completions['h1_2026-12-05'] = makeCompletion('h1', '2026-12-05', 'missed');
    const afterMiss = computeHabitStats(habit, completions, '2026-12-05');
    expect(afterMiss.currentStreak).toBe(0);
    expect(afterMiss.longestStreak).toBe(4);
  });

  it('preserves streak on skipped days without inflating count', () => {
    const habit = makeHabit({ startDate: '2026-12-01' });
    const completions: Record<string, Completion> = {
      'h1_2026-12-01': makeCompletion('h1', '2026-12-01'),
      'h1_2026-12-02': makeCompletion('h1', '2026-12-02', 'skipped'),
      'h1_2026-12-03': makeCompletion('h1', '2026-12-03'),
    };
    const stats = computeHabitStats(habit, completions, '2026-12-03');
    expect(stats.currentStreak).toBe(2);
    expect(stats.totalCompletions).toBe(2);
  });

  it('handles specific weekdays without breaking on off-days', () => {
    // Mon (1), Wed (3), Fri (5)
    // 2026-11-30 is Mon, Dec 2 is Wed, Dec 4 is Fri, Dec 5 is Sat
    const habit = makeHabit({
      startDate: '2026-11-30',
      frequency: { kind: 'weekdays', weekdays: [1, 3, 5] },
    });
    expect(isHabitScheduledOnDate(habit, '2026-11-30')).toBe(true);
    expect(isHabitScheduledOnDate(habit, '2026-12-01')).toBe(false);

    const completions: Record<string, Completion> = {
      'h1_2026-11-30': makeCompletion('h1', '2026-11-30'),
      'h1_2026-12-02': makeCompletion('h1', '2026-12-02'),
      'h1_2026-12-04': makeCompletion('h1', '2026-12-04'),
    };
    const stats = computeHabitStats(habit, completions, '2026-12-05');
    expect(stats.currentStreak).toBe(3);
    expect(stats.scheduledCount).toBe(3);
    expect(stats.completionRate).toBe(100);
  });

  it('handles every_n_days schedule accurately', () => {
    const habit = makeHabit({
      startDate: '2026-12-01',
      frequency: { kind: 'every_n_days', intervalDays: 3 },
    });
    expect(isHabitScheduledOnDate(habit, '2026-12-01')).toBe(true);
    expect(isHabitScheduledOnDate(habit, '2026-12-02')).toBe(false);
    expect(isHabitScheduledOnDate(habit, '2026-12-04')).toBe(true);

    const completions: Record<string, Completion> = {
      'h1_2026-12-01': makeCompletion('h1', '2026-12-01'),
      'h1_2026-12-04': makeCompletion('h1', '2026-12-04'),
    };
    const stats = computeHabitStats(habit, completions, '2026-12-05');
    expect(stats.currentStreak).toBe(2);
  });

  it('handles monthly schedule accurately', () => {
    const habit = makeHabit({
      startDate: '2026-11-01',
      frequency: { kind: 'monthly', monthDays: [1, 15] },
    });
    expect(isHabitScheduledOnDate(habit, '2026-11-01')).toBe(true);
    expect(isHabitScheduledOnDate(habit, '2026-11-15')).toBe(true);
    expect(isHabitScheduledOnDate(habit, '2026-11-16')).toBe(false);

    const completions: Record<string, Completion> = {
      'h1_2026-11-01': makeCompletion('h1', '2026-11-01'),
      'h1_2026-11-15': makeCompletion('h1', '2026-11-15'),
      'h1_2026-12-01': makeCompletion('h1', '2026-12-01'),
    };
    const stats = computeHabitStats(habit, completions, '2026-12-05');
    expect(stats.currentStreak).toBe(3);
  });

  it('handles x_per_week weekly streaks accurately', () => {
    const habit = makeHabit({
      startDate: '2026-11-23', // Monday
      frequency: { kind: 'x_per_week', targetPerWeek: 2 },
    });
    const completions: Record<string, Completion> = {
      // Week 1 (Nov 23): 2 completions -> met
      'h1_2026-11-23': makeCompletion('h1', '2026-11-23'),
      'h1_2026-11-25': makeCompletion('h1', '2026-11-25'),
      // Week 2 (Nov 30): 1 completion so far (today is Sat Dec 5, week still open)
      'h1_2026-12-01': makeCompletion('h1', '2026-12-01'),
    };

    const inProgress = computeHabitStats(habit, completions, '2026-12-05', 1);
    expect(inProgress.streakUnit).toBe('weeks');
    expect(inProgress.currentStreak).toBe(1);

    // Completing 2nd in current week bumps streak to 2 weeks
    completions['h1_2026-12-05'] = makeCompletion('h1', '2026-12-05');
    const met = computeHabitStats(habit, completions, '2026-12-05', 1);
    expect(met.currentStreak).toBe(2);
  });

  it('applies weekly grace days without breaking streak until exceeded', () => {
    const habit = makeHabit({
      startDate: '2026-11-30', // Monday
      graceDaysPerWeek: 1,
    });
    const completions: Record<string, Completion> = {
      'h1_2026-11-30': makeCompletion('h1', '2026-11-30'),
      // Dec 1 unlogged -> consumes 1 grace day
      'h1_2026-12-02': makeCompletion('h1', '2026-12-02'),
      'h1_2026-12-03': makeCompletion('h1', '2026-12-03'),
    };

    const stats = computeHabitStats(habit, completions, '2026-12-03', 1);
    expect(stats.currentStreak).toBe(3);
    expect(stats.graceUsedThisWeek).toBe(1);

    // Missing a 2nd day in same week (Dec 4) resets streak by Dec 5
    const broken = computeHabitStats(habit, completions, '2026-12-05', 1);
    expect(broken.currentStreak).toBe(0);
    expect(broken.longestStreak).toBe(3);
  });
});
