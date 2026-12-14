import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, getEffectiveDate } from '../lib/dates';
import { computeHabitStats } from '../lib/streaks';
import { saveHabit, saveHabitOrders, saveSettings } from '../lib/sync';
import { moveHabitToBin, restoreHabitFromBin } from '../lib/recycleBin';
import { feedbackOrchestrator, getThemeTransition } from '../shared/motion';
import { PixelIcon } from '../components/icons/PixelIcon';
import type { Habit } from '../types/habitat';
import {
  Badge,
  Button,
  ContextMenu,
  EmptyState,
  ListRow,
  Popover,
  SearchField,
  SegmentedControl,
  TagChip,
  Window,
} from '../ui';

export const AllHabitsScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings, pushToast } = useHabitatStore();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [category, setCategory] = useState('ALL');
  const [dragId, setDragId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const todayStr = getEffectiveDate(new Date(), settings.rolloverHour);
  const active = useMemo(
    () => habits.filter((h) => !h.archived && !h.trashedAt),
    [habits]
  );

  const categories = useMemo(() => {
    const s = new Set<string>();
    active.forEach((h) => h.category && s.add(h.category));
    return ['ALL', ...Array.from(s).sort()];
  }, [active]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return active.filter((h) => {
      if (category !== 'ALL' && h.category !== category) return false;
      if (q && !h.name.toLowerCase().includes(q) && !h.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [active, category, search]);

  const handleDropOn = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const fromIdx = habits.findIndex((h) => h.id === dragId);
    const toIdx = habits.findIndex((h) => h.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...habits];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDragId(null);
    feedbackOrchestrator.triggerDrag('drop');
    await saveHabitOrders(copy);
  };

  const handleBin = async (h: Habit) => {
    feedbackOrchestrator.triggerTrash('delete');
    await saveHabit(moveHabitToBin(h));
    setMenuOpenId(null);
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

  const togglePauseHabit = async (h: Habit) => {
    const isPaused = Boolean(h.pausedUntil && h.pausedUntil > todayStr);
    const nextPaused = isPaused ? undefined : addDays(todayStr, 7);
    await saveHabit({
      ...h,
      pausedUntil: nextPaused,
      pauseReason: isPaused ? undefined : 'Vacation pause',
      updatedAt: Number(new Date()),
    });
    setMenuOpenId(null);
    pushToast({
      title: isPaused ? 'Habit resumed' : 'Vacation pause active',
      message: isPaused ? `${h.name} resumed.` : `${h.name} paused until ${nextPaused}.`,
    });
  };

  const toggleSel = (id: string) =>
    setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const bulkBin = async () => {
    for (const id of selectedIds) {
      const h = active.find((x) => x.id === id);
      if (h) await saveHabit(moveHabitToBin(h));
    }
    setSelectedIds([]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title={`Habits Library (${visible.length})`}
        headerRight={
          <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
            <Button compact onClick={() => navigate('/recycle-bin')}>Bin</Button>
            <Button compact variant="primary" onClick={() => navigate('/habits/new')}>+ New</Button>
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <SearchField value={search} onChange={setSearch} placeholder="Search library..." />
            </div>
            <SegmentedControl
              ariaLabel="View mode"
              options={[
                { value: 'list', label: 'List' },
                { value: 'grid', label: 'Grid' },
              ]}
              value={view}
              onChange={setView}
            />
            <SegmentedControl
              ariaLabel="Density"
              options={[
                { value: 'comfortable', label: 'Comfy' },
                { value: 'compact', label: 'Compact' },
              ]}
              value={settings.density ?? 'comfortable'}
              onChange={(d) => void saveSettings({ density: d })}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
            {categories.map((c) => (
              <TagChip key={c} label={c === 'ALL' ? 'All Folders' : c} selected={category === c} onClick={() => setCategory(c)} />
            ))}
          </div>
          {selectedIds.length > 0 && (
            <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'center' }}>
              <Badge tone="accent">{selectedIds.length} selected</Badge>
              <Button compact variant="danger" onClick={() => void bulkBin()}>Move to Bin</Button>
              <Button compact onClick={() => setSelectedIds([])}>Clear</Button>
            </div>
          )}
        </div>
      </Window>

      {visible.length === 0 ? (
        <Window title="Empty Folder">
          <EmptyState
            scene="exit"
            theme={settings.theme}
            title="no habits in this view."
            body="create a new habit or check the recycle bin."
            actionLabel="Create Habit"
            onAction={() => navigate('/habits/new')}
          />
        </Window>
      ) : view === 'grid' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 140px), 1fr))', gap: 'var(--sp-2)' }}>
          {visible.map((h) => {
            const st = computeHabitStats(h, completions, todayStr, settings.weekStartsOn);
            return (
              <button
                key={h.id}
                type="button"
                className="ui-window"
                onClick={() => navigate(`/habits/${h.id}`)}
                style={{ textAlign: 'center', padding: 'var(--sp-3)', gap: 'var(--sp-1)', alignItems: 'center', cursor: 'pointer' }}
              >
                <PixelIcon name={h.icon} size={32} />
                <div style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: 'var(--fs-sm)' }}>{h.name}</div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <Badge>{st.currentStreak}d</Badge>
                  <Badge tone="accent">STR {st.habitStrength}%</Badge>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
          <AnimatePresence initial={false}>
            {visible.map((h) => {
              const st = computeHabitStats(h, completions, todayStr, settings.weekStartsOn);
              const isPaused = Boolean(h.pausedUntil && h.pausedUntil > todayStr);
              return (
                <m.div
                  key={h.id}
                  draggable
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 36 }}
                  transition={getThemeTransition(settings.theme, 'snappy', settings.reduceMotion, 1)}
                  onDragStart={() => {
                    feedbackOrchestrator.triggerDrag('pickup');
                    setDragId(h.id);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => void handleDropOn(h.id)}
                  style={{ position: 'relative' }}
                >
                  <ListRow
                    selected={selectedIds.includes(h.id)}
                    accentColor={h.color}
                    leading={
                      <span
                        style={{ cursor: 'grab', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)', padding: '0 4px' }}
                        title="Drag to reorder"
                        onClick={() => toggleSel(h.id)}
                      >
                        ::
                      </span>
                    }
                    title={
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>{h.name}</span>
                        {h.isQuit && <Badge>Quit</Badge>}
                        {h.elasticTiers && <Badge tone="accent">Elastic</Badge>}
                      </span>
                    }
                    subtitle={`${h.category} · ${h.type} · ${st.currentStreak}d streak · STR ${st.habitStrength}% · ${st.completionRate}%${h.cue ? ` · after ${h.cue}` : ''}${isPaused ? ` · Paused until ${h.pausedUntil}` : ''}`}
                    trailing={
                      <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
                        <Button compact onClick={() => navigate(`/habits/${h.id}`)}>Stats</Button>
                        <Button
                          compact
                          variant="ghost"
                          aria-label={`More actions for ${h.name}`}
                          onClick={() => setMenuOpenId((c) => (c === h.id ? null : h.id))}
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
                            { id: 'edit', label: 'Edit', onSelect: () => { setMenuOpenId(null); navigate(`/habits/${h.id}/edit`); } },
                            { id: 'pin', label: h.pinned ? 'Unpin from Start' : 'Pin to Start', onSelect: () => { setMenuOpenId(null); void saveHabit({ ...h, pinned: !h.pinned }); } },
                            { id: 'pause', label: isPaused ? 'Resume from pause' : 'Pause 7 days (Vacation)', onSelect: () => void togglePauseHabit(h) },
                            { id: 'bin', label: 'Move to Recycle Bin', danger: true, dividerBefore: true, onSelect: () => void handleBin(h) },
                          ]}
                        />
                      </Popover>
                    </div>
                  )}
                </m.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
