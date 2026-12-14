import { describe, expect, it } from 'vitest';
import { addDays } from '../src/lib/dates';
import {
  computeHabitStats,
  computeHabitStrength,
  computeMoodCorrelations,
  computeRollingWeeklyTrend,
} from '../src/lib/streaks';
import {
  UserSettingsSchema,
  validateCompletion,
  validateHabit,
} from '../src/shared/validation/schemas';
import type { Completion, Habit } from '../src/types/habitat';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h_str',
    name: 'Read Pages',
    icon: 'book',
    color: '#008080',
    category: 'Learning',
    description: '',
    type: 'boolean',
    isQuit: false,
    target: 1,
    unit: 'pages',
    frequency: { kind: 'daily' },
    startDate: '2026-11-01',
    reminderTimes: [],
    graceDaysPerWeek: 0,
    sortOrder: 0,
    archived: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function makeComp(
  habitId: string,
  date: string,
  overrides: Partial<Completion> = {}
): Completion {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    status: 'completed',
    value: 1,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('Habit Strength EMA, Never-Miss-Twice, Correlations & Rolling Trend', () => {
  it('converges EMA habitStrength near 80% over 30 completions and decays gently after one miss', () => {
    const habit = makeHabit({ startDate: '2026-11-01' });
    const comps: Record<string, Completion> = {};
    for (let i = 0; i < 30; i++) {
      const d = addDays('2026-11-01', i);
      comps[`${habit.id}_${d}`] = makeComp(habit.id, d);
    }

    const strong = computeHabitStrength(habit, comps, '2026-11-30');
    expect(strong).toBeGreaterThanOrEqual(75);
    expect(strong).toBeLessThanOrEqual(86);

    // One past unlogged missed day does not crash strength back to zero
    const afterOneMiss = computeHabitStrength(habit, comps, '2026-12-02');
    expect(afterOneMiss).toBeGreaterThanOrEqual(70);
    expect(afterOneMiss).toBeLessThan(strong);
  });

  it('gives partial strength credit for mini effort tier and avoids penalty on skipped days', () => {
    const habit = makeHabit({
      startDate: '2026-12-01',
      elasticTiers: { mini: '2 pages', normal: '15 pages', elite: '30 pages' },
    });
    const withMini: Record<string, Completion> = {
      'h_str_2026-12-01': makeComp('h_str', '2026-12-01', { effortTier: 'mini' }),
      'h_str_2026-12-02': makeComp('h_str', '2026-12-02', {
        status: 'skipped',
        value: 0,
        skipReason: 'tired',
      }),
    };
    const strMiniSkip = computeHabitStrength(habit, withMini, '2026-12-02');
    expect(strMiniSkip).toBeGreaterThan(0);

    const withMiss: Record<string, Completion> = {
      'h_str_2026-12-01': makeComp('h_str', '2026-12-01', { effortTier: 'mini' }),
    };
    const strMiss = computeHabitStrength(habit, withMiss, '2026-12-02');
    expect(strMiniSkip).toBeGreaterThanOrEqual(strMiss);
  });

  it('flags neverMissTwiceDue when yesterday was missed and today is still open', () => {
    const habit = makeHabit({ startDate: '2026-12-01' });
    const comps: Record<string, Completion> = {
      'h_str_2026-12-01': makeComp('h_str', '2026-12-01'),
      // 2026-12-02 intentionally missed
    };

    const due = computeHabitStats(habit, comps, '2026-12-03');
    expect(due.neverMissTwiceDue).toBe(true);

    // Completing today clears the flag
    comps['h_str_2026-12-03'] = makeComp('h_str', '2026-12-03');
    const cleared = computeHabitStats(habit, comps, '2026-12-03');
    expect(cleared.neverMissTwiceDue).toBe(false);

    // Skipping yesterday cleanly does NOT trigger missed-twice alarm
    const skippedComps: Record<string, Completion> = {
      'h_str_2026-12-02': makeComp('h_str', '2026-12-02', {
        status: 'skipped',
        value: 0,
        skipReason: 'rest',
      }),
    };
    const afterSkip = computeHabitStats(habit, skippedComps, '2026-12-03');
    expect(afterSkip.neverMissTwiceDue).toBe(false);
  });

  it('tracks totalVolume, mood correlations, skip reasons, and rolling weekly trend', () => {
    const habit = makeHabit({
      type: 'count',
      target: 5,
      startDate: '2026-12-01',
    });
    const comps: Record<string, Completion> = {
      'h_str_2026-12-01': makeComp('h_str', '2026-12-01', { value: 5, mood: 'focused' }),
      'h_str_2026-12-02': makeComp('h_str', '2026-12-02', {
        status: 'skipped',
        value: 0,
        skipReason: 'tired',
        mood: 'tired',
      }),
      'h_str_2026-12-03': makeComp('h_str', '2026-12-03', { value: 10, mood: 'calm' }),
    };

    const stats = computeHabitStats(habit, comps, '2026-12-03');
    expect(stats.totalVolume).toBe(15);

    const corr = computeMoodCorrelations([habit], comps, '2026-12-03', 14);
    expect(corr.moodCounts.find((m) => m.mood === 'focused')?.completed).toBe(1);
    expect(corr.skipReasons).toEqual([{ reason: 'tired', count: 1 }]);

    const trend = computeRollingWeeklyTrend([habit], comps, '2026-12-03', 4, 1);
    expect(trend).toHaveLength(4);
    expect(trend[3].completed).toBe(2);
    expect(trend[3].rate).toBeGreaterThan(0);
  });

  it('validates stacking cue, elasticTiers, effortTier, skipReason, and settings flags via Zod', () => {
    const habitRes = validateHabit({
      id: 'h_zod',
      name: 'Stretch',
      startDate: '2026-12-10',
      cue: 'After morning coffee',
      elasticTiers: { mini: '2 min', normal: '10 min', elite: '20 min' },
    });
    expect(habitRes.ok).toBe(true);

    const compRes = validateCompletion({
      id: 'h_zod_2026-12-10',
      habitId: 'h_zod',
      date: '2026-12-10',
      status: 'skipped',
      value: 0,
      effortTier: 'mini',
      skipReason: 'travel',
    });
    expect(compRes.ok).toBe(true);

    const settingsParsed = UserSettingsSchema.partial().safeParse({
      hideCompletedToday: true,
      lowEnergyMode: true,
    });
    expect(settingsParsed.success).toBe(true);
  });
});
