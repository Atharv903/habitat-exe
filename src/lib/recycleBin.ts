import type { Habit } from '../types/habitat';

export const RECYCLE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export function isTrashedHabit(habit: Habit): boolean {
  return Boolean(habit.trashedAt);
}

export function daysLeftInBin(habit: Habit, now = Date.now()): number {
  if (!habit.trashedAt) return 30;
  const elapsed = Math.max(0, now - habit.trashedAt);
  const remainingMs = Math.max(0, RECYCLE_RETENTION_MS - elapsed);
  return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
}

export function moveHabitToBin(habit: Habit, now = Date.now()): Habit {
  return {
    ...habit,
    trashedAt: now,
    archived: true,
    updatedAt: now,
  };
}

export function restoreHabitFromBin(habit: Habit, now = Date.now()): Habit {
  const { trashedAt: _removed, ...rest } = habit;
  return {
    ...rest,
    archived: false,
    updatedAt: now,
  };
}

export function filterBinHabits(habits: Habit[]): Habit[] {
  return habits
    .filter((h) => Boolean(h.trashedAt || h.archived))
    .sort((a, b) => (b.trashedAt ?? b.updatedAt) - (a.trashedAt ?? a.updatedAt));
}
