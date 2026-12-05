import React, { useMemo, useState } from 'react';
import { useHabitatStore } from '../store/useHabitatStore';
import {
  addDays,
  formatHumanDate,
  getEffectiveDate,
  getWeekStart,
} from '../lib/dates';
import { isHabitScheduledOnDate } from '../lib/streaks';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { SegmentedProgress } from '../components/retro/SegmentedProgress';

export const WeeklyReviewScreen: React.FC = () => {
  const { habits, completions, settings } = useHabitatStore();
  const todayStr = getEffectiveDate(new Date(), settings.rolloverHour);
  const currentWeekStart = getWeekStart(todayStr, settings.weekStartsOn);
  const [weekOffset, setWeekOffset] = useState(0);

  const weekStart = addDays(currentWeekStart, weekOffset * 7);
  const weekEnd = addDays(weekStart, 6);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const review = useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    const perDay: { date: string; done: number; sched: number }[] = [];
    const perHabit = new Map<string, { name: string; done: number; sched: number }>();
    const notes: { date: string; habitName: string; note: string; mood?: string }[] = [];
    const moods = new Map<string, number>();

    activeHabits.forEach((h) =>
      perHabit.set(h.id, { name: h.name, done: 0, sched: 0 })
    );

    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      let dayDone = 0;
      let daySched = 0;

      for (const h of activeHabits) {
        const comp = completions[`${h.id}_${d}`];
        if (isHabitScheduledOnDate(h, d)) {
          scheduled += 1;
          daySched += 1;
          perHabit.get(h.id)!.sched += 1;
          if (comp?.status === 'completed') {
            completed += 1;
            dayDone += 1;
            perHabit.get(h.id)!.done += 1;
          }
        }
        if (comp?.mood) {
          moods.set(comp.mood, (moods.get(comp.mood) ?? 0) + 1);
        }
        if (comp?.note) {
          notes.push({
            date: d,
            habitName: h.name,
            note: comp.note,
            mood: comp.mood,
          });
        }
      }
      perDay.push({ date: d, done: dayDone, sched: daySched });
    }

    const rate = scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0;
    const habitRates = Array.from(perHabit.values())
      .filter((x) => x.sched > 0)
      .map((x) => ({ ...x, rate: Math.round((x.done / x.sched) * 100) }))
      .sort((a, b) => b.rate - a.rate);

    const bestHabit = habitRates[0];
    const hardestHabit = habitRates[habitRates.length - 1];

    return {
      scheduled,
      completed,
      rate,
      perDay,
      bestHabit,
      hardestHabit,
      notes,
      moods: Array.from(moods.entries()),
    };
  }, [activeHabits, completions, weekStart]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window title={`Weekly Review (${weekStart} to ${weekEnd})`} icon="floppy">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <RetroButton compact onClick={() => setWeekOffset((w) => w - 1)}>
            ◀ Prev Week
          </RetroButton>
          <RetroButton compact onClick={() => setWeekOffset(0)}>
            This Week
          </RetroButton>
          <RetroButton
            compact
            disabled={weekOffset >= 0}
            onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
          >
            Next Week ▶
          </RetroButton>
        </div>

        <div style={{ marginBottom: 8 }}>
          <strong className="mono-stat">
            {review.completed}/{review.scheduled}
          </strong>{' '}
          scheduled check-ins cleared ({review.rate}%)
        </div>
        <SegmentedProgress value={review.rate} label="Weekly completion rate" />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 8,
            marginTop: 12,
          }}
        >
          <div className="retro-sunken">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>TOP HABIT</div>
            <div style={{ fontWeight: 700 }}>
              {review.bestHabit
                ? `${review.bestHabit.name} (${review.bestHabit.rate}%)`
                : 'No data'}
            </div>
          </div>
          <div className="retro-sunken">
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>NEEDS ATTENTION</div>
            <div style={{ fontWeight: 700 }}>
              {review.hardestHabit
                ? `${review.hardestHabit.name} (${review.hardestHabit.rate}%)`
                : 'No data'}
            </div>
          </div>
        </div>
      </Window>

      <Window title="Day-by-Day Breakdown" icon="calendar">
        <div style={{ display: 'grid', gap: 6 }}>
          {review.perDay.map((d) => {
            const pct = d.sched > 0 ? Math.round((d.done / d.sched) * 100) : 0;
            return (
              <div
                key={d.date}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 64px',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    {formatHumanDate(d.date)}
                  </div>
                  <SegmentedProgress value={pct} segments={10} />
                </div>
                <div className="mono-stat" style={{ textAlign: 'right', fontSize: 12 }}>
                  {d.done}/{d.sched}
                </div>
              </div>
            );
          })}
        </div>
      </Window>

      <Window title="Moods & Field Notes" icon="book">
        {review.moods.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {review.moods.map(([m, count]) => (
              <span key={m} className="retro-badge">
                {m}: {count}
              </span>
            ))}
          </div>
        )}
        {review.notes.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
            No notes logged during this 7-day window.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 6 }}>
            {review.notes.map((n, idx) => (
              <div key={idx} className="retro-sunken" style={{ fontSize: 13 }}>
                <div style={{ fontWeight: 700 }}>
                  {n.habitName} ({n.date}) {n.mood ? `[${n.mood}]` : ''}
                </div>
                <div>{n.note}</div>
              </div>
            ))}
          </div>
        )}
      </Window>
    </div>
  );
};
