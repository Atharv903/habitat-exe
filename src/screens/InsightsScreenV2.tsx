import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, getEffectiveDate, getWeekday } from '../lib/dates';
import {
  computeHabitStats,
  computeMoodCorrelations,
  computeRollingWeeklyTrend,
  isHabitScheduledOnDate,
} from '../lib/streaks';
import { saveHabit, saveSettings } from '../lib/sync';
import { RollingNumber, computeStaggerDelayMs, feedbackOrchestrator } from '../shared/motion';
import {
  Badge,
  Button,
  HeatmapCell,
  type HeatmapLevel,
  ListRow,
  ProgressBar,
  SegmentedControl,
  Tabs,
  Toggle,
  Window,
} from '../ui';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const InsightsScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings, pushToast } = useHabitatStore();
  const [tab, setTab] = useState<'analytics' | 'taskmgr'>('analytics');
  const [range, setRange] = useState<'7' | '30' | '365'>('30');
  const defrag = Boolean(settings.defragHeatmap);

  const today = getEffectiveDate(new Date(), settings.rolloverHour);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived && !h.trashedAt),
    [habits]
  );

  const daysBack = Number(range);
  const summary = useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    const dowBuckets = Array.from({ length: 7 }, () => ({ s: 0, c: 0 }));

    for (let i = 0; i < daysBack; i++) {
      const d = addDays(today, -i);
      const dow = getWeekday(d);
      for (const h of activeHabits) {
        if (isHabitScheduledOnDate(h, d)) {
          scheduled += 1;
          dowBuckets[dow].s += 1;
          if (completions[`${h.id}_${d}`]?.status === 'completed') {
            completed += 1;
            dowBuckets[dow].c += 1;
          }
        }
      }
    }
    const rate = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
    const weekdayRates = dowBuckets.map((b, i) => ({
      name: DOW[i],
      rate: b.s > 0 ? Math.round((b.c / b.s) * 100) : 0,
    }));
    const bestDay = [...weekdayRates].sort((a, b) => b.rate - a.rate)[0];
    return { scheduled, completed, rate, weekdayRates, bestDay };
  }, [activeHabits, completions, daysBack, today]);

  const avgStrength = useMemo(() => {
    if (activeHabits.length === 0) return 0;
    const sum = activeHabits.reduce(
      (acc, h) =>
        acc + computeHabitStats(h, completions, today, settings.weekStartsOn).habitStrength,
      0
    );
    return Math.round(sum / activeHabits.length);
  }, [activeHabits, completions, settings.weekStartsOn, today]);

  const rollingTrend = useMemo(
    () =>
      computeRollingWeeklyTrend(
        activeHabits,
        completions,
        today,
        12,
        settings.weekStartsOn
      ),
    [activeHabits, completions, settings.weekStartsOn, today]
  );

  const correlations = useMemo(
    () => computeMoodCorrelations(activeHabits, completions, today, daysBack),
    [activeHabits, completions, daysBack, today]
  );

  const heatmapDates = useMemo(
    () => Array.from({ length: 140 }, (_, i) => addDays(today, i - 139)),
    [today]
  );

  const earliestStart = useMemo(() => {
    if (activeHabits.length === 0) return today;
    return activeHabits.reduce((min, h) => (h.startDate < min ? h.startDate : min), today);
  }, [activeHabits, today]);

  const toggleTaskPause = async (habitId: string) => {
    const h = activeHabits.find((x) => x.id === habitId);
    if (!h) return;
    const isPaused = Boolean(h.pausedUntil && h.pausedUntil > today);
    if (isPaused) {
      feedbackOrchestrator.triggerTrash('restore');
      await saveHabit({ ...h, pausedUntil: undefined, pauseReason: undefined, updatedAt: Number(new Date()) });
      pushToast({ title: 'Task resumed', message: `${h.name} resumed.` });
      return;
    }
    const resume = addDays(today, 7);
    feedbackOrchestrator.triggerTrash('delete');
    await saveHabit({ ...h, pausedUntil: resume, pauseReason: 'Task Manager pause', updatedAt: Number(new Date()) });
    pushToast({ title: 'Task paused', message: `${h.name} paused until ${resume}.` });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title="INSIGHTS.SYS — Diagnostics & Task Manager"
        headerRight={
          <Toggle
            checked={defrag}
            onChange={(v) => void saveSettings({ defragHeatmap: v })}
            label="Defrag blocks"
          />
        }
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)' }}>
          <Tabs
            ariaLabel="Insights mode"
            items={[
              { id: 'analytics', label: 'Analytics' },
              { id: 'taskmgr', label: 'Task Manager' },
            ]}
            activeId={tab}
            onChange={setTab}
          />
          <SegmentedControl
            ariaLabel="Date window"
            options={[
              { value: '7', label: '7D' },
              { value: '30', label: '30D' },
              { value: '365', label: '1Y' },
            ]}
            value={range}
            onChange={setRange}
          />
        </div>
      </Window>

      {tab === 'analytics' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 'var(--sp-3)' }}>
            <Window title="Completion Rate">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.rate} suffix="%" />
              </div>
            </Window>
            <Window title="Avg Strength">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={avgStrength} suffix="%" />
              </div>
            </Window>
            <Window title="Check-Ins">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.completed} />/{summary.scheduled}
              </div>
            </Window>
            <Window title="Best Weekday">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                {summary.bestDay ? `${summary.bestDay.name} (${summary.bestDay.rate}%)` : '--'}
              </div>
            </Window>
          </div>

          <Window title="12-Week Rolling Trend">
            <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                  gap: 4,
                  padding: 'var(--sp-2)',
                  background: 'var(--bg-well)',
                  boxShadow: 'var(--elev-sunken)',
                  alignItems: 'end',
                }}
                role="img"
                aria-label="12-week completion rate trend"
              >
                {rollingTrend.map((pt) => {
                  const h = Math.max(4, Math.round((pt.rate / 100) * 76));
                  return (
                    <div
                      key={pt.weekStart}
                      title={`${pt.weekStart}: ${pt.rate}% (${pt.completed}/${pt.scheduled})`}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: 76,
                          display: 'flex',
                          alignItems: 'flex-end',
                          borderBottom: '1px solid var(--border-shadow)',
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            height: `${h}px`,
                            background: 'var(--ui-accent)',
                          }}
                        />
                      </div>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 9,
                          lineHeight: 1,
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'clip',
                          maxWidth: '100%',
                        }}
                      >
                        {pt.weekStart.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                <span>oldest: {rollingTrend[0]?.rate ?? 0}%</span>
                <span>latest: {rollingTrend[rollingTrend.length - 1]?.rate ?? 0}%</span>
              </div>
            </div>
          </Window>

          <Window title="20-Week Responsive Heatmap (dashed = untracked before startDate)">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(20, minmax(0, 1fr))', gap: 3 }}>
              {heatmapDates.map((d, idx) => {
                let level: HeatmapLevel = 'untracked';
                let label = `${d}: untracked`;
                if (d >= earliestStart) {
                  const sched = activeHabits.filter((h) => isHabitScheduledOnDate(h, d));
                  if (sched.length === 0) {
                    level = 0;
                    label = `${d}: no scheduled tasks`;
                  } else {
                    const done = sched.filter((h) => completions[`${h.id}_${d}`]?.status === 'completed').length;
                    const r = done / sched.length;
                    level = r === 0 ? 0 : r < 0.35 ? 1 : r < 0.7 ? 2 : r < 1 ? 3 : 4;
                    label = `${d}: ${done}/${sched.length}`;
                  }
                }
                const delaySec = computeStaggerDelayMs(Math.floor(idx / 7), 20, 240) / 1000;
                return (
                  <m.div
                    key={`${range}-${d}`}
                    initial={settings.reduceMotion ? { opacity: 0.6 } : { opacity: 0, scale: 0.82 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.14, delay: delaySec }}
                  >
                    <HeatmapCell level={level} label={label} defrag={defrag} onClick={() => navigate('/calendar')} />
                  </m.div>
                );
              })}
            </div>
          </Window>

          <Window title="Weekday Consistency">
            <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
              {summary.weekdayRates.map((w) => (
                <div key={w.name} style={{ display: 'grid', gridTemplateColumns: '44px 1fr 44px', alignItems: 'center', gap: 'var(--sp-2)' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)' }}>{w.name}</span>
                  <ProgressBar value={w.rate} max={100} segments={14} label={w.name} />
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', textAlign: 'right' }}>{w.rate}%</span>
                </div>
              ))}
            </div>
          </Window>

          <Window title="Mood & Skip Bottlenecks">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 'var(--sp-3)' }}>
              <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', fontWeight: 700 }}>
                  Completed by Mood
                </div>
                {correlations.moodCounts.length === 0 ? (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    no mood tags logged in this window yet.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
                    {correlations.moodCounts.map((mItem) => (
                      <Badge key={mItem.mood}>
                        {mItem.mood}: {mItem.completed}/{mItem.total}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', fontWeight: 700 }}>
                  Intentional Skip Reasons
                </div>
                {correlations.skipReasons.length === 0 ? (
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    no skip reasons recorded in this window.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
                    {correlations.skipReasons.map((s) => (
                      <Badge key={s.reason}>
                        {s.reason}: {s.count}x
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Window>
        </>
      ) : (
        <Window title="HABITAT Task Manager — Active Processes">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            {activeHabits.map((h) => {
              const st = computeHabitStats(h, completions, today, settings.weekStartsOn);
              const isPaused = Boolean(h.pausedUntil && h.pausedUntil > today);
              return (
                <ListRow
                  key={h.id}
                  title={`${h.name}.exe`}
                  subtitle={`${h.category} · STR ${st.habitStrength}% · Rate: ${st.completionRate}% · Streak: ${st.currentStreak}d`}
                  trailing={
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                      <Badge tone={isPaused ? 'default' : 'success'}>
                        {isPaused ? `Paused ${h.pausedUntil}` : 'Running'}
                      </Badge>
                      <Button
                        compact
                        variant={isPaused ? 'primary' : 'danger'}
                        onClick={() => void toggleTaskPause(h.id)}
                      >
                        {isPaused ? 'Resume' : 'End task'}
                      </Button>
                    </div>
                  }
                />
              );
            })}
          </div>
        </Window>
      )}
    </div>
  );
};
