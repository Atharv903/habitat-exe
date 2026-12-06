import React, { useMemo, useState } from 'react';
import { useHabitatStore } from '../store/useHabitatStore';
import {
  formatHumanDate,
  getEffectiveDate,
  getMonthGridDays,
  pad2,
} from '../lib/dates';
import { isHabitActiveOnDate, isHabitScheduledOnDate } from '../lib/streaks';
import { saveCompletion } from '../lib/sync';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { CheckInSheet } from '../components/habits/CheckInSheet';
import { PixelIcon } from '../components/icons/PixelIcon';
import type { Habit } from '../types/habitat';

const WEEKDAYS_SUN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_MON = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export const CalendarScreen: React.FC = () => {
  const { habits, completions, settings } = useHabitatStore();
  const effectiveToday = getEffectiveDate(new Date(), settings.rolloverHour);
  const [initY, initM] = effectiveToday.split('-').map(Number);

  const [year, setYear] = useState(initY);
  const [monthIndex, setMonthIndex] = useState((initM || 1) - 1);
  const [selectedDate, setSelectedDate] = useState(effectiveToday);
  const [sheetHabit, setSheetHabit] = useState<Habit | null>(null);

  const monthPrefix = `${year}-${pad2(monthIndex + 1)}`;
  const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' }
  );

  const gridDays = useMemo(
    () => getMonthGridDays(year, monthIndex, settings.weekStartsOn),
    [year, monthIndex, settings.weekStartsOn]
  );

  const headers = settings.weekStartsOn === 1 ? WEEKDAYS_MON : WEEKDAYS_SUN;
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const dayStats = (dateStr: string) => {
    const scheduled = activeHabits.filter((h) =>
      isHabitScheduledOnDate(h, dateStr)
    );
    const done = scheduled.filter(
      (h) => completions[`${h.id}_${dateStr}`]?.status === 'completed'
    ).length;
    return { scheduled: scheduled.length, done };
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(year, monthIndex + delta, 1);
    setYear(d.getFullYear());
    setMonthIndex(d.getMonth());
  };

  const selectedDayHabits = activeHabits.filter((h) =>
    isHabitActiveOnDate(h, selectedDate)
  );

  const quickBackfill = async (habit: Habit) => {
    const docId = `${habit.id}_${selectedDate}`;
    await saveCompletion({
      id: docId,
      habitId: habit.id,
      date: selectedDate,
      status: 'completed',
      value: habit.type === 'boolean' ? 1 : habit.target,
      updatedAt: Date.now(),
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window title={`Calendar — ${monthLabel}`} icon="calendar">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <RetroButton compact onClick={() => shiftMonth(-1)}>
            &lt; Prev
          </RetroButton>
          <RetroButton
            compact
            onClick={() => {
              const [y, m] = effectiveToday.split('-').map(Number);
              setYear(y);
              setMonthIndex((m || 1) - 1);
              setSelectedDate(effectiveToday);
            }}
          >
            Today
          </RetroButton>
          <RetroButton compact onClick={() => shiftMonth(1)}>
            Next &gt;
          </RetroButton>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: 3,
          }}
        >
          {headers.map((h) => (
            <div
              key={h}
              className="mono-stat"
              style={{
                textAlign: 'center',
                fontSize: 12,
                fontWeight: 700,
                padding: '4px 0',
              }}
            >
              {h}
            </div>
          ))}

          {gridDays.map((dateStr) => {
            const inMonth = dateStr.startsWith(monthPrefix);
            const isSelected = dateStr === selectedDate;
            const isFuture = dateStr > effectiveToday;
            const { scheduled, done } = dayStats(dateStr);
            const ratio = scheduled > 0 ? done / scheduled : 0;

            const isAmber = settings.theme === 'amber';
            let bg: string | undefined = isAmber ? 'transparent' : 'var(--bg-surface)';
            let ditherClass: string | undefined;
            if (isAmber) {
              if (done > 0 && ratio >= 1) ditherClass = 'dither-4';
              else if (done > 0) ditherClass = 'dither-2';
            } else {
              if (done > 0 && ratio >= 1) bg = '#2B8A3E';
              else if (done > 0) bg = '#4292C6';
            }

            const textColor = isAmber
              ? done > 0 && ratio >= 1
                ? '#FFA81A'
                : '#1A0F00'
              : done > 0
                ? '#FFFFFF'
                : inMonth
                  ? 'var(--text-primary)'
                  : 'var(--text-muted)';

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setSelectedDate(dateStr)}
                aria-label={`${dateStr}: ${done} of ${scheduled} completed`}
                aria-pressed={isSelected}
                className={ditherClass}
                style={{
                  minHeight: 44,
                  padding: '4px 2px',
                  border: isSelected
                    ? '2px solid var(--focus-ring)'
                    : '1px solid var(--border-shadow)',
                  boxShadow: isSelected ? 'var(--bevel-inset)' : 'var(--bevel-outset)',
                  background: ditherClass ? undefined : bg,
                  color: textColor,
                  opacity: inMonth ? (isFuture ? 0.65 : 1) : 0.45,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2,
                  cursor: 'pointer',
                }}
              >
                <span className="mono-stat" style={{ fontSize: 12, fontWeight: 700 }}>
                  {Number(dateStr.split('-')[2])}
                </span>
                {scheduled > 0 && (
                  <span className="mono-stat" style={{ fontSize: 10 }}>
                    {done}/{scheduled}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Window>

      <Window
        title={`Day Inspector — ${formatHumanDate(selectedDate)}`}
        icon="floppy"
      >
        {selectedDayHabits.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
            No active habits recorded for {selectedDate}.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {selectedDayHabits.map((habit) => {
              const comp = completions[`${habit.id}_${selectedDate}`];
              const scheduled = isHabitScheduledOnDate(habit, selectedDate);
              return (
                <div
                  key={habit.id}
                  className="retro-sunken"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <PixelIcon name={habit.icon} size={16} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {habit.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {comp?.status
                          ? comp.status.toUpperCase()
                          : scheduled
                            ? 'PENDING'
                            : 'OFF-SCHEDULE'}
                        {comp?.note ? ` • "${comp.note}"` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {comp?.status !== 'completed' && (
                      <RetroButton
                        compact
                        variant="primary"
                        onClick={() => void quickBackfill(habit)}
                      >
                        Backfill ✓
                      </RetroButton>
                    )}
                    <RetroButton compact onClick={() => setSheetHabit(habit)}>
                      Edit
                    </RetroButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Window>

      <CheckInSheet
        open={Boolean(sheetHabit)}
        habit={sheetHabit}
        dateStr={selectedDate}
        completion={
          sheetHabit ? completions[`${sheetHabit.id}_${selectedDate}`] : undefined
        }
        onClose={() => setSheetHabit(null)}
      />
    </div>
  );
};
