import { describe, expect, it } from 'vitest';
import {
  daysLeftInBin,
  filterBinHabits,
  isTrashedHabit,
  moveHabitToBin,
  RECYCLE_RETENTION_MS,
  restoreHabitFromBin,
} from '../src/lib/recycleBin';
import type { Habit } from '../src/types/habitat';

const baseHabit: Habit = {
  id: 'hab_1',
  name: 'Walk',
  icon: 'walk',
  color: '#008080',
  category: 'Health',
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

describe('recycleBin', () => {
  it('moves habit to bin and restores cleanly', () => {
    const now = 1_700_000_000_000;
    const trashed = moveHabitToBin(baseHabit, now);
    expect(isTrashedHabit(trashed)).toBe(true);
    expect(trashed.archived).toBe(true);
    expect(daysLeftInBin(trashed, now)).toBe(30);
    expect(daysLeftInBin(trashed, now + 10 * 86400000)).toBe(20);
    expect(daysLeftInBin(trashed, now + RECYCLE_RETENTION_MS + 1000)).toBe(0);

    const restored = restoreHabitFromBin(trashed, now + 5000);
    expect(isTrashedHabit(restored)).toBe(false);
    expect(restored.archived).toBe(false);
    expect(filterBinHabits([restored])).toHaveLength(0);
    expect(filterBinHabits([trashed])).toHaveLength(1);
  });
});
