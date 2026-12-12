import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, getEffectiveDate, getWeekday } from '../lib/dates';
import { computeHabitStats, isHabitScheduledOnDate } from '../lib/streaks';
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--sp-3)' }}>
            <Window title="Completion Rate">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)' }}>
                <RollingNumber value={summary.rate} suffix="%" />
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
                  subtitle={`${h.category} · Rate: ${st.completionRate}% · Streak: ${st.currentStreak}d`}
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
