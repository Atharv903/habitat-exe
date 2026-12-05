import {
  addDays,
  diffDays,
  getDayOfMonth,
  getWeekday,
  getWeekStart,
} from './dates';
import type { Completion, Habit } from '../types/habitat';

export interface HabitStreakStats {
  currentStreak: number;
  longestStreak: number;
  streakUnit: 'days' | 'weeks';
  totalCompletions: number;
  scheduledCount: number;
  completionRate: number; // 0 - 100
  graceUsedThisWeek: number;
}

export function isHabitActiveOnDate(habit: Habit, dateStr: string): boolean {
  if (dateStr < habit.startDate) return false;
  if (habit.endDate && dateStr > habit.endDate) return false;
  return true;
}

/**
 * Determines whether a habit is scheduled for `dateStr`.
 * For `x_per_week`, any active day is eligible to be logged toward the weekly quota.
 */
export function isHabitScheduledOnDate(habit: Habit, dateStr: string): boolean {
  if (!isHabitActiveOnDate(habit, dateStr)) return false;

  const freq = habit.frequency;
  switch (freq.kind) {
    case 'daily':
    case 'x_per_week':
      return true;
    case 'weekdays': {
      const days = freq.weekdays ?? [];
      return days.includes(getWeekday(dateStr));
    }
    case 'every_n_days': {
      const n = Math.max(1, freq.intervalDays ?? 2);
      const delta = diffDays(habit.startDate, dateStr);
      return delta >= 0 && delta % n === 0;
    }
    case 'monthly': {
      const monthDays = freq.monthDays ?? [1];
      return monthDays.includes(getDayOfMonth(dateStr));
    }
  }
}

function getCompletion(
  completions: Record<string, Completion>,
  habitId: string,
  dateStr: string
): Completion | undefined {
  return completions[`${habitId}_${dateStr}`];
}

/**
 * Computes current streak, longest streak, completion rate, and weekly grace usage.
 */
export function computeHabitStats(
  habit: Habit,
  completions: Record<string, Completion>,
  todayStr: string,
  weekStartsOn: 0 | 1 = 1
): HabitStreakStats {
  const endBound =
    habit.endDate && habit.endDate < todayStr ? habit.endDate : todayStr;

  if (endBound < habit.startDate) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      streakUnit: habit.frequency.kind === 'x_per_week' ? 'weeks' : 'days',
      totalCompletions: 0,
      scheduledCount: 0,
      completionRate: 0,
      graceUsedThisWeek: 0,
    };
  }

  // Weekly quota mode (`x_per_week`)
  if (habit.frequency.kind === 'x_per_week') {
    const targetPerWeek = Math.max(1, habit.frequency.targetPerWeek ?? 3);
    const totalDays = diffDays(habit.startDate, endBound);
    const weekBuckets = new Map<
      string,
      { completed: number; missed: number; skipped: number }
    >();

    let totalCompletions = 0;
    for (let i = 0; i <= totalDays; i++) {
      const d = addDays(habit.startDate, i);
      const wk = getWeekStart(d, weekStartsOn);
      if (!weekBuckets.has(wk)) {
        weekBuckets.set(wk, { completed: 0, missed: 0, skipped: 0 });
      }
      const c = getCompletion(completions, habit.id, d);
      if (c?.status === 'completed') {
        weekBuckets.get(wk)!.completed += 1;
        totalCompletions += 1;
      } else if (c?.status === 'skipped') {
        weekBuckets.get(wk)!.skipped += 1;
      } else if (c?.status === 'missed') {
        weekBuckets.get(wk)!.missed += 1;
      }
    }

    const weeks = Array.from(weekBuckets.keys()).sort();
    const currentWeekKey = getWeekStart(todayStr, weekStartsOn);

    let running = 0;
    let longest = 0;
    let prevActiveStreak = 0;

    for (let idx = 0; idx < weeks.length; idx++) {
      const wk = weeks[idx];
      const bucket = weekBuckets.get(wk)!;
      const isCurrentWeekInProgress = wk === currentWeekKey && todayStr >= wk;
      const effectiveTarget = Math.max(1, targetPerWeek - bucket.skipped);
      const met = bucket.completed >= effectiveTarget;

      if (isCurrentWeekInProgress) {
        if (met) {
          running += 1;
          longest = Math.max(longest, running);
        }
        // If current week is still in progress and not yet met, keep prior weeks intact
        prevActiveStreak = running;
      } else {
        if (met) {
          running += 1;
          longest = Math.max(longest, running);
        } else {
          running = 0;
        }
        prevActiveStreak = running;
      }
    }

    const totalWeeks = Math.max(1, weeks.length);
    const expectedTotal = totalWeeks * targetPerWeek;

    return {
      currentStreak: prevActiveStreak,
      longestStreak: longest,
      streakUnit: 'weeks',
      totalCompletions,
      scheduledCount: expectedTotal,
      completionRate: Math.min(
        100,
        Math.round((totalCompletions / expectedTotal) * 100)
      ),
      graceUsedThisWeek: 0,
    };
  }

  // Scheduled day-based modes: daily, weekdays, every_n_days, monthly
  const totalDays = diffDays(habit.startDate, endBound);
  const graceAllowed = Math.max(0, habit.graceDaysPerWeek ?? 0);
  const graceByWeek = new Map<string, number>();

  let running = 0;
  let longest = 0;
  let totalCompletions = 0;
  let scheduledCount = 0;

  for (let i = 0; i <= totalDays; i++) {
    const d = addDays(habit.startDate, i);
    const comp = getCompletion(completions, habit.id, d);
    const scheduled = isHabitScheduledOnDate(habit, d);

    if (scheduled) {
      scheduledCount += 1;
    }

    if (comp?.status === 'completed') {
      totalCompletions += 1;
      running += 1;
      longest = Math.max(longest, running);
      continue;
    }

    if (!scheduled) {
      // Off-schedule day never breaks streak; partial/skip does nothing
      continue;
    }

    if (comp?.status === 'skipped') {
      // Skipped scheduled day preserves streak without incrementing
      continue;
    }

    if (d === todayStr) {
      // Today is still open unless explicitly marked missed
      if (comp?.status === 'missed') {
        running = 0;
      }
      continue;
    }

    if (comp?.status === 'missed') {
      running = 0;
      continue;
    }

    // Past unlogged scheduled day: apply weekly grace day if available
    const wk = getWeekStart(d, weekStartsOn);
    const used = graceByWeek.get(wk) ?? 0;
    if (used < graceAllowed) {
      graceByWeek.set(wk, used + 1);
      continue;
    }

    running = 0;
  }

  const currentWeekKey = getWeekStart(todayStr, weekStartsOn);
  const graceUsedThisWeek = graceByWeek.get(currentWeekKey) ?? 0;
  const completionRate =
    scheduledCount > 0
      ? Math.min(100, Math.round((totalCompletions / scheduledCount) * 100))
      : 0;

  return {
    currentStreak: running,
    longestStreak: longest,
    streakUnit: 'days',
    totalCompletions,
    scheduledCount,
    completionRate,
    graceUsedThisWeek,
  };
}
