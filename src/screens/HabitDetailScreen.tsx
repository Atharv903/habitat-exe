import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { formatHumanDate, getEffectiveDate } from '../lib/dates';
import { computeHabitStats } from '../lib/streaks';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroHeatmap } from '../components/charts/RetroHeatmap';
import { CheckInSheet } from '../components/habits/CheckInSheet';
import { PixelIcon } from '../components/icons/PixelIcon';

export const HabitDetailScreen: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { habits, completions, settings } = useHabitatStore();
  const [inspectDate, setInspectDate] = useState<string | null>(null);

  const habit = habits.find((h) => h.id === id);
  const todayStr = getEffectiveDate(new Date(), settings.rolloverHour);

  const history = useMemo(() => {
    if (!habit) return [];
    return Object.values(completions)
      .filter((c) => c.habitId === habit.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [completions, habit]);

  if (!habit) {
    return (
      <Window title="Record Not Found" icon="warning">
        <p style={{ marginTop: 0 }}>This habit record could not be located.</p>
        <RetroButton onClick={() => navigate('/habits')}>Back to Habits</RetroButton>
      </Window>
    );
  }

  const stats = computeHabitStats(
    habit,
    completions,
    todayStr,
    settings.weekStartsOn
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window
        title={habit.name}
        icon={habit.icon}
        headerRight={
          <RetroButton
            compact
            onClick={() => navigate(`/habits/${habit.id}/edit`)}
          >
            Edit
          </RetroButton>
        }
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <PixelIcon name={habit.icon} size={32} />
          <div>
            <div style={{ fontWeight: 700 }}>{habit.category || 'General'}</div>
            {habit.description && (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {habit.description}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
            gap: 8,
          }}
        >
          <div className="retro-sunken">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>CURRENT</div>
            <div className="mono-stat" style={{ fontSize: 20, fontWeight: 700 }}>
              {stats.currentStreak}
              {stats.streakUnit === 'weeks' ? 'w' : 'd'}
            </div>
          </div>
          <div className="retro-sunken">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>LONGEST</div>
            <div className="mono-stat" style={{ fontSize: 20, fontWeight: 700 }}>
              {stats.longestStreak}
              {stats.streakUnit === 'weeks' ? 'w' : 'd'}
            </div>
          </div>
          <div className="retro-sunken">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>RATE</div>
            <div className="mono-stat" style={{ fontSize: 20, fontWeight: 700 }}>
              {stats.completionRate}%
            </div>
          </div>
          <div className="retro-sunken">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>TOTAL</div>
            <div className="mono-stat" style={{ fontSize: 20, fontWeight: 700 }}>
              {stats.totalCompletions}
            </div>
          </div>
        </div>
      </Window>

      <Window title="16-Week Activity Heatmap (tap any cell to edit)" icon="calendar">
        <RetroHeatmap
          endDate={todayStr}
          weeks={16}
          onSelectDate={(d) => setInspectDate(d)}
          getCell={(dateStr) => {
            const c = completions[`${habit.id}_${dateStr}`];
            if (!c) return { level: 0, label: `${dateStr}: empty` };
            if (c.status === 'completed')
              return { level: 4, label: `${dateStr}: completed` };
            if (c.status === 'partial')
              return { level: 2, label: `${dateStr}: partial` };
            if (c.status === 'skipped')
              return { level: 1, label: `${dateStr}: skipped` };
            return { level: 0, label: `${dateStr}: missed` };
          }}
        />
      </Window>

      <Window title={`Check-In History (${history.length})`} icon="book">
        {history.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
            No logged entries yet. Tap any heatmap cell above to backfill.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {history.slice(0, 30).map((entry) => (
              <div
                key={entry.id}
                className="retro-sunken"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div className="mono-stat" style={{ fontSize: 13, fontWeight: 700 }}>
                    {formatHumanDate(entry.date)} — {entry.status.toUpperCase()}
                  </div>
                  {(entry.note || entry.mood) && (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {entry.mood ? `[${entry.mood}] ` : ''}
                      {entry.note}
                    </div>
                  )}
                </div>
                <RetroButton compact onClick={() => setInspectDate(entry.date)}>
                  Edit
                </RetroButton>
              </div>
            ))}
          </div>
        )}
      </Window>

      <CheckInSheet
        open={Boolean(inspectDate)}
        habit={habit}
        dateStr={inspectDate ?? todayStr}
        completion={
          inspectDate ? completions[`${habit.id}_${inspectDate}`] : undefined
        }
        onClose={() => setInspectDate(null)}
      />
    </div>
  );
};
