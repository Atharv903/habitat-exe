import React, { Suspense, lazy, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, formatHumanDate, getEffectiveDate } from '../lib/dates';
import {
  computeHabitStats,
  isHabitScheduledOnDate,
  type HabitStreakStats,
} from '../lib/streaks';
import {
  deleteCompletion,
  forceServerSync,
  saveCompletion,
  saveHabit,
  saveSettings,
} from '../lib/sync';
import { moveHabitToBin, restoreHabitFromBin } from '../lib/recycleBin';
import { trackEvent } from '../shared/observability/telemetry';
import type { EffortTier, Habit } from '../types/habitat';

const CheckInSheet = lazy(() =>
  import('../components/habits/CheckInSheet').then((mod) => ({
    default: mod.CheckInSheet,
  }))
);

import {
  Badge,
  Button,
  EmptyState,
  HeatmapCell,
  PixelLeverSwitch,
  PixelRing,
  PixelRockerSwitch,
  ProgressBar,
  SearchField,
  TagChip,
  Window,
} from '../ui';
import {
  MilestoneOverlay,
  PixelConfettiBurst,
  PullToSyncWrapper,
  RollingNumber,
  computeStaggerDelayMs,
  feedbackOrchestrator,
  getThemeTransition,
  type CheckInVariation,
} from '../shared/motion';

const BLOCKS = ['morning', 'afternoon', 'evening', 'anytime'] as const;
type TimeBlock = (typeof BLOCKS)[number];

interface BurstState {
  key: number;
  variant: CheckInVariation;
  count: number;
}

function currentBlock(): TimeBlock {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function nowEpochMs(): number {
  return Date.now();
}

export const TodayScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    habits,
    completions,
    settings,
    pushToast,
  } = useHabitatStore();
  const effectiveToday = getEffectiveDate(new Date(), settings.rolloverHour);

  const [selectedDate, setSelectedDate] = useState(effectiveToday);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [checkInTarget, setCheckInTarget] = useState<Habit | null>(null);
  const [blockOverrides, setBlockOverrides] = useState<Partial<Record<TimeBlock, boolean>>>({});
  const [pullSyncing, setPullSyncing] = useState(false);
  const [burstMap, setBurstMap] = useState<Record<string, BurstState>>({});
  const [milestoneModal, setMilestoneModal] = useState<{
    habitName: string;
    streak: number;
  } | null>(null);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(effectiveToday, i - 6)),
    [effectiveToday]
  );

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived && !h.trashedAt && !h.deletedAt),
    [habits]
  );

  const categories = useMemo(() => {
    const s = new Set<string>();
    activeHabits.forEach((h) => h.category && s.add(h.category));
    return ['ALL', ...Array.from(s).sort()];
  }, [activeHabits]);

  const hideCompleted = Boolean(settings.hideCompletedToday);
  const lowEnergy = Boolean(settings.lowEnergyMode);
  const activeFilterCount = (category !== 'ALL' ? 1 : 0) + (search.trim() ? 1 : 0);

  const statsMap = useMemo(() => {
    const map: Record<string, HabitStreakStats> = {};
    for (const h of activeHabits) {
      map[h.id] = computeHabitStats(
        h,
        completions,
        effectiveToday,
        settings.weekStartsOn
      );
    }
    return map;
  }, [activeHabits, completions, effectiveToday, settings.weekStartsOn]);

  const scheduled = useMemo(
    () =>
      activeHabits.filter((h) => {
        if (!isHabitScheduledOnDate(h, selectedDate)) return false;
        if (category !== 'ALL' && h.category !== category) return false;
        if (search.trim() && !h.name.toLowerCase().includes(search.trim().toLowerCase())) {
          return false;
        }
        return true;
      }),
    [activeHabits, category, search, selectedDate]
  );

  const visibleScheduled = useMemo(() => {
    if (!hideCompleted) return scheduled;
    return scheduled.filter((h) => {
      const st = completions[`${h.id}_${selectedDate}`]?.status;
      return st !== 'completed' && st !== 'skipped';
    });
  }, [completions, hideCompleted, scheduled, selectedDate]);

  const doneCount = scheduled.filter(
    (h) => completions[`${h.id}_${selectedDate}`]?.status === 'completed'
  ).length;
  const pct =
    scheduled.length > 0 ? Math.round((doneCount / scheduled.length) * 100) : 0;

  const nextUp = useMemo(() => {
    const dedicated = scheduled.filter((h) => {
      const st = completions[`${h.id}_${selectedDate}`]?.status;
      if (st === 'completed' || st === 'skipped') return false;
      const hasTimeBlock = Boolean(h.timeBlock && h.timeBlock !== 'anytime');
      const hasReminder = Array.isArray(h.reminderTimes) && h.reminderTimes.length > 0;
      const hasCue = Boolean(h.cue && h.cue.trim().length > 0);
      return hasTimeBlock || hasReminder || hasCue || Boolean(h.pinned);
    });
    if (dedicated.length === 0) return undefined;
    const curBlk = currentBlock();
    return [...dedicated].sort((a, b) => {
      const blkA = a.timeBlock === curBlk ? 0 : 1;
      const blkB = b.timeBlock === curBlk ? 0 : 1;
      if (blkA !== blkB) return blkA - blkB;
      const remA = a.reminderTimes?.[0] ?? '99:99';
      const remB = b.reminderTimes?.[0] ?? '99:99';
      if (remA !== remB) return remA.localeCompare(remB);
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    })[0];
  }, [completions, scheduled, selectedDate]);

  const selectedHabit =
    activeHabits.find((h) => h.id === selectedHabitId) ??
    nextUp ??
    scheduled[0] ??
    null;

  const rowTransition = useMemo(
    () => getThemeTransition(settings.theme, 'snappy', settings.reduceMotion, 1),
    [settings.reduceMotion, settings.theme]
  );

  const triggerRowBurst = (
    habit: Habit,
    nextStreak: number,
    clientX?: number,
    willAllClear = false
  ) => {
    const res = feedbackOrchestrator.triggerCheckIn({
      habitId: habit.id,
      streak: nextStreak,
      importance: habit.pinned ? 'high' : 'normal',
      clientX,
      isAllClear: willAllClear,
    });
    if (res.debounced) return;
    setBurstMap((cur) => ({
      ...cur,
      [habit.id]: {
        key: (cur[habit.id]?.key ?? 0) + 1,
        variant: res.variation,
        count: res.burstCount,
      },
    }));
    if (res.milestoneReached) {
      setMilestoneModal({
        habitName: habit.name,
        streak: res.milestoneReached,
      });
    }
  };

  const completeHabit = async (
    h: Habit,
    clientX?: number,
    tierOverride?: EffortTier
  ) => {
    const id = `${h.id}_${selectedDate}`;
    const existing = completions[id];
    const isElastic = Boolean(h.elasticTiers);
    const chosenTier: EffortTier | undefined =
      tierOverride ?? (isElastic ? (lowEnergy ? 'mini' : 'normal') : undefined);

    if (
      existing?.status === 'completed' &&
      (!tierOverride || existing.effortTier === tierOverride)
    ) {
      feedbackOrchestrator.triggerUncheck(clientX);
      await deleteCompletion(id);
      return;
    }

    const prevStats =
      statsMap[h.id] ??
      computeHabitStats(h, completions, effectiveToday, settings.weekStartsOn);
    const nextStreak =
      existing?.status === 'completed' ? prevStats.currentStreak : prevStats.currentStreak + 1;
    const willAllClear =
      existing?.status !== 'completed' &&
      doneCount + 1 >= scheduled.length &&
      scheduled.length > 0;

    triggerRowBurst(h, nextStreak, clientX, willAllClear);
    trackEvent('check_in', { type: h.type, tier: chosenTier ?? 'default' });

    await saveCompletion({
      id,
      habitId: h.id,
      date: selectedDate,
      status: 'completed',
      value: h.type === 'boolean' ? 1 : h.target,
      effortTier: chosenTier,
      skipReason: undefined,
      note: existing?.note,
      mood: existing?.mood,
      updatedAt: nowEpochMs(),
    });
  };

  const stepHabit = async (h: Habit, val: number, clientX?: number) => {
    const status = val >= h.target ? 'completed' : val > 0 ? 'partial' : 'missed';
    const prevDone = completions[`${h.id}_${selectedDate}`]?.status === 'completed';
    if (status === 'completed' && !prevDone) {
      const prevStats = computeHabitStats(
        h,
        completions,
        effectiveToday,
        settings.weekStartsOn
      );
      triggerRowBurst(
        h,
        prevStats.currentStreak + 1,
        clientX,
        doneCount + 1 >= scheduled.length
      );
      trackEvent('check_in', { type: h.type });
    } else {
      feedbackOrchestrator.triggerStepperTick(val / Math.max(1, h.target));
    }

    await saveCompletion({
      id: `${h.id}_${selectedDate}`,
      habitId: h.id,
      date: selectedDate,
      status,
      value: val,
      updatedAt: nowEpochMs(),
    });
  };

  const trashHabit = async (h: Habit) => {
    feedbackOrchestrator.triggerTrash('delete');
    await saveHabit(moveHabitToBin(h));
    pushToast({
      title: 'Moved to Recycle Bin',
      message: `${h.name} kept for 30 days.`,
      actionLabel: 'Undo',
      onAction: () => {
        feedbackOrchestrator.triggerTrash('restore');
        void saveHabit(restoreHabitFromBin(h));
      },
    });
  };

  const handlePullSync = async () => {
    setPullSyncing(true);
    try {
      if (!user?.isPreview) {
        await forceServerSync();
      } else {
        await new Promise((r) => setTimeout(r, 380));
      }
      pushToast({ title: 'Synced', message: 'records are up to date.' });
    } finally {
      setPullSyncing(false);
    }
  };

  const renderHabitRow = (h: Habit) => {
    const comp = completions[`${h.id}_${selectedDate}`];
    const done = comp?.status === 'completed';
    const skipped = comp?.status === 'skipped';
    const burst = burstMap[h.id];
    const isSelected = selectedHabit?.id === h.id;

    return (
      <m.div
        key={h.id}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94 }}
        transition={rowTransition}
        className="today-switch-tile"
      >
        {burst && (
          <PixelConfettiBurst
            burstKey={burst.key}
            variant={burst.variant}
            theme={settings.theme}
            count={burst.count}
          />
        )}
        {h.type === 'count' ? (
          <PixelLeverSwitch
            value={comp?.value ?? 0}
            max={h.target}
            label={h.name}
            onChange={(nextVal, cx) => void stepHabit(h, nextVal, cx)}
          />
        ) : (
          <PixelRockerSwitch
            checked={done}
            label={`${done ? 'Uncheck' : 'Check'} ${h.name}`}
            onToggle={(cx) => void completeHabit(h, cx)}
          />
        )}
        <button
          type="button"
          onClick={() => setSelectedHabitId(h.id)}
          className={`today-switch-tile__name ${
            done || skipped ? 'today-switch-tile__name--done' : ''
          } ${isSelected ? 'today-switch-tile__name--selected' : ''}`.trim()}
        >
          {h.name}
        </button>
      </m.div>
    );
  };

  const miniDays = useMemo(
    () => Array.from({ length: 28 }, (_, i) => addDays(effectiveToday, i - 27)),
    [effectiveToday]
  );

  const selectedStats = selectedHabit
    ? statsMap[selectedHabit.id] ??
      computeHabitStats(
        selectedHabit,
        completions,
        effectiveToday,
        settings.weekStartsOn
      )
    : null;
  const selectedDayCompletion = selectedHabit
    ? completions[`${selectedHabit.id}_${selectedDate}`]
    : undefined;

  return (
    <PullToSyncWrapper syncing={pullSyncing} onRefresh={handlePullSync}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
        {/* Week Date Strip + Summary */}
        <Window
          title={`Today — ${formatHumanDate(selectedDate)}`}
          headerRight={
            <Button compact variant="primary" onClick={() => navigate('/habits/new')}>
              + New
            </Button>
          }
        >
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                gap: 'var(--sp-1)',
              }}
            >
              {weekDates.map((d) => {
                const active = d === selectedDate;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      feedbackOrchestrator.triggerStepperTick(0.5);
                      setSelectedDate(d);
                    }}
                    className={`ui-cal-cell ${active ? 'ui-cal-cell--selected' : ''}`}
                  >
                    <span style={{ fontWeight: 700 }}>{Number(d.split('-')[2])}</span>
                    <span>{d === effectiveToday ? 'NOW' : d.slice(5, 7)}</span>
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--sp-3)',
                flexWrap: 'wrap',
              }}
            >
              <PixelRing percent={pct} size={58} />
              <div
                style={{
                  flex: 1,
                  minWidth: 160,
                  display: 'grid',
                  gap: 'var(--sp-1)',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--fs-sm)',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    flexWrap: 'wrap',
                  }}
                >
                  <RollingNumber value={doneCount} />
                  <span>of {scheduled.length} done (</span>
                  <RollingNumber value={pct} suffix="%" />
                  <span>)</span>
                </div>
                <ProgressBar
                  value={doneCount}
                  max={Math.max(1, scheduled.length)}
                  segments={12}
                  label="Daily progress"
                />
              </div>
            </div>

            {scheduled.length > 0 && doneCount === scheduled.length && (
              <m.div
                className="ui-allclear-banner"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={rowTransition}
              >
                <span>all scheduled routines cleared for today.</span>
                <Badge tone="accent">All Clear</Badge>
              </m.div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', alignItems: 'center' }}>
              <Button
                compact
                variant={showFilters || activeFilterCount > 0 ? 'primary' : 'secondary'}
                aria-expanded={showFilters}
                onClick={() => setShowFilters((v) => !v)}
              >
                {activeFilterCount > 0 ? `Filter (${activeFilterCount})` : showFilters ? 'Hide Filters' : 'Filter'}
              </Button>
              <Button
                compact
                variant={lowEnergy ? 'primary' : 'secondary'}
                aria-pressed={lowEnergy}
                onClick={() => {
                  feedbackOrchestrator.triggerStepperTick(lowEnergy ? 0 : 1);
                  void saveSettings({ lowEnergyMode: !lowEnergy });
                }}
              >
                {lowEnergy ? 'Low-Energy: ON' : 'Low-Energy'}
              </Button>
              <Button
                compact
                variant={hideCompleted ? 'primary' : 'secondary'}
                aria-pressed={hideCompleted}
                onClick={() => {
                  feedbackOrchestrator.triggerStepperTick(hideCompleted ? 0 : 1);
                  void saveSettings({ hideCompletedToday: !hideCompleted });
                }}
              >
                {hideCompleted ? 'Hide Done: ON' : 'Hide Done'}
              </Button>
            </div>

            {lowEnergy && (
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 'var(--fs-xs)',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-well)',
                  padding: 'var(--sp-1) var(--sp-2)',
                }}
              >
                low-energy mode active — mini effort tiers keep your habit strength steady without guilt.
              </div>
            )}

            {(showFilters || activeFilterCount > 0) && (
              <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                <SearchField
                  value={search}
                  onChange={setSearch}
                  placeholder="Filter today..."
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
                  {categories.map((c) => (
                    <TagChip
                      key={c}
                      label={c === 'ALL' ? 'All' : c}
                      selected={category === c}
                      onClick={() => setCategory(c)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </Window>

        {/* Master-Detail Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
            gap: 'var(--sp-3)',
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', minWidth: 0 }}>
            {nextUp && selectedDate === effectiveToday && (
              <div style={{ position: 'relative' }}>
                {burstMap[nextUp.id] && (
                  <PixelConfettiBurst
                    burstKey={burstMap[nextUp.id].key}
                    variant={burstMap[nextUp.id].variant}
                    theme={settings.theme}
                    count={burstMap[nextUp.id].count}
                  />
                )}
                <Window
                  title="Next Up"
                  headerRight={
                    <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
                      {statsMap[nextUp.id]?.neverMissTwiceDue && (
                        <Badge tone="accent">Comeback</Badge>
                      )}
                      <Badge tone="accent">{nextUp.timeBlock ?? 'anytime'}</Badge>
                    </div>
                  }
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--sp-3)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 'var(--fs-lg)',
                        }}
                      >
                        {nextUp.name}
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 'var(--fs-xs)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {nextUp.category} · {nextUp.type} · STR{' '}
                        {statsMap[nextUp.id]?.habitStrength ?? 0}%
                      </div>
                      {nextUp.cue && (
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 'var(--fs-xs)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          after: {nextUp.cue}
                        </div>
                      )}
                      {lowEnergy && nextUp.elasticTiers?.mini && (
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 'var(--fs-xs)',
                            color: 'var(--text-primary)',
                            marginTop: 2,
                          }}
                        >
                          mini floor: {nextUp.elasticTiers.mini}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--sp-1)', flexWrap: 'wrap' }}>
                      {nextUp.elasticTiers && lowEnergy ? (
                        <Button
                          variant="primary"
                          onClick={(e) => void completeHabit(nextUp, e.clientX, 'mini')}
                        >
                          Log Mini
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          onClick={(e) => void completeHabit(nextUp, e.clientX)}
                        >
                          {nextUp.isQuit ? 'Stay Clean' : 'Complete'}
                        </Button>
                      )}
                    </div>
                  </div>
                </Window>
              </div>
            )}

            {scheduled.length === 0 ? (
              <Window title="Quiet Corridor">
                <EmptyState
                  scene="corridor"
                  theme={settings.theme}
                  title="no tasks scheduled here."
                  body="add a habit or pick another day on the strip above."
                  actionLabel="Create Habit"
                  onAction={() => navigate('/habits/new')}
                />
              </Window>
            ) : visibleScheduled.length === 0 && hideCompleted ? (
              <Window title="All Done Hidden">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    all scheduled tasks are cleared or skipped.
                  </span>
                  <Button compact onClick={() => void saveSettings({ hideCompletedToday: false })}>
                    Show All
                  </Button>
                </div>
              </Window>
            ) : (
              BLOCKS.map((blk) => {
                const items = visibleScheduled.filter(
                  (h) => (h.timeBlock ?? 'anytime') === blk
                );
                if (items.length === 0) return null;
                const hasPending = items.some((h) => {
                  const st = completions[`${h.id}_${selectedDate}`]?.status;
                  return st !== 'completed' && st !== 'skipped';
                });
                const isOpen =
                  blockOverrides[blk] ??
                  (blk === currentBlock() || blk === 'anytime' || hasPending);
                return (
                  <Window
                    key={blk}
                    title={`${blk[0].toUpperCase() + blk.slice(1)} (${items.length})`}
                    headerRight={
                      <Button
                        compact
                        variant="ghost"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setBlockOverrides((cur) => ({ ...cur, [blk]: !isOpen }))
                        }
                      >
                        {isOpen ? '-' : '+'}
                      </Button>
                    }
                  >
                    {isOpen && (
                      <div className="today-switch-grid">
                        <AnimatePresence initial={false}>
                          {items.map(renderHabitRow)}
                        </AnimatePresence>
                      </div>
                    )}
                  </Window>
                );
              })
            )}
          </div>

          {/* Docked Habit Inspector Panel */}
          {selectedHabit && (
            <Window
              title={`Inspector — ${selectedHabit.name}`}
              headerRight={
                <Button
                  compact
                  onClick={() => navigate(`/habits/${selectedHabit.id}/edit`)}
                >
                  Edit
                </Button>
              }
            >
              <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
                {selectedHabit.description && (
                  <div
                    style={{
                      fontFamily: 'var(--font-ui)',
                      fontSize: 'var(--fs-sm)',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-well)',
                      padding: 'var(--sp-2)',
                    }}
                  >
                    {selectedHabit.description}
                  </div>
                )}

                {selectedStats && (
                  <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                    <div
                      style={{
                        display: 'flex',
                        gap: 'var(--sp-2)',
                        flexWrap: 'wrap',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 'var(--fs-xs)',
                      }}
                    >
                      <Badge tone="accent">Strength {selectedStats.habitStrength}%</Badge>
                      <Badge>Current {selectedStats.currentStreak}d</Badge>
                      <Badge>Best {selectedStats.longestStreak}d</Badge>
                      <Badge>{selectedStats.completionRate}% rate</Badge>
                      <Badge>Vol {selectedStats.totalVolume}</Badge>
                      {selectedStats.neverMissTwiceDue && (
                        <Badge tone="accent">Comeback due</Badge>
                      )}
                    </div>
                    <ProgressBar
                      value={selectedStats.habitStrength}
                      max={100}
                      segments={10}
                      label="Habit strength"
                    />
                  </div>
                )}

                {selectedHabit.cue && (
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--fs-xs)',
                      color: 'var(--text-secondary)',
                      background: 'var(--bg-well)',
                      padding: 'var(--sp-2)',
                    }}
                  >
                    stacking cue: after {selectedHabit.cue}
                  </div>
                )}

                {selectedHabit.elasticTiers && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 'var(--sp-1)',
                      flexWrap: 'wrap',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--fs-xs)',
                    }}
                  >
                    {selectedHabit.elasticTiers.mini && (
                      <Badge>Mini: {selectedHabit.elasticTiers.mini}</Badge>
                    )}
                    {selectedHabit.elasticTiers.normal && (
                      <Badge>Full: {selectedHabit.elasticTiers.normal}</Badge>
                    )}
                    {selectedHabit.elasticTiers.elite && (
                      <Badge>Elite: {selectedHabit.elasticTiers.elite}</Badge>
                    )}
                  </div>
                )}

                {(selectedDayCompletion?.note || selectedDayCompletion?.mood) && (
                  <div
                    style={{
                      fontFamily: 'var(--font-ui)',
                      fontSize: 'var(--fs-xs)',
                      background: 'var(--bg-well)',
                      padding: 'var(--sp-2)',
                    }}
                  >
                    {selectedDayCompletion.mood && `[${selectedDayCompletion.mood}] `}
                    {selectedDayCompletion.note}
                  </div>
                )}

                <div
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--fs-xs)',
                    color: 'var(--text-muted)',
                  }}
                >
                  28-Day Mini Heatmap (dashed = untracked)
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(18px, 30px))',
                    gap: 'var(--sp-1)',
                    maxWidth: 246,
                  }}
                >
                  {miniDays.map((d, idx) => {
                    const untracked = d < selectedHabit.startDate;
                    const c = completions[`${selectedHabit.id}_${d}`];
                    const level = untracked
                      ? 'untracked'
                      : c?.status === 'completed'
                        ? 4
                        : c?.status === 'partial'
                          ? 2
                          : 0;
                    const delaySec =
                      computeStaggerDelayMs(idx % 7, 7, 220) / 1000;
                    return (
                      <m.div
                        key={`${selectedHabit.id}-${d}`}
                        initial={
                          settings.reduceMotion
                            ? { opacity: 0.5 }
                            : { opacity: 0, scale: 0.78 }
                        }
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.14, delay: delaySec }}
                      >
                        <HeatmapCell
                          level={level}
                          label={`${d}: ${untracked ? 'untracked' : c?.status ?? 'none'}`}
                        />
                      </m.div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
                  <Button
                    compact
                    variant="primary"
                    onClick={(e) => void completeHabit(selectedHabit, e.clientX)}
                  >
                    Toggle done
                  </Button>
                  <Button
                    compact
                    onClick={() => setCheckInTarget(selectedHabit)}
                  >
                    Log note / mood
                  </Button>
                  <Button
                    compact
                    onClick={() => navigate(`/habits/${selectedHabit.id}`)}
                  >
                    Full stats
                  </Button>
                  <Button
                    compact
                    variant="danger"
                    onClick={() => void trashHabit(selectedHabit)}
                  >
                    Move to bin
                  </Button>
                </div>
              </div>
            </Window>
          )}
        </div>

        <Suspense fallback={null}>
          <CheckInSheet
            open={Boolean(checkInTarget)}
            habit={checkInTarget}
            dateStr={selectedDate}
            completion={
              checkInTarget
                ? completions[`${checkInTarget.id}_${selectedDate}`]
                : undefined
            }
            onClose={() => setCheckInTarget(null)}
            onSaved={() => {
              setCheckInTarget(null);
            }}
          />
        </Suspense>

        <MilestoneOverlay
          open={Boolean(milestoneModal)}
          title={
            milestoneModal
              ? `${milestoneModal.habitName} — ${milestoneModal.streak}d`
              : ''
          }
          subtitle="quiet streak milestone reached."
          streak={milestoneModal?.streak ?? 0}
          onDismiss={() => setMilestoneModal(null)}
        />
      </div>
    </PullToSyncWrapper>
  );
};
