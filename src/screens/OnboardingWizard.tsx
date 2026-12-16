import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { getEffectiveDate } from '../lib/dates';
import { saveHabit, saveSettings } from '../lib/sync';
import { PixelIcon } from '../components/icons/PixelIcon';
import { PixelConfettiBurst, feedbackOrchestrator, getThemeTransition } from '../shared/motion';
import {
  Badge,
  Button,
  Checkbox,
  ProgressBar,
  Select,
  Window,
} from '../ui';
import type { PixelIconName, ThemeVariant } from '../types/habitat';

const STARTER_HABITS: {
  name: string;
  icon: PixelIconName;
  category: string;
  type: 'boolean' | 'count';
  target: number;
  unit: string;
}[] = [
  {
    name: 'Drink 8 glasses of water',
    icon: 'water',
    category: 'Health',
    type: 'count',
    target: 8,
    unit: 'glasses',
  },
  {
    name: '15 minute walk',
    icon: 'walk',
    category: 'Health',
    type: 'boolean',
    target: 1,
    unit: '',
  },
  {
    name: 'Read 10 pages',
    icon: 'book',
    category: 'Focus',
    type: 'boolean',
    target: 1,
    unit: '',
  },
];

export const OnboardingWizard: React.FC = () => {
  const navigate = useNavigate();
  const { settings, habits, pushToast } = useHabitatStore();
  const [step, setStep] = useState(1);
  const [selectedStarters, setSelectedStarters] = useState<string[]>([
    STARTER_HABITS[0].name,
  ]);
  const [celebrateBurst, setCelebrateBurst] = useState(0);

  const toggleStarter = (name: string) => {
    feedbackOrchestrator.triggerStepperTick(0.5);
    setSelectedStarters((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const handleFinish = async () => {
    const today = getEffectiveDate(new Date(), settings.rolloverHour);
    const now = Date.now();
    let idx = habits.length;
    for (const starter of STARTER_HABITS) {
      if (!selectedStarters.includes(starter.name)) continue;
      if (habits.some((h) => h.name === starter.name)) continue;
      await saveHabit({
        id: `hab_${now}_${idx}`,
        name: starter.name,
        icon: starter.icon,
        color: '#1f6e8c',
        category: starter.category,
        description: 'Added during HABITAT.EXE Setup',
        type: starter.type,
        isQuit: false,
        target: starter.target,
        unit: starter.unit,
        frequency: { kind: 'daily' },
        startDate: today,
        reminderTimes: [],
        graceDaysPerWeek: 1,
        sortOrder: idx,
        archived: false,
        timeBlock: 'morning',
        createdAt: now,
        updatedAt: now,
      });
      idx += 1;
    }
    feedbackOrchestrator.triggerCheckIn({ habitId: 'onboarding-finish', streak: 1 });
    await saveSettings({ onboardingCompleted: true });
    pushToast({
      title: 'Setup complete',
      message: 'the first room is ready.',
    });
    navigate('/');
  };

  return (
    <div
      style={{
        minHeight: '100%',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--sp-3)',
        position: 'relative',
        zIndex: 2,
      }}
    >
      <div style={{ width: '100%', maxWidth: 460, position: 'relative' }}>
        <PixelConfettiBurst burstKey={celebrateBurst} variant="rare" theme={settings.theme} count={14} />
        <Window
          title={`HABITAT.EXE Setup — Step ${step}/3`}
          headerRight={<Badge tone="accent">Welcome</Badge>}
        >
          <div style={{ display: 'grid', gap: 'var(--sp-3)', overflow: 'hidden' }}>
            <ProgressBar value={step} max={3} segments={9} label="Setup progress" />

            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={step}
                initial={settings.reduceMotion ? { opacity: 0.4 } : { opacity: 0, x: 16 }}
                animate={settings.reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                exit={settings.reduceMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
                transition={getThemeTransition(settings.theme, 'snappy', settings.reduceMotion, 1)}
              >
                {step === 1 && (
                  <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
                    <PixelIcon name="door" size={32} />
                    <div>
                      <h1 className="retro-h2" style={{ marginBottom: 6 }}>
                        Quiet daily check-ins.
                      </h1>
                      <p style={{ margin: 0, fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>
                        One tap logs a routine, builds a chain, and keeps everything synced locally first.
                      </p>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 'var(--sp-2)' }}>
                      {(
                        [
                          ['teal', 'Teal Desktop'],
                          ['terminal', 'Phosphor Terminal'],
                          ['fluorescent', 'Office Fluorescent'],
                          ['amber', 'Amber LCD'],
                          ['olive', 'Olive LCD'],
                        ] as [ThemeVariant, string][]
                      ).map(([key, label]) => (
                        <Button
                          key={key}
                          compact
                          variant={settings.theme === key ? 'primary' : 'secondary'}
                          onClick={() =>
                            void saveSettings({
                              theme: key,
                              ...((key === 'amber' || key === 'olive') && settings.lensPreset === 'off'
                                ? { lensPreset: 'pov120' }
                                : {}),
                            })
                          }
                        >
                          {label}
                        </Button>
                      ))}
                    </div>

                    <Select
                      label="Day rolls over at"
                      value={String(settings.rolloverHour)}
                      onChange={(v) => void saveSettings({ rolloverHour: Number(v) })}
                      options={[0, 1, 2, 3, 4, 5, 6].map((h) => ({
                        value: String(h),
                        label: h === 0 ? '12:00 AM' : `${h}:00 AM`,
                      }))}
                    />
                  </div>
                )}

                {step === 3 && (
                  <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
                    <div style={{ fontSize: 'var(--fs-sm)' }}>
                      Pick starter routines (or test a check-in reaction now):
                    </div>
                    {STARTER_HABITS.map((s) => (
                      <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: '4px 0' }}>
                        <Checkbox
                          checked={selectedStarters.includes(s.name)}
                          onChange={() => toggleStarter(s.name)}
                          label={s.name}
                        />
                      </div>
                    ))}
                    <div style={{ paddingTop: 'var(--sp-1)' }}>
                      <Button
                        compact
                        onClick={() => {
                          setCelebrateBurst((b) => b + 1);
                          feedbackOrchestrator.triggerCheckIn({ habitId: 'preview-demo', streak: 1 });
                        }}
                      >
                        Try 1-Tap Check-In Feedback
                      </Button>
                    </div>
                  </div>
                )}
              </m.div>
            </AnimatePresence>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--sp-2)' }}>
              <Button
                onClick={() => {
                  void saveSettings({ onboardingCompleted: true });
                  navigate('/');
                }}
              >
                Skip
              </Button>
              <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
                {step > 1 && (
                  <Button onClick={() => setStep((s) => s - 1)}>Back</Button>
                )}
                {step < 3 ? (
                  <Button variant="primary" onClick={() => setStep((s) => s + 1)}>
                    Next
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => void handleFinish()}>
                    Enter HABITAT
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Window>
      </div>
    </div>
  );
};
