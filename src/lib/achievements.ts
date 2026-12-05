import { addDays, getEffectiveDate } from './dates';
import { computeHabitStats, isHabitScheduledOnDate } from './streaks';
import type {
  AchievementDefinition,
  Completion,
  Habit,
  UnlockedAchievement,
} from '../types/habitat';

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_step',
    title: 'First Signal',
    description: 'The terminal recorded your first completed check-in.',
    icon: 'star',
    requirementText: 'Complete 1 habit check-in',
  },
  {
    id: 'streak_7',
    title: '7-Day Signal',
    description: 'Seven consecutive scheduled entries without breaking the circuit.',
    icon: 'sun',
    requirementText: 'Reach a 7-day streak on any habit',
  },
  {
    id: 'streak_30',
    title: '30-Day Residency',
    description: 'A full month of quiet persistence in the hallway.',
    icon: 'key',
    requirementText: 'Reach a 30-day streak on any habit',
  },
  {
    id: 'streak_100',
    title: '100-Day Archive',
    description: 'One hundred entries etched into permanent memory.',
    icon: 'floppy',
    requirementText: 'Reach a 100-day streak on any habit',
  },
  {
    id: 'perfect_week',
    title: 'Perfect Week',
    description: 'Every scheduled task across seven consecutive days cleared.',
    icon: 'trophy',
    requirementText: '100% completion across the last 7 days',
  },
  {
    id: 'after_hours',
    title: 'After Hours',
    description: 'Checked in during the empty hours before day rollover.',
    icon: 'moon',
    requirementText: 'Log a habit between 00:00 and rollover hour',
  },
  {
    id: 'collector_5',
    title: 'Full Corridor',
    description: 'Five active routines running concurrently.',
    icon: 'door',
    requirementText: 'Maintain 5 active habits',
  },
  {
    id: 'total_50',
    title: 'Fifty Echoes',
    description: 'Fifty total completed entries stored across your terminal.',
    icon: 'terminal',
    requirementText: 'Log 50 total completions',
  },
];

export function evaluateNewlyUnlocked(
  habits: Habit[],
  completions: Record<string, Completion>,
  alreadyUnlocked: UnlockedAchievement[],
  rolloverHour: number,
  weekStartsOn: 0 | 1,
  now: Date = new Date()
): AchievementDefinition[] {
  const unlockedSet = new Set(alreadyUnlocked.map((u) => u.id));
  const todayStr = getEffectiveDate(now, rolloverHour);
  const allCompletions = Object.values(completions).filter(
    (c) => c.status === 'completed'
  );

  let maxStreakDays = 0;
  for (const h of habits) {
    const stats = computeHabitStats(h, completions, todayStr, weekStartsOn);
    const asDays =
      stats.streakUnit === 'weeks' ? stats.longestStreak * 7 : stats.longestStreak;
    if (asDays > maxStreakDays) maxStreakDays = asDays;
  }

  // Check if the trailing 7 days (including today) had at least 1 scheduled task and 100% completion
  let perfectWeek = false;
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length > 0) {
    let scheduledTotal = 0;
    let completedTotal = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(todayStr, -i);
      for (const h of activeHabits) {
        if (isHabitScheduledOnDate(h, d)) {
          scheduledTotal += 1;
          if (completions[`${h.id}_${d}`]?.status === 'completed') {
            completedTotal += 1;
          }
        }
      }
    }
    if (scheduledTotal >= 7 && completedTotal === scheduledTotal) {
      perfectWeek = true;
    }
  }

  const isAfterHours =
    now.getHours() < rolloverHour && allCompletions.length > 0;

  const qualifiedIds = new Set<string>();
  if (allCompletions.length >= 1) qualifiedIds.add('first_step');
  if (maxStreakDays >= 7) qualifiedIds.add('streak_7');
  if (maxStreakDays >= 30) qualifiedIds.add('streak_30');
  if (maxStreakDays >= 100) qualifiedIds.add('streak_100');
  if (perfectWeek) qualifiedIds.add('perfect_week');
  if (isAfterHours) qualifiedIds.add('after_hours');
  if (activeHabits.length >= 5) qualifiedIds.add('collector_5');
  if (allCompletions.length >= 50) qualifiedIds.add('total_50');

  return ACHIEVEMENTS.filter(
    (def) => qualifiedIds.has(def.id) && !unlockedSet.has(def.id)
  );
}
