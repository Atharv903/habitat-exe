import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, getEffectiveDate, getWeekday } from '../lib/dates';
import { computeHabitStats, isHabitScheduledOnDate } from '../lib/streaks';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroHeatmap } from '../components/charts/RetroHeatmap';

type RangeDays = 7 | 30 | 365;

const DOW_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const InsightsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings } = useHabitatStore();
  const [range, setRange] = useState<RangeDays>(30);
  const isAmber = settings.theme === 'amber';
  const todayStr = getEffectiveDate(new Date(), settings.rolloverHour);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const summary = useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    const dowBuckets = Array.from({ length: 7 }, () => ({
      scheduled: 0,
      completed: 0,
    }));

    for (let i = 0; i < range; i++) {
      const d = addDays(todayStr, -i);
      const dow = getWeekday(d);
      for (const h of activeHabits) {
        if (isHabitScheduledOnDate(h, d)) {
          scheduled += 1;
          dowBuckets[dow].scheduled += 1;
          if (completions[`${h.id}_${d}`]?.status === 'completed') {
            completed += 1;
            dowBuckets[dow].completed += 1;
          }
        }
      }
    }

    const weekdayStats = dowBuckets.map((b, idx) => ({
      name: DOW_NAMES[idx],
      rate: b.scheduled > 0 ? Math.round((b.completed / b.scheduled) * 100) : 0,
      completed: b.completed,
    }));

    const bestDay = [...weekdayStats].sort((a, b) => b.rate - a.rate)[0];
    const rate = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;

    return { scheduled, completed, rate, weekdayStats, bestDay };
  }, [activeHabits, completions, range, todayStr]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window title="INSIGHTS.SYS — Phosphor Telemetry" icon="chart">
        <div
          style={{
            background: isAmber ? 'transparent' : '#0A0F0A',
            color: isAmber ? '#1A0F00' : '#33FF66',
            padding: 12,
            border: isAmber ? '2px solid #1A0F00' : '2px solid #1B6E32',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              borderBottom: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32',
              paddingBottom: 8,
              marginBottom: 10,
            }}
          >
            <div style={{ fontFamily: 'var(--font-terminal)', fontSize: 22 }}>
              &gt; SYSTEM DIAGNOSTICS [{range}D WINDOW]
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {([7, 30, 365] as RangeDays[]).map((r) => (
                <RetroButton
                  key={r}
                  compact
                  variant={range === r ? 'primary' : 'default'}
                  onClick={() => setRange(r)}
                >
                  {r === 7 ? 'Weekly' : r === 30 ? 'Monthly' : 'Yearly'}
                </RetroButton>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 8,
              marginBottom: 12,
            }}
          >
            <div style={{ border: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32', padding: 8 }}>
              <div style={{ fontSize: 11, color: isAmber ? '#5A3A00' : '#8BFFA8' }}>COMPLETION RATE</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{summary.rate}%</div>
            </div>
            <div style={{ border: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32', padding: 8 }}>
              <div style={{ fontSize: 11, color: isAmber ? '#5A3A00' : '#8BFFA8' }}>CHECK-INS</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>
                {summary.completed}/{summary.scheduled}
              </div>
            </div>
            <div style={{ border: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32', padding: 8 }}>
              <div style={{ fontSize: 11, color: isAmber ? '#5A3A00' : '#8BFFA8' }}>BEST WEEKDAY</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>
                {summary.bestDay ? `${summary.bestDay.name} (${summary.bestDay.rate}%)` : '--'}
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, color: isAmber ? '#5A3A00' : '#8BFFA8', marginBottom: 6 }}>
              WEEKDAY CONSISTENCY
            </div>
            <div style={{ display: 'grid', gap: 4 }}>
              {summary.weekdayStats.map((w) => (
                <div
                  key={w.name}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '38px 1fr 44px',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <span>{w.name}</span>
                  <div
                    style={{
                      height: 12,
                      background: isAmber ? 'transparent' : '#0F1C10',
                      border: isAmber ? '1px solid #1A0F00' : '1px solid #1B6E32',
                    }}
                  >
                    <div
                      className={isAmber ? 'dither-4' : undefined}
                      style={{
                        width: `${w.rate}%`,
                        height: '100%',
                        background: isAmber ? undefined : '#33FF66',
                      }}
                    />
                  </div>
                  <span style={{ textAlign: 'right' }}>{w.rate}%</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, color: isAmber ? '#5A3A00' : '#8BFFA8', marginBottom: 6 }}>
              OVERALL 20-WEEK HEATMAP
            </div>
            <RetroHeatmap
              endDate={todayStr}
              weeks={20}
              terminalStyle={!isAmber}
              amberStyle={isAmber}
              onSelectDate={() => navigate('/calendar')}
              getCell={(dateStr) => {
                const sched = activeHabits.filter((h) =>
                  isHabitScheduledOnDate(h, dateStr)
                );
                if (sched.length === 0) {
                  return { level: 0, label: `${dateStr}: no scheduled tasks` };
                }
                const done = sched.filter(
                  (h) => completions[`${h.id}_${dateStr}`]?.status === 'completed'
                ).length;
                const pct = done / sched.length;
                const level =
                  pct === 0
                    ? 0
                    : pct < 0.35
                      ? 1
                      : pct < 0.7
                        ? 2
                        : pct < 1
                          ? 3
                          : 4;
                return {
                  level,
                  label: `${dateStr}: ${done}/${sched.length} completed`,
                };
              }}
            />
          </div>
        </div>
      </Window>

      <Window title="Per-Habit Performance" icon="book">
        {activeHabits.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13 }}>
            No active habits to analyze yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {activeHabits.map((h) => {
              const st = computeHabitStats(
                h,
                completions,
                todayStr,
                settings.weekStartsOn
              );
              return (
                <div
                  key={h.id}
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
                    <strong>{h.name}</strong>
                    <div className="mono-stat" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Current: {st.currentStreak} | Best: {st.longestStreak} | Rate: {st.completionRate}%
                    </div>
                  </div>
                  <RetroButton
                    compact
                    onClick={() => navigate(`/habits/${h.id}`)}
                  >
                    Inspect
                  </RetroButton>
                </div>
              );
            })}
          </div>
        )}
      </Window>
    </div>
  );
};
