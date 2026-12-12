import React, { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { addDays, getEffectiveDate, getWeekStart } from '../lib/dates';
import { isHabitScheduledOnDate } from '../lib/streaks';
import { saveHabit } from '../lib/sync';
import { RollingNumber, feedbackOrchestrator, getThemeTransition } from '../shared/motion';
import { Badge, Button, ProgressBar, TagChip, TextField, Window } from '../ui';

export const WeeklyReviewScreenV2: React.FC = () => {
  const { habits, completions, settings, pushToast } = useHabitatStore();
  const [step, setStep] = useState(0);
  const [reflection, setReflection] = useState('');
  const [focusIds, setFocusIds] = useState<string[]>([]);

  const today = getEffectiveDate(new Date(), settings.rolloverHour);
  const weekStart = getWeekStart(today, settings.weekStartsOn);
  const active = useMemo(() => habits.filter((h) => !h.archived && !h.trashedAt), [habits]);

  const stats = useMemo(() => {
    let sched = 0;
    let done = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      for (const h of active) {
        if (isHabitScheduledOnDate(h, d)) {
          sched += 1;
          if (completions[`${h.id}_${d}`]?.status === 'completed') done += 1;
        }
      }
    }
    return {
      sched,
      done,
      rate: sched > 0 ? Math.round((done / sched) * 100) : 0,
      narrative:
        done === 0
          ? 'the log stayed quiet this week. one check-in breaks the stillness.'
          : done >= sched && sched > 0
            ? 'every scheduled routine answered the bell this week.'
            : `${done} of ${sched} routines checked off across seven mornings. steady signal.`,
    };
  }, [active, completions, weekStart]);

  const saveReview = async () => {
    if (reflection.trim()) {
      try {
        const key = 'habitat_daily_notes_v1';
        const notes = JSON.parse(localStorage.getItem(key) || '{}');
        notes[today] = reflection.trim();
        localStorage.setItem(key, JSON.stringify(notes));
      } catch {
        // ignore
      }
    }
    for (const h of active) {
      const shouldPin = focusIds.includes(h.id);
      if (Boolean(h.pinned) !== shouldPin) {
        await saveHabit({ ...h, pinned: shouldPin });
      }
    }
    pushToast({ title: 'Weekly review saved', message: 'Focus habits pinned to Start.' });
    setStep(0);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title={`Weekly Review Wizard — Step ${step + 1}/4`}
        headerRight={<Badge tone="accent">{weekStart}</Badge>}
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)', overflow: 'hidden' }}>
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={step}
              initial={{ opacity: 0.4, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -14 }}
              transition={getThemeTransition(settings.theme, 'snappy', settings.reduceMotion, 1)}
            >
              {step === 0 && (
                <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>Installing your week...</span>
                    <RollingNumber value={stats.rate} suffix="%" />
                  </div>
                  <ProgressBar value={stats.done} max={Math.max(1, stats.sched)} segments={14} label="Weekly completion" />
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <RollingNumber value={stats.done} />
                    <span>of {stats.sched} check-ins recorded.</span>
                  </div>
                  <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                    {stats.narrative}
                  </p>
                </div>
              )}

              {step === 1 && (
                <TextField
                  label="One reflection line (saved to Notepad)"
                  placeholder="What kept the lights on this week?"
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                />
              )}

              {step === 2 && (
                <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                  <div style={{ fontSize: 'var(--fs-sm)' }}>Pick 1-3 focus habits for next week:</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
                    {active.map((h) => (
                      <TagChip
                        key={h.id}
                        label={h.name}
                        selected={focusIds.includes(h.id)}
                        onClick={() =>
                          setFocusIds((cur) =>
                            cur.includes(h.id)
                              ? cur.filter((x) => x !== h.id)
                              : cur.length < 3
                                ? [...cur, h.id]
                                : cur
                          )
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {step === 3 && (
                <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-md)' }}>
                  Ready to save your reflection and pin {focusIds.length} focus habit(s) to Start.
                </p>
              )}
            </m.div>
          </AnimatePresence>

          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <Button disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button>
            {step < 3 ? (
              <Button variant="primary" onClick={() => { feedbackOrchestrator.triggerStepperTick(step / 3); setStep((s) => s + 1); }}>Next</Button>
            ) : (
              <Button variant="primary" onClick={() => { feedbackOrchestrator.triggerMilestone(); void saveReview(); }}>Finish</Button>
            )}
          </div>
        </div>
      </Window>
    </div>
  );
};
