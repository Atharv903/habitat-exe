import { describe, expect, it } from 'vitest';
import { buildDedupeMigrationPlan } from '../src/lib/dedupe';
import { readTimestampMs } from '../src/lib/sync';
import { getEffectiveDate, getTimezoneInfo } from '../src/lib/dates';
import type { Completion, Habit } from '../src/types/habitat';

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: 'hab_1',
    name: 'Drink 8 glasses of water',
    icon: 'water',
    color: '#008080',
    category: 'Health',
    description: '',
    type: 'count',
    isQuit: false,
    target: 8,
    unit: 'glasses',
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

describe('dedupe migration, timestamp safety & timezone dates', () => {
  it('merges duplicate habits and remaps completions without losing progress or notes', () => {
    const hOld = makeHabit({ id: 'hab_old', createdAt: 1000, updatedAt: 1000 });
    const hDup = makeHabit({ id: 'hab_dup', createdAt: 5000, updatedAt: 5000 });

    const completions: Completion[] = [
      {
        id: 'hab_old_2026-12-05',
        habitId: 'hab_old',
        date: '2026-12-05',
        status: 'partial',
        value: 3,
        note: 'morning bottle',
        updatedAt: 1500,
      },
      {
        id: 'hab_dup_2026-12-05',
        habitId: 'hab_dup',
        date: '2026-12-05',
        status: 'completed',
        value: 8,
        note: 'evening finish',
        updatedAt: 6000,
      },
      {
        id: 'legacy-wrong-key',
        habitId: 'hab_dup',
        date: '2026-12-06',
        status: 'completed',
        value: 8,
        updatedAt: 6500,
      },
    ];

    const plan = buildDedupeMigrationPlan([hDup, hOld], completions, 9999);
    expect(plan.mergedHabitPairs).toBe(1);
    expect(plan.tombstoneHabits.map((h) => h.id)).toEqual(['hab_dup']);
    expect(plan.tombstoneHabits[0].deletedAt).toBe(9999);

    const dec5 = plan.upsertedCompletions.find((c) => c.id === 'hab_old_2026-12-05');
    expect(dec5).toBeDefined();
    expect(dec5?.status).toBe('completed');
    expect(dec5?.value).toBe(8);
    expect(dec5?.note).toContain('evening finish');
    expect(dec5?.note).toContain('morning bottle');

    const dec6 = plan.upsertedCompletions.find((c) => c.id === 'hab_old_2026-12-06');
    expect(dec6).toBeDefined();
    expect(dec6?.habitId).toBe('hab_old');
    expect(plan.tombstoneCompletionIds).toContain('legacy-wrong-key');
  });

  it('uses safe 0 fallback instead of Date.now() for null/missing timestamps', () => {
    expect(readTimestampMs(null)).toBe(0);
    expect(readTimestampMs(undefined)).toBe(0);
    expect(readTimestampMs(1700000000000)).toBe(1700000000000);
    expect(readTimestampMs({ toMillis: () => 1700000001234 })).toBe(1700000001234);
  });

  it('computes identical rollover-adjusted date keys and exposes timezone label', () => {
    const preRollover = new Date(2026, 11, 6, 3, 45, 0);
    const postRollover = new Date(2026, 11, 6, 4, 15, 0);
    expect(getEffectiveDate(preRollover, 4)).toBe('2026-12-05');
    expect(getEffectiveDate(postRollover, 4)).toBe('2026-12-06');

    const tz = getTimezoneInfo(postRollover);
    expect(tz.timeZone.length).toBeGreaterThan(0);
    expect(tz.offsetLabel.startsWith('UTC')).toBe(true);
  });
});
