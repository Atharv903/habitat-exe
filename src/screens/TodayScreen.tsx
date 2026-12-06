import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { formatHumanDate, formatLocalDate, getEffectiveDate } from '../lib/dates';
import { computeHabitStats, isHabitScheduledOnDate } from '../lib/streaks';
import { deleteCompletion, saveCompletion } from '../lib/sync';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroInput, RetroSelect } from '../components/retro/RetroInput';
import { SegmentedProgress } from '../components/retro/SegmentedProgress';
import { HabitRow } from '../components/habits/HabitRow';
import { CheckInSheet } from '../components/habits/CheckInSheet';
import { EmptyScene } from '../components/liminal/EmptyScene';
import { getAmbientPhrase } from '../lib/ambientCopy';
import { soundEngine } from '../lib/audio/SoundEngine';
import type { Habit } from '../types/habitat';

export const TodayScreen: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings, pushToast } = useHabitatStore();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sheetHabit, setSheetHabit] = useState<Habit | null>(null);
  const [showUnscheduled, setShowUnscheduled] = useState(false);

  const now = new Date();
  const effectiveDate = getEffectiveDate(now, settings.rolloverHour);
  const calendarDate = formatLocalDate(now);
  const isRolloverWindow = effectiveDate !== calendarDate;

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    activeHabits.forEach((h) => {
      if (h.category.trim()) set.add(h.category.trim());
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [activeHabits]);

  const filteredHabits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeHabits.filter((h) => {
      if (categoryFilter !== 'ALL' && h.category !== categoryFilter) return false;
      if (q && !h.name.toLowerCase().includes(q) && !h.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeHabits, categoryFilter, search]);

  const scheduledToday = useMemo(
    () => filteredHabits.filter((h) => isHabitScheduledOnDate(h, effectiveDate)),
    [effectiveDate, filteredHabits]
  );

  const unscheduledToday = useMemo(
    () => filteredHabits.filter((h) => !isHabitScheduledOnDate(h, effectiveDate)),
    [effectiveDate, filteredHabits]
  );

  const completedScheduledCount = scheduledToday.filter(
    (h) => completions[`${h.id}_${effectiveDate}`]?.status === 'completed'
  ).length;

  const todayPct =
    scheduledToday.length > 0
      ? Math.round((completedScheduledCount / scheduledToday.length) * 100)
      : 0;

  const handleQuickComplete = async (habit: Habit) => {
    const docId = `${habit.id}_${effectiveDate}`;
    const existing = completions[docId];
    if (existing?.status === 'completed') {
      soundEngine.play('habit_undo');
      await deleteCompletion(docId);
      return;
    }
    soundEngine.play('habit_complete');
    const nextCompletions = {
      ...completions,
      [docId]: {
        id: docId,
        habitId: habit.id,
        date: effectiveDate,
        status: 'completed' as const,
        value: habit.type === 'boolean' ? 1 : habit.target,
        note: existing?.note,
        mood: existing?.mood,
        updatedAt: Date.now(),
      },
    };
    const nextStats = computeHabitStats(
      habit,
      nextCompletions,
      effectiveDate,
      settings.weekStartsOn
    );
    if ([7, 30, 100].includes(nextStats.currentStreak)) {
      soundEngine.play('streak_milestone');
    }
    await saveCompletion(nextCompletions[docId]);
  };

  const handleQuickSkip = async (habit: Habit) => {
    const docId = `${habit.id}_${effectiveDate}`;
    const existing = completions[docId];
    await saveCompletion({
      id: docId,
      habitId: habit.id,
      date: effectiveDate,
      status: 'skipped',
      value: 0,
      note: existing?.note,
      mood: existing?.mood,
      updatedAt: Date.now(),
    });
    pushToast({
      title: 'Day Skipped',
      message: `${habit.name} marked skipped (streak preserved).`,
    });
  };

  const handleIncrementCount = async (habit: Habit, delta: number) => {
    const docId = `${habit.id}_${effectiveDate}`;
    const existing = completions[docId];
    const nextVal = Math.max(0, (existing?.value ?? 0) + delta);
    if (nextVal === 0 && !existing?.note) {
      await deleteCompletion(docId);
      return;
    }
    await saveCompletion({
      id: docId,
      habitId: habit.id,
      date: effectiveDate,
      status: nextVal >= habit.target ? 'completed' : 'partial',
      value: nextVal,
      note: existing?.note,
      mood: existing?.mood,
      updatedAt: Date.now(),
    });
  };

  const handleSaveTimer = async (
    habit: Habit,
    seconds: number,
    completed: boolean
  ) => {
    const docId = `${habit.id}_${effectiveDate}`;
    const existing = completions[docId];
    await saveCompletion({
      id: docId,
      habitId: habit.id,
      date: effectiveDate,
      status: completed ? 'completed' : seconds > 0 ? 'partial' : 'missed',
      value: seconds,
      note: existing?.note,
      mood: existing?.mood,
      updatedAt: Date.now(),
    });
  };

  const ambientLine = getAmbientPhrase(now, {
    allDone: scheduledToday.length > 0 && completedScheduledCount === scheduledToday.length,
    empty: activeHabits.length === 0,
    offline: useHabitatStore.getState().syncState === 'offline',
    seedOffset: scheduledToday.length,
    timeFormat: settings.timeFormat,
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {!settings.cleanMode && (
        <div className="ambient-bar">
          <span>{ambientLine}</span>
          <span className="retro-badge">0 others online</span>
        </div>
      )}

      <Window
        title={`Today — ${formatHumanDate(effectiveDate)}`}
        icon="sun"
        headerRight={
          <RetroButton
            compact
            variant="primary"
            onClick={() => navigate('/habits/new')}
          >
            + New
          </RetroButton>
        }
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 8,
          }}
        >
          <div style={{ fontSize: 13 }}>
            <strong className="mono-stat">
              {completedScheduledCount}/{scheduledToday.length}
            </strong>{' '}
            cleared ({todayPct}%)
          </div>
          {isRolloverWindow && (
            <span className="retro-badge">
              Late-night mode (rollover {settings.rolloverHour}:00 AM → {effectiveDate})
            </span>
          )}
        </div>

        <SegmentedProgress value={todayPct} label="Today completion progress" />

        {activeHabits.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: 8,
              marginTop: 10,
            }}
          >
            <RetroInput
              aria-label="Search today's habits"
              placeholder="Search habits..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <RetroSelect
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Categories' : c}
                </option>
              ))}
            </RetroSelect>
          </div>
        )}
      </Window>

      {scheduledToday.length === 0 ? (
        <Window title="Empty Corridor" icon="door">
          <div style={{ textAlign: 'center', padding: '16px 8px' }}>
            <EmptyScene
              theme={settings.theme}
            />
            <p style={{ margin: '10px 0 12px 0', fontWeight: 700 }}>
              {activeHabits.length === 0
                ? 'The hallway is empty.'
                : 'No matching habits for today.'}
            </p>
            <RetroButton variant="primary" onClick={() => navigate('/habits/new')}>
              + Create Habit
            </RetroButton>
          </div>
        </Window>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {scheduledToday.map((habit) => (
            <HabitRow
              key={habit.id}
              habit={habit}
              completion={completions[`${habit.id}_${effectiveDate}`]}
              stats={computeHabitStats(
                habit,
                completions,
                effectiveDate,
                settings.weekStartsOn
              )}
              onQuickComplete={() => void handleQuickComplete(habit)}
              onQuickSkip={() => void handleQuickSkip(habit)}
              onIncrementCount={(delta) => void handleIncrementCount(habit, delta)}
              onSaveTimerSeconds={(secs, done) =>
                void handleSaveTimer(habit, secs, done)
              }
              onOpenSheet={() => setSheetHabit(habit)}
              onOpenDetail={() => navigate(`/habits/${habit.id}`)}
            />
          ))}
        </div>
      )}

      {unscheduledToday.length > 0 && (
        <div>
          <RetroButton
            compact
            onClick={() => setShowUnscheduled((v) => !v)}
          >
            {showUnscheduled ? 'Hide' : 'Show'} Off-Schedule Habits ({unscheduledToday.length})
          </RetroButton>
          {showUnscheduled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              {unscheduledToday.map((habit) => (
                <HabitRow
                  key={habit.id}
                  habit={habit}
                  completion={completions[`${habit.id}_${effectiveDate}`]}
                  stats={computeHabitStats(
                    habit,
                    completions,
                    effectiveDate,
                    settings.weekStartsOn
                  )}
                  onQuickComplete={() => void handleQuickComplete(habit)}
                  onQuickSkip={() => void handleQuickSkip(habit)}
                  onIncrementCount={(delta) => void handleIncrementCount(habit, delta)}
                  onSaveTimerSeconds={(secs, done) =>
                    void handleSaveTimer(habit, secs, done)
                  }
                  onOpenSheet={() => setSheetHabit(habit)}
                  onOpenDetail={() => navigate(`/habits/${habit.id}`)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <CheckInSheet
        open={Boolean(sheetHabit)}
        habit={sheetHabit}
        dateStr={effectiveDate}
        completion={
          sheetHabit
            ? completions[`${sheetHabit.id}_${effectiveDate}`]
            : undefined
        }
        onClose={() => setSheetHabit(null)}
      />
    </div>
  );
};
