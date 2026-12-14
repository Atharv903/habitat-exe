import {
  addDays,
  diffDays,
  getDayOfMonth,
  getWeekday,
  getWeekStart,
} from './dates';
import type { Completion, Habit, MoodTag, SkipReason } from '../types/habitat';

export interface HabitStreakStats {
  currentStreak: number;
  longestStreak: number;
  streakUnit: 'days' | 'weeks';
  totalCompletions: number;
  scheduledCount: number;
  completionRate: number; // 0 - 100
  graceUsedThisWeek: number;
  /** Exponentially smoothed Habit Strength Score (0 - 100, Loop algorithm) */
  habitStrength: number;
  /** Cumulative logged output volume across all non-deleted completions */
  totalVolume: number;
  /** True when yesterday was missed (not skipped/paused) and today is scheduled & open */
  neverMissTwiceDue: boolean;
}

const EMA_ALPHA = 0.052;
const EMA_BETA = 0.052;

function isPausedOnDate(habit: Habit, dateStr: string): boolean {
  return Boolean(habit.pausedUntil && dateStr < habit.pausedUntil);
}

/**
 * Exponential Moving Average Habit Strength Score (0-100), modeled on Loop Habit Tracker:
 * completions build strength asymmetrically, skips preserve momentum, misses decay gradually.
 */
export function computeHabitStrength(
  habit: Habit,
  completions: Record<string, Completion>,
  todayStr: string
): number {
  const endBound =
    habit.endDate && habit.endDate < todayStr ? habit.endDate : todayStr;
  if (endBound < habit.startDate) return 0;

  const totalDays = diffDays(habit.startDate, endBound);
  let score = 0;

  for (let i = 0; i <= totalDays; i++) {
    const d = addDays(habit.startDate, i);
    const comp = completions[`${habit.id}_${d}`];
    if (comp?.deletedAt) continue;

    if (comp?.status === 'completed') {
      const mult =
        comp.effortTier === 'mini'
          ? 0.75
          : comp.effortTier === 'elite'
            ? 1.15
            : 1.0;
      const gain = Math.min(0.08, EMA_ALPHA * mult);
      score += gain * (1 - score);
      continue;
    }

    if (comp?.status === 'partial') {
      const ratio = Math.max(
        0.15,
        Math.min(0.9, (comp.value || 0) / Math.max(1, habit.target))
      );
      score += EMA_ALPHA * ratio * (1 - score);
      continue;
    }

    const scheduled = isHabitScheduledOnDate(habit, d);
    if (!scheduled || comp?.status === 'skipped' || isPausedOnDate(habit, d)) {
      continue;
    }

    if (d === todayStr && comp?.status !== 'missed') {
      continue;
    }

    score = Math.max(0, score - EMA_BETA * score);
  }

  return Math.max(0, Math.min(100, Math.round(score * 100)));
}

function computeTotalVolume(
  habitId: string,
  completions: Record<string, Completion>
): number {
  let vol = 0;
  for (const c of Object.values(completions)) {
    if (c.habitId !== habitId || c.deletedAt) continue;
    if (c.status === 'completed' || c.status === 'partial') {
      vol += Number.isFinite(c.value) ? Math.max(0, c.value) : 0;
    }
  }
  return Math.round(vol * 100) / 100;
}

function isNeverMissTwiceDue(
  habit: Habit,
  completions: Record<string, Completion>,
  todayStr: string
): boolean {
  if (
    habit.archived ||
    habit.trashedAt ||
    habit.deletedAt ||
    !isHabitScheduledOnDate(habit, todayStr) ||
    isPausedOnDate(habit, todayStr)
  ) {
    return false;
  }
  const todayComp = completions[`${habit.id}_${todayStr}`];
  if (
    todayComp &&
    !todayComp.deletedAt &&
    (todayComp.status === 'completed' || todayComp.status === 'skipped')
  ) {
    return false;
  }

  // Look back to most recent scheduled day within last 4 days (ignoring skipped/paused)
  for (let back = 1; back <= 4; back++) {
    const prevDate = addDays(todayStr, -back);
    if (prevDate < habit.startDate) return false;
    if (!isHabitScheduledOnDate(habit, prevDate)) continue;
    if (isPausedOnDate(habit, prevDate)) return false;
    const prevComp = completions[`${habit.id}_${prevDate}`];
    if (prevComp && !prevComp.deletedAt) {
      if (prevComp.status === 'completed' || prevComp.status === 'skipped') {
        return false;
      }
      if (prevComp.status === 'missed' || prevComp.status === 'partial') {
        return true;
      }
    }
    return true;
  }
  return false;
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
      habitStrength: 0,
      totalVolume: 0,
      neverMissTwiceDue: false,
    };
  }

  const habitStrength = computeHabitStrength(habit, completions, todayStr);
  const totalVolume = computeTotalVolume(habit.id, completions);
  const neverMissTwiceDue = isNeverMissTwiceDue(habit, completions, todayStr);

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
      habitStrength,
      totalVolume,
      neverMissTwiceDue,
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
    habitStrength,
    totalVolume,
    neverMissTwiceDue,
  };
}

export interface MoodCorrelationReport {
  moodCounts: { mood: MoodTag; completed: number; total: number }[];
  skipReasons: { reason: SkipReason; count: number }[];
}

const MOOD_LIST: MoodTag[] = ['calm', 'focused', 'good', 'tired', 'anxious'];
const SKIP_REASON_LIST: SkipReason[] = [
  'tired',
  'busy',
  'rest',
  'forgot',
  'travel',
  'sick',
];

export function computeMoodCorrelations(
  habits: Habit[],
  completions: Record<string, Completion>,
  todayStr: string,
  daysBack = 30
): MoodCorrelationReport {
  const activeIds = new Set(
    habits.filter((h) => !h.archived && !h.trashedAt && !h.deletedAt).map((h) => h.id)
  );
  const startStr = addDays(todayStr, -(daysBack - 1));
  const moodMap = new Map<MoodTag, { completed: number; total: number }>(
    MOOD_LIST.map((m) => [m, { completed: 0, total: 0 }])
  );
  const skipMap = new Map<SkipReason, number>(
    SKIP_REASON_LIST.map((r) => [r, 0])
  );

  for (const c of Object.values(completions)) {
    if (c.deletedAt || !activeIds.has(c.habitId)) continue;
    if (c.date < startStr || c.date > todayStr) continue;
    if (c.mood && moodMap.has(c.mood)) {
      const bucket = moodMap.get(c.mood)!;
      bucket.total += 1;
      if (c.status === 'completed') bucket.completed += 1;
    }
    if (c.status === 'skipped' && c.skipReason && skipMap.has(c.skipReason)) {
      skipMap.set(c.skipReason, (skipMap.get(c.skipReason) ?? 0) + 1);
    }
  }

  return {
    moodCounts: MOOD_LIST.map((mood) => ({
      mood,
      ...(moodMap.get(mood) ?? { completed: 0, total: 0 }),
    })).filter((m) => m.total > 0),
    skipReasons: Array.from(skipMap.entries())
      .map(([reason, count]) => ({ reason, count }))
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count),
  };
}

export interface WeeklyTrendPoint {
  weekStart: string;
  scheduled: number;
  completed: number;
  rate: number;
}

export function computeRollingWeeklyTrend(
  habits: Habit[],
  completions: Record<string, Completion>,
  todayStr: string,
  weeks = 12,
  weekStartsOn: 0 | 1 = 1
): WeeklyTrendPoint[] {
  const active = habits.filter((h) => !h.archived && !h.trashedAt && !h.deletedAt);
  const currentWeekStart = getWeekStart(todayStr, weekStartsOn);
  const points: WeeklyTrendPoint[] = [];

  for (let w = weeks - 1; w >= 0; w--) {
    const ws = addDays(currentWeekStart, -w * 7);
    let scheduled = 0;
    let completed = 0;
    for (let d = 0; d < 7; d++) {
      const dateStr = addDays(ws, d);
      if (dateStr > todayStr) continue;
      for (const h of active) {
        if (isHabitScheduledOnDate(h, dateStr)) {
          scheduled += 1;
          if (completions[`${h.id}_${dateStr}`]?.status === 'completed') {
            completed += 1;
          }
        }
      }
    }
    points.push({
      weekStart: ws,
      scheduled,
      completed,
      rate: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
    });
  }
  return points;
}
