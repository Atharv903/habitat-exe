import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, formatHumanDate, getEffectiveDate } from '../lib/dates';
import { computeHabitStats } from '../lib/streaks';
import { CheckInSheet, SKIP_REASONS } from '../components/habits/CheckInSheet';
import { PixelIcon } from '../components/icons/PixelIcon';
import {
  Badge,
  Button,
  EmptyState,
  HeatmapCell,
  type HeatmapLevel,
  ListRow,
  ProgressBar,
  Window,
} from '../ui';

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
      .filter((c) => c.habitId === habit.id && !c.deletedAt)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [completions, habit]);

  const heatmapDates = useMemo(
    () => Array.from({ length: 140 }, (_, i) => addDays(todayStr, i - 139)),
    [todayStr]
  );

  if (!habit) {
    return (
      <Window title="Record Not Found">
        <EmptyState
          scene="exit"
          theme={settings.theme}
          title="habit record not found."
          body="it may have been deleted or moved to the recycle bin."
          actionLabel="Back to Habits"
          onAction={() => navigate('/habits')}
        />
      </Window>
    );
  }

  const stats = computeHabitStats(
    habit,
    completions,
    todayStr,
    settings.weekStartsOn
  );

  const skipSummary = history
    .filter((e) => e.status === 'skipped' && e.skipReason)
    .reduce<Record<string, number>>((acc, e) => {
      if (e.skipReason) acc[e.skipReason] = (acc[e.skipReason] ?? 0) + 1;
      return acc;
    }, {});

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title={habit.name}
        headerRight={
          <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
            <Button compact onClick={() => setInspectDate(todayStr)}>
              Log Today
            </Button>
            <Button
              compact
              variant="primary"
              onClick={() => navigate(`/habits/${habit.id}/edit`)}
            >
              Edit
            </Button>
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
            <PixelIcon name={habit.icon} size={32} />
            <div style={{ display: 'grid', gap: 2 }}>
              <div style={{ display: 'flex', gap: 'var(--sp-1)', flexWrap: 'wrap', alignItems: 'center' }}>
                <Badge tone="accent">{habit.category || 'General'}</Badge>
                {habit.isQuit && <Badge>Quit / Avoid</Badge>}
                {stats.neverMissTwiceDue && <Badge tone="danger">Comeback Due</Badge>}
              </div>
              {habit.cue && (
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  Cue: {habit.cue}
                </div>
              )}
              {habit.description && (
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>
                  {habit.description}
                </div>
              )}
            </div>
          </div>

          {/* Habit Strength Bar */}
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)' }}>
              <span>HABIT STRENGTH (EMA SCORE)</span>
              <span>{stats.habitStrength}%</span>
            </div>
            <ProgressBar
              value={stats.habitStrength}
              max={100}
              segments={16}
              label="Habit strength score"
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))',
              gap: 'var(--sp-2)',
            }}
          >
            <div className="ui-window" style={{ padding: 'var(--sp-2)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>CURRENT</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>
                {stats.currentStreak}{stats.streakUnit === 'weeks' ? 'w' : 'd'}
              </div>
            </div>
            <div className="ui-window" style={{ padding: 'var(--sp-2)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>LONGEST</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>
                {stats.longestStreak}{stats.streakUnit === 'weeks' ? 'w' : 'd'}
              </div>
            </div>
            <div className="ui-window" style={{ padding: 'var(--sp-2)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>RATE</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>
                {stats.completionRate}%
              </div>
            </div>
            <div className="ui-window" style={{ padding: 'var(--sp-2)' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>VOLUME</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>
                {stats.totalVolume}{habit.unit ? ` ${habit.unit}` : ''}
              </div>
            </div>
          </div>

          {habit.elasticTiers && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
              <Badge>Mini: {habit.elasticTiers.mini}</Badge>
              <Badge tone="accent">Normal: {habit.elasticTiers.normal}</Badge>
              <Badge tone="success">Elite: {habit.elasticTiers.elite}</Badge>
            </div>
          )}
        </div>
      </Window>

      <Window title="20-Week Activity (tap day to backfill or edit)">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(20, minmax(0, 1fr))', gap: 3 }}>
          {heatmapDates.map((d) => {
            const untracked = d < habit.startDate;
            const c = completions[`${habit.id}_${d}`];
            let level: HeatmapLevel = 0;
            if (untracked) level = 'untracked';
            else if (c?.status === 'completed') level = c.effortTier === 'elite' ? 4 : c.effortTier === 'mini' ? 2 : 4;
            else if (c?.status === 'partial') level = 2;
            else if (c?.status === 'skipped') level = 1;
            return (
              <HeatmapCell
                key={d}
                level={level}
                defrag={Boolean(settings.defragHeatmap)}
                label={`${d}: ${untracked ? 'untracked' : c?.status ?? 'empty'}`}
                onClick={() => setInspectDate(d)}
              />
            );
          })}
        </div>
      </Window>

      {Object.keys(skipSummary).length > 0 && (
        <Window title="Skip Patterns">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
            {Object.entries(skipSummary).map(([reason, count]) => {
              const label = SKIP_REASONS.find((r) => r.value === reason)?.label ?? reason;
              return <Badge key={reason}>{label}: {count}</Badge>;
            })}
          </div>
        </Window>
      )}

      <Window title={`Check-In History (${history.length})`}>
        {history.length === 0 ? (
          <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
            No logged entries yet. Tap any cell above or &quot;Log Today&quot; to begin.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            {history.slice(0, 30).map((entry) => (
              <ListRow
                key={entry.id}
                title={`${formatHumanDate(entry.date)} — ${entry.status.toUpperCase()}${entry.effortTier ? ` (${entry.effortTier})` : ''}`}
                subtitle={[
                  entry.mood ? `[${entry.mood}]` : '',
                  entry.skipReason ? `reason: ${entry.skipReason}` : '',
                  entry.note ?? '',
                ]
                  .filter(Boolean)
                  .join(' · ') || `value: ${entry.value}`}
                trailing={
                  <Button compact onClick={() => setInspectDate(entry.date)}>
                    Edit
                  </Button>
                }
              />
            ))}
          </div>
        )}
      </Window>

      <CheckInSheet
        open={Boolean(inspectDate)}
        habit={habit}
        dateStr={inspectDate ?? todayStr}
        completion={inspectDate ? completions[`${habit.id}_${inspectDate}`] : undefined}
        onClose={() => setInspectDate(null)}
      />
    </div>
  );
};
