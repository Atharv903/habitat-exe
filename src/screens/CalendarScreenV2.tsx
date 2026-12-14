import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, formatHumanDate, getEffectiveDate, getMonthGridDays, getWeekStart, pad2 } from '../lib/dates';
import { isHabitActiveOnDate, isHabitScheduledOnDate } from '../lib/streaks';
import { saveCompletion } from '../lib/sync';
import { feedbackOrchestrator, getThemeTransition } from '../shared/motion';
import { Badge, Button, CalendarCell, ListRow, SegmentedControl, Window } from '../ui';

const WEEKDAYS_SUN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_MON = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function readNotes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem('habitat_daily_notes_v1') || '{}');
  } catch {
    return {};
  }
}

export const CalendarScreenV2: React.FC = () => {
  const navigate = useNavigate();
  const { habits, completions, settings } = useHabitatStore();
  const today = getEffectiveDate(new Date(), settings.rolloverHour);
  const [initY, initM] = today.split('-').map(Number);

  const [year, setYear] = useState(initY);
  const [monthIndex, setMonthIndex] = useState((initM || 1) - 1);
  const [selectedDate, setSelectedDate] = useState(today);
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const notes = useMemo(() => readNotes(), []);

  const monthPrefix = `${year}-${pad2(monthIndex + 1)}`;
  const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const gridDays = useMemo(() => {
    if (mode === 'week') {
      const ws = getWeekStart(selectedDate, settings.weekStartsOn);
      return Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    }
    return getMonthGridDays(year, monthIndex, settings.weekStartsOn);
  }, [mode, monthIndex, selectedDate, settings.weekStartsOn, year]);

  const headers = settings.weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived && !h.trashedAt),
    [habits]
  );

  const selectedDayHabits = activeHabits.filter((h) =>
    isHabitActiveOnDate(h, selectedDate)
  );

  const shiftMonth = (delta: number) => {
    const d = new Date(year, monthIndex + delta, 1);
    setYear(d.getFullYear());
    setMonthIndex(d.getMonth());
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 'var(--sp-3)', alignItems: 'start' }}>
      <Window
        title={`Calendar — ${monthLabel}`}
        headerRight={
          <SegmentedControl
            ariaLabel="Calendar view"
            options={[
              { value: 'month', label: 'Month' },
              { value: 'week', label: 'Week' },
            ]}
            value={mode}
            onChange={setMode}
          />
        }
      >
        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--sp-2)' }}>
            <Button compact onClick={() => shiftMonth(-1)}>&lt; Prev</Button>
            <Button
              compact
              onClick={() => {
                const [y, m] = today.split('-').map(Number);
                setYear(y);
                setMonthIndex((m || 1) - 1);
                setSelectedDate(today);
              }}
            >
              Today
            </Button>
            <Button compact onClick={() => shiftMonth(1)}>Next &gt;</Button>
          </div>

          <m.div
            key={`${monthPrefix}-${mode}`}
            initial={{ opacity: 0.45, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={getThemeTransition(settings.theme, 'snappy', settings.reduceMotion, 1)}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 'var(--sp-1)' }}
          >
            {headers.map((h) => (
              <div key={h} style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', fontWeight: 700 }}>
                {h}
              </div>
            ))}
            {gridDays.map((dateStr) => {
              const sched = activeHabits.filter((h) => isHabitScheduledOnDate(h, dateStr));
              const done = sched.filter((h) => completions[`${h.id}_${dateStr}`]?.status === 'completed').length;
              return (
                <CalendarCell
                  key={dateStr}
                  dayNumber={Number(dateStr.split('-')[2])}
                  ratioText={sched.length > 0 ? `${done}/${sched.length}` : undefined}
                  selected={dateStr === selectedDate}
                  outside={mode === 'month' && !dateStr.startsWith(monthPrefix)}
                  hasNote={Boolean(notes[dateStr]?.trim())}
                  ariaLabel={`${dateStr}: ${done} of ${sched.length} completed`}
                  onClick={() => {
                    feedbackOrchestrator.triggerStepperTick(0.5);
                    setSelectedDate(dateStr);
                  }}
                />
              );
            })}
          </m.div>

          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            Dot marker = daily note saved. Tap any day to inspect or backfill.
          </div>
        </div>
      </Window>

      <Window
        title={`Day Inspector — ${formatHumanDate(selectedDate)}`}
        headerRight={
          <Button compact onClick={() => navigate('/notepad')}>Note</Button>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
          {notes[selectedDate] && (
            <div style={{ padding: 'var(--sp-2)', background: 'var(--bg-well)', boxShadow: 'var(--elev-sunken)', fontSize: 'var(--fs-sm)' }}>
              <strong>Note:</strong> {notes[selectedDate]}
            </div>
          )}
          {selectedDayHabits.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
              No active habits on this date.
            </p>
          ) : (
            selectedDayHabits.map((h) => {
              const c = completions[`${h.id}_${selectedDate}`];
              const isDone = c?.status === 'completed';
              return (
                <ListRow
                  key={h.id}
                  title={h.name}
                  subtitle={c ? `${c.status} (${c.value})` : 'unlogged'}
                  trailing={
                    isDone ? (
                      <Badge tone="success">Done</Badge>
                    ) : (
                      <Button
                        compact
                        variant="primary"
                        onClick={(e) => {
                          feedbackOrchestrator.triggerCheckIn({ habitId: h.id, streak: 1, clientX: e.clientX });
                          void saveCompletion({
                            id: `${h.id}_${selectedDate}`,
                            habitId: h.id,
                            date: selectedDate,
                            status: 'completed',
                            value: h.type === 'boolean' ? 1 : h.target,
                            updatedAt: Date.now(),
                          });
                        }}
                      >
                        Backfill
                      </Button>
                    )
                  }
                />
              );
            })
          )}
        </div>
      </Window>
    </div>
  );
};
