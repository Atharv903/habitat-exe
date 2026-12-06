import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { getEffectiveDate } from '../lib/dates';
import { computeHabitStats } from '../lib/streaks';
import { deleteHabit, saveHabit, saveHabitOrders } from '../lib/sync';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroInput, RetroSelect } from '../components/retro/RetroInput';
import { Dialog } from '../components/retro/Dialog';
import { PixelIcon } from '../components/icons/PixelIcon';
import { EmptyScene } from '../components/liminal/EmptyScene';
import { soundEngine } from '../lib/audio/SoundEngine';
import type { Habit } from '../types/habitat';

type SortMode = 'manual' | 'name' | 'streak';

export const AllHabitsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings, pushToast } = useHabitatStore();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('manual');
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Habit | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const todayStr = getEffectiveDate(new Date(), settings.rolloverHour);

  const categories = useMemo(() => {
    const s = new Set<string>();
    habits.forEach((h) => {
      if (h.category.trim()) s.add(h.category.trim());
    });
    return ['ALL', ...Array.from(s).sort()];
  }, [habits]);

  const visibleHabits = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = habits.filter((h) => {
      if (!showArchived && h.archived) return false;
      if (category !== 'ALL' && h.category !== category) return false;
      if (q && !h.name.toLowerCase().includes(q) && !h.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'streak') {
      return [...list].sort((a, b) => {
        const sa = computeHabitStats(a, completions, todayStr, settings.weekStartsOn).currentStreak;
        const sb = computeHabitStats(b, completions, todayStr, settings.weekStartsOn).currentStreak;
        return sb - sa;
      });
    }
    return list;
  }, [
    category,
    completions,
    habits,
    search,
    settings.weekStartsOn,
    showArchived,
    sortBy,
    todayStr,
  ]);

  const handleMove = async (habitId: string, dir: -1 | 1) => {
    const idx = habits.findIndex((h) => h.id === habitId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= habits.length) return;
    soundEngine.play('reorder_drop');
    const copy = [...habits];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    await saveHabitOrders(copy);
  };

  const handleDropOn = async (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const fromIdx = habits.findIndex((h) => h.id === dragId);
    const toIdx = habits.findIndex((h) => h.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    soundEngine.play('reorder_drop');
    const copy = [...habits];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDragId(null);
    await saveHabitOrders(copy);
  };

  const handleDuplicate = async (habit: Habit) => {
    const copy: Habit = {
      ...habit,
      id: `hab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${habit.name} (Copy)`,
      sortOrder: habits.length,
      archived: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveHabit(copy);
    pushToast({ title: 'Duplicated', message: `Created "${copy.name}".` });
  };

  const handleArchiveToggle = async (habit: Habit) => {
    await saveHabit({ ...habit, archived: !habit.archived });
    pushToast({
      title: habit.archived ? 'Restored' : 'Archived',
      message: `${habit.name} ${habit.archived ? 'restored to active list' : 'moved to archive'}.`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window
        title="All Habits"
        icon="book"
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
        <div style={{ display: 'grid', gap: 8 }}>
          <RetroInput
            aria-label="Search all habits"
            placeholder="Search by name or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: 8,
            }}
          >
            <RetroSelect
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Categories' : c}
                </option>
              ))}
            </RetroSelect>
            <RetroSelect
              label="Sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
            >
              <option value="manual">Manual Order</option>
              <option value="name">Name (A-Z)</option>
              <option value="streak">Highest Streak</option>
            </RetroSelect>
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 36,
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            <span>Show archived habits</span>
          </label>
        </div>
      </Window>

      {visibleHabits.length === 0 ? (
        <Window title="No Matching Records" icon="info">
          <div style={{ textAlign: 'center', padding: '12px 6px' }}>
            <EmptyScene variant="exit" theme={settings.theme} />
            <p style={{ margin: '10px 0' }}>
              No matching habits.
            </p>
            <RetroButton variant="primary" onClick={() => navigate('/habits/new')}>
              Create New Habit
            </RetroButton>
          </div>
        </Window>
      ) : (
        visibleHabits.map((habit) => {
          const stats = computeHabitStats(
            habit,
            completions,
            todayStr,
            settings.weekStartsOn
          );
          return (
            <div
              key={habit.id}
              draggable={sortBy === 'manual'}
              onDragStart={() => {
                soundEngine.play('reorder_pickup');
                setDragId(habit.id);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => void handleDropOn(habit.id)}
            >
              <Window
                title={habit.archived ? `${habit.name} [ARCHIVED]` : habit.name}
                icon={habit.icon}
                inactive={habit.archived}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <PixelIcon name={habit.icon} size={24} />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700 }}>
                        {habit.category || 'General'} • {habit.type.toUpperCase()}
                        {habit.isQuit ? ' • QUIT' : ''}
                      </div>
                      <div className="mono-stat" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Streak: {stats.currentStreak}{stats.streakUnit === 'weeks' ? 'w' : 'd'} | Best: {stats.longestStreak} | Rate: {stats.completionRate}%
                      </div>
                    </div>
                  </div>

                  {sortBy === 'manual' && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <RetroButton
                        compact
                        aria-label={`Move ${habit.name} up`}
                        onClick={() => void handleMove(habit.id, -1)}
                      >
                        ^
                      </RetroButton>
                      <RetroButton
                        compact
                        aria-label={`Move ${habit.name} down`}
                        onClick={() => void handleMove(habit.id, 1)}
                      >
                        v
                      </RetroButton>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <RetroButton
                    compact
                    variant="primary"
                    onClick={() => navigate(`/habits/${habit.id}`)}
                  >
                    Stats
                  </RetroButton>
                  <RetroButton
                    compact
                    onClick={() => navigate(`/habits/${habit.id}/edit`)}
                  >
                    Edit
                  </RetroButton>
                  <RetroButton
                    compact
                    onClick={() => void handleDuplicate(habit)}
                  >
                    Duplicate
                  </RetroButton>
                  <RetroButton
                    compact
                    onClick={() => void handleArchiveToggle(habit)}
                  >
                    {habit.archived ? 'Restore' : 'Archive'}
                  </RetroButton>
                  <RetroButton
                    compact
                    variant="danger"
                    onClick={() => setConfirmDelete(habit)}
                  >
                    Delete
                  </RetroButton>
                </div>
              </Window>
            </div>
          );
        })
      )}

      <Dialog
        open={Boolean(confirmDelete)}
        title="Confirm Habit Deletion"
        icon="warning"
        onClose={() => setConfirmDelete(null)}
        confirmLabel="Delete"
        dangerConfirm
        onConfirm={async () => {
          if (!confirmDelete) return;
          const target = confirmDelete;
          setConfirmDelete(null);
          await deleteHabit(target.id);
          pushToast({
            title: 'Habit Deleted',
            message: `${target.name} removed.`,
          });
        }}
      >
        <p style={{ margin: 0 }}>
          Delete <strong>{confirmDelete?.name}</strong>? This removes the habit
          from your active schedule.
        </p>
      </Dialog>
    </div>
  );
};
