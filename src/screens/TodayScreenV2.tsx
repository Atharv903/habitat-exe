import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, formatHumanDate, getEffectiveDate } from '../lib/dates';
import { computeHabitStats, isHabitScheduledOnDate } from '../lib/streaks';
import { deleteCompletion, saveCompletion, saveHabit } from '../lib/sync';
import { moveHabitToBin, restoreHabitFromBin } from '../lib/recycleBin';
import { PixelIcon } from '../components/icons/PixelIcon';
import type { Habit } from '../types/habitat';
import {
  Badge,
  Button,
  ContextMenu,
  EmptyState,
  HeatmapCell,
  ListRow,
  PixelRing,
  Popover,
  ProgressBar,
  SearchField,
  Stepper,
  TagChip,
  Window,
} from '../ui';

const BLOCKS = ['morning', 'afternoon', 'evening', 'anytime'] as const;
type TimeBlock = (typeof BLOCKS)[number];

function currentBlock(): TimeBlock {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

export const TodayScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings, pushToast } = useHabitatStore();
  const effectiveToday = getEffectiveDate(new Date(), settings.rolloverHour);

  const [selectedDate, setSelectedDate] = useState(effectiveToday);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [openBlocks, setOpenBlocks] = useState<Record<TimeBlock, boolean>>(() => {
    const cur = currentBlock();
    return {
      morning: cur === 'morning',
      afternoon: cur === 'afternoon',
      evening: cur === 'evening',
      anytime: true,
    };
  });
  const [multiIds, setMultiIds] = useState<string[]>([]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(effectiveToday, i - 6)),
    [effectiveToday]
  );

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived && !h.trashedAt),
    [habits]
  );

  const categories = useMemo(() => {
    const s = new Set<string>();
    activeHabits.forEach((h) => h.category && s.add(h.category));
    return ['ALL', ...Array.from(s).sort()];
  }, [activeHabits]);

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

  const doneCount = scheduled.filter(
    (h) => completions[`${h.id}_${selectedDate}`]?.status === 'completed'
  ).length;
  const pct = scheduled.length > 0 ? Math.round((doneCount / scheduled.length) * 100) : 0;

  const nextUp = scheduled.find(
    (h) => completions[`${h.id}_${selectedDate}`]?.status !== 'completed'
  );

  const selectedHabit =
    activeHabits.find((h) => h.id === selectedHabitId) ?? nextUp ?? scheduled[0] ?? null;

  const completeHabit = async (h: Habit) => {
    const id = `${h.id}_${selectedDate}`;
    const existing = completions[id];
    if (existing?.status === 'completed') {
      await deleteCompletion(id);
      return;
    }
    await saveCompletion({
      id,
      habitId: h.id,
      date: selectedDate,
      status: 'completed',
      value: h.type === 'boolean' ? 1 : h.target,
      updatedAt: Date.now(),
    });
  };

  const skipHabit = async (h: Habit) => {
    await saveCompletion({
      id: `${h.id}_${selectedDate}`,
      habitId: h.id,
      date: selectedDate,
      status: 'skipped',
      value: 0,
      updatedAt: Date.now(),
    });
    pushToast({ title: 'Skipped', message: `${h.name} skipped for ${selectedDate}.` });
  };

  const stepHabit = async (h: Habit, val: number) => {
    const status = val >= h.target ? 'completed' : val > 0 ? 'partial' : 'missed';
    await saveCompletion({
      id: `${h.id}_${selectedDate}`,
      habitId: h.id,
      date: selectedDate,
      status,
      value: val,
      updatedAt: Date.now(),
    });
  };

  const trashHabit = async (h: Habit) => {
    await saveHabit(moveHabitToBin(h));
    setMenuOpenId(null);
    pushToast({
      title: 'Moved to Recycle Bin',
      message: `${h.name} kept for 30 days.`,
      actionLabel: 'Undo',
      onAction: () => {
        void saveHabit(restoreHabitFromBin(h));
      },
    } as never);
  };

  const toggleMulti = (id: string) =>
    setMultiIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const bulkComplete = async () => {
    for (const id of multiIds) {
      const h = activeHabits.find((x) => x.id === id);
      if (h) await completeHabit(h);
    }
    setMultiIds([]);
  };

  const renderHabitRow = (h: Habit) => {
    const comp = completions[`${h.id}_${selectedDate}`];
    const done = comp?.status === 'completed';
    const st = computeHabitStats(h, completions, effectiveToday, settings.weekStartsOn);
    return (
      <div key={h.id} style={{ position: 'relative' }}>
        <ListRow
          selected={selectedHabit?.id === h.id}
          accentColor={h.color}
          leading={
            <button
              type="button"
              className="ui-btn ui-btn--ghost ui-btn--compact"
              aria-label={`Select ${h.name}`}
              onClick={() => setSelectedHabitId(h.id)}
              style={{ minWidth: 28, padding: 2 }}
            >
              <PixelIcon name={h.icon} size={16} />
            </button>
          }
          title={
            <span
              style={{
                textDecoration: done ? 'line-through' : undefined,
                cursor: 'pointer',
              }}
              onClick={() => toggleMulti(h.id)}
            >
              {multiIds.includes(h.id) ? '[x] ' : ''}
              {h.name}
            </span>
          }
          subtitle={
            <span>
              {st.currentStreak > 0 ? `${st.currentStreak}d ` : ''}
              {'•'.repeat(Math.min(7, st.currentStreak))}
              {st.currentStreak === 0 ? '0d streak' : ''}
            </span>
          }
          trailing={
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)' }}>
              {h.type === 'count' ? (
                <Stepper
                  value={comp?.value ?? 0}
                  min={0}
                  max={h.target}
                  label={h.name}
                  onChange={(v) => void stepHabit(h, v)}
                />
              ) : (
                <Button
                  compact
                  variant={done ? 'secondary' : 'primary'}
                  onClick={() => void completeHabit(h)}
                >
                  {done ? 'Done' : h.type === 'timer' ? 'Log' : 'Check'}
                </Button>
              )}
              <Button
                compact
                variant="ghost"
                aria-label={`Actions for ${h.name}`}
                onClick={() => setMenuOpenId((cur) => (cur === h.id ? null : h.id))}
              >
                ...
              </Button>
            </div>
          }
        />
        {menuOpenId === h.id && (
          <div style={{ position: 'absolute', right: 4, top: '100%', zIndex: 'var(--z-popover)' as unknown as number }}>
            <Popover open>
              <ContextMenu
                items={[
                  { id: 'edit', label: 'Edit habit', onSelect: () => { setMenuOpenId(null); navigate(`/habits/${h.id}/edit`); } },
                  { id: 'inspect', label: 'Inspect stats', onSelect: () => { setMenuOpenId(null); navigate(`/habits/${h.id}`); } },
                  { id: 'skip', label: 'Skip day', onSelect: () => { setMenuOpenId(null); void skipHabit(h); } },
                  { id: 'bin', label: 'Move to Recycle Bin', danger: true, dividerBefore: true, onSelect: () => void trashHabit(h) },
                ]}
              />
            </Popover>
          </div>
        )}
      </div>
    );
  };

  const miniDays = useMemo(
    () => Array.from({ length: 28 }, (_, i) => addDays(effectiveToday, i - 27)),
    [effectiveToday]
  );

  return (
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 'var(--sp-1)' }}>
            {weekDates.map((d) => {
              const active = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedDate(d)}
                  className={`ui-cal-cell ${active ? 'ui-cal-cell--selected' : ''}`}
                >
                  <span style={{ fontWeight: 700 }}>{Number(d.split('-')[2])}</span>
                  <span>{d === effectiveToday ? 'NOW' : d.slice(5, 7)}</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
            <PixelRing percent={pct} size={58} />
            <div style={{ flex: 1, minWidth: 160, display: 'grid', gap: 'var(--sp-1)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)', fontWeight: 700 }}>
                {doneCount} of {scheduled.length} done ({pct}%)
                {scheduled.length > 0 && doneCount === scheduled.length ? ' — all clear.' : ''}
              </div>
              <ProgressBar value={doneCount} max={Math.max(1, scheduled.length)} segments={12} label="Daily progress" />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <SearchField value={search} onChange={setSearch} placeholder="Filter today..." />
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
        </div>
      </Window>

      {/* Master-Detail Grid (splits automatically on >= 1024px) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 'var(--sp-3)', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
          {nextUp && selectedDate === effectiveToday && (
            <Window title="Next Up" headerRight={<Badge tone="accent">{nextUp.timeBlock ?? 'anytime'}</Badge>}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-3)' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
                    {nextUp.name}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    {nextUp.category} · {nextUp.type}
                  </div>
                </div>
                <Button variant="primary" onClick={() => void completeHabit(nextUp)}>
                  Complete
                </Button>
              </div>
            </Window>
          )}

          {multiIds.length > 0 && (
            <Window title={`${multiIds.length} Selected`}>
              <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
                <Button compact variant="primary" onClick={() => void bulkComplete()}>
                  Mark done
                </Button>
                <Button compact onClick={() => setMultiIds([])}>
                  Clear
                </Button>
              </div>
            </Window>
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
          ) : (
            BLOCKS.map((blk) => {
              const items = scheduled.filter(
                (h) => (h.timeBlock ?? 'anytime') === blk
              );
              if (items.length === 0) return null;
              const isOpen = openBlocks[blk];
              return (
                <Window
                  key={blk}
                  title={`${blk[0].toUpperCase() + blk.slice(1)} (${items.length})`}
                  headerRight={
                    <Button
                      compact
                      variant="ghost"
                      onClick={() =>
                        setOpenBlocks((cur) => ({ ...cur, [blk]: !cur[blk] }))
                      }
                    >
                      {isOpen ? '-' : '+'}
                    </Button>
                  }
                >
                  {isOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                      {items.map(renderHabitRow)}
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
              <Button compact onClick={() => navigate(`/habits/${selectedHabit.id}/edit`)}>
                Edit
              </Button>
            }
          >
            <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                28-Day Mini Heatmap (dashed = untracked)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 'var(--sp-1)' }}>
                {miniDays.map((d) => {
                  const untracked = d < selectedHabit.startDate;
                  const c = completions[`${selectedHabit.id}_${d}`];
                  const level = untracked
                    ? 'untracked'
                    : c?.status === 'completed'
                      ? 4
                      : c?.status === 'partial'
                        ? 2
                        : 0;
                  return <HeatmapCell key={d} level={level} label={`${d}: ${untracked ? 'untracked' : c?.status ?? 'none'}`} />;
                })}
              </div>
              <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
                <Button compact variant="primary" onClick={() => void completeHabit(selectedHabit)}>
                  Toggle done
                </Button>
                <Button compact onClick={() => navigate(`/habits/${selectedHabit.id}`)}>
                  Full stats
                </Button>
                <Button compact variant="danger" onClick={() => void trashHabit(selectedHabit)}>
                  Move to bin
                </Button>
              </div>
            </div>
          </Window>
        )}
      </div>
    </div>
  );
};
