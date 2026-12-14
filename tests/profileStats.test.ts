import { describe, expect, it } from 'vitest';
import { addDays } from '../src/lib/dates';
import {
  computeProfileSummary,
  getCompanionState,
  getPrestigeRank,
} from '../src/lib/profileStats';
import {
  UserProfileSchema,
  UserSettingsSchema,
} from '../src/shared/validation/schemas';
import type {
  Completion,
  Habit,
  UnlockedAchievement,
} from '../src/types/habitat';

function makeHabit(id: string, category: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    name: `Habit ${id}`,
    icon: 'star',
    color: '#008080',
    category,
    description: '',
    type: 'boolean',
    isQuit: false,
    target: 1,
    unit: '',
    frequency: { kind: 'daily' },
    startDate: '2026-12-01',
    reminderTimes: [],
    graceDaysPerWeek: 1,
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
  overrides: Partial<Completion> = {}
): Completion {
  return {
    id: `${habitId}_${date}`,
    habitId,
    date,
    status: 'completed',
    value: 1,
    updatedAt: 5000,
    ...overrides,
  };
}

describe('Profile progression, companions, pillars & Zod schemas', () => {
  it('computes XP across normal, mini, elite, partial, and achievements while ignoring deleted entries', () => {
    const h1 = makeHabit('h1', 'Health');
    const h2 = makeHabit('h2', 'Learning');

    const comps: Record<string, Completion> = {
      'h1_2026-12-01': makeCompletion('h1', '2026-12-01'), // +20 normal
      'h1_2026-12-02': makeCompletion('h1', '2026-12-02', { effortTier: 'mini' }), // +12 mini
      'h2_2026-12-02': makeCompletion('h2', '2026-12-02', { effortTier: 'elite' }), // +30 elite
      'h2_2026-12-03': makeCompletion('h2', '2026-12-03', { status: 'partial', value: 1 }), // +8 partial
      'h1_2026-12-04': makeCompletion('h1', '2026-12-04', { deletedAt: 9999 }), // ignored
    };
    const unlocked: UnlockedAchievement[] = [
      { id: 'first_step', unlockedAt: 8000 }, // +75
    ];

    const summary = computeProfileSummary(
      [h1, h2],
      comps,
      unlocked,
      '2026-12-05',
      1
    );

    expect(summary.totalXp).toBe(20 + 12 + 30 + 8 + 75);
    expect(summary.level).toBe(2); // floor(sqrt(145 / 50)) + 1 = 2
    expect(summary.rankCode).toBe('E');
    expect(summary.totalCompletions).toBe(3);
    expect(summary.eliteCount).toBe(1);
    expect(summary.miniSavesCount).toBe(1);
    expect(summary.memberSince).toBe('2026-12-01');
  });

  it('orders Life Pillars by XP share descending and counts perfect days', () => {
    const h1 = makeHabit('h1', 'Fitness', { startDate: '2026-12-08' });
    const h2 = makeHabit('h2', 'Focus', { startDate: '2026-12-08' });
    const comps: Record<string, Completion> = {};
    for (let i = 0; i < 7; i++) {
      const d = addDays('2026-12-08', i);
      comps[`h1_${d}`] = makeCompletion('h1', d, { effortTier: 'elite' });
      comps[`h2_${d}`] = makeCompletion('h2', d);
    }

    const summary = computeProfileSummary([h1, h2], comps, [], '2026-12-14', 1);
    expect(summary.pillars[0].category).toBe('Fitness');
    expect(summary.pillars[0].xp).toBeGreaterThan(summary.pillars[1].xp);
    expect(summary.rate7d).toBe(100);
    expect(summary.perfectDays30d).toBe(7);
    expect(summary.companion.mood).toBe('thriving');
  });

  it('maps prestige ranks and terminal companion thresholds accurately', () => {
    expect(getPrestigeRank(1).title).toBe('INITIATE');
    expect(getPrestigeRank(5).title).toBe('OPERATOR');
    expect(getPrestigeRank(12).title).toBe('SENTINEL');
    expect(getPrestigeRank(18).code).toBe('S');

    expect(getCompanionState(85).mood).toBe('thriving');
    expect(getCompanionState(60).mood).toBe('steady');
    expect(getCompanionState(30).mood).toBe('resting');
    expect(getCompanionState(0).mood).toBe('dormant');
  });

  it('validates UserProfile fields via Zod schema and rejects oversized bio/featured arrays', () => {
    const ok = UserSettingsSchema.safeParse({
      profile: {
        displayName: 'Atharv',
        handle: '@atharv',
        identityStatement: 'ships calm software daily',
        avatarIcon: 'terminal',
        featuredAchievementIds: ['first_step', 'streak_7'],
        seasonGoal: 'Clear 90% morning routines',
      },
    });
    expect(ok.success).toBe(true);

    const tooManyFeatured = UserProfileSchema.safeParse({
      featuredAchievementIds: ['a', 'b', 'c', 'd'],
    });
    expect(tooManyFeatured.success).toBe(false);
  });
});
