import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { getEffectiveDate } from '../lib/dates';
import { saveHabit, saveSettings } from '../lib/sync';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import { RetroSelect } from '../components/retro/RetroInput';
import { SegmentedProgress } from '../components/retro/SegmentedProgress';
import { PixelIcon } from '../components/icons/PixelIcon';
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

  const toggleStarter = (name: string) => {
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
        color: '#008080',
        category: starter.category,
        description: 'Added during HABITAT.EXE Setup Wizard',
        type: starter.type,
        isQuit: false,
        target: starter.target,
        unit: starter.unit,
        frequency: { kind: 'daily' },
        startDate: today,
        reminderTimes: [],
        graceDaysPerWeek: 0,
        sortOrder: idx,
        archived: false,
        createdAt: now,
        updatedAt: now,
      });
      idx += 1;
    }

    await saveSettings({ onboardingCompleted: true });
    pushToast({
      title: 'Setup Complete',
      message: 'HABITAT.EXE is ready. You have been here before.',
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
        padding: 12,
        position: 'relative',
        zIndex: 2,
      }}
    >
      <div style={{ width: '100%', maxWidth: 460 }}>
        <Window title={`HABITAT.EXE Setup Wizard — Step ${step} of 3`} icon="computer">
          <SegmentedProgress value={(step / 3) * 100} />

          {step === 1 && (
            <div style={{ marginTop: 14 }}>
              <div className="retro-dialog-row" style={{ marginBottom: 12 }}>
                <PixelIcon name="door" size={32} />
                <div>
                  <h1 className="retro-h2" style={{ marginBottom: 6 }}>
                    Welcome to HABITAT.EXE Setup
                  </h1>
                  <p style={{ margin: 0, fontSize: 13 }}>
                    Configure your theme, rollover hour, and starter habits.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
              <div className="retro-groupbox">
                <span className="retro-groupbox__legend">Desktop Theme</span>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                    gap: 6,
                    marginTop: 6,
                  }}
                >
                  {(
                    [
                      ['teal', 'Teal Desktop'],
                      ['terminal', 'Phosphor Terminal'],
                      ['fluorescent', 'Office Fluorescent'],
                      ['amber', 'Amber LCD'],
                    ] as [ThemeVariant, string][]
                  ).map(([key, label]) => (
                    <RetroButton
                      key={key}
                      compact
                      variant={settings.theme === key ? 'primary' : 'default'}
                      onClick={() =>
                        void saveSettings({
                          theme: key,
                          ...(key === 'amber' && settings.lensPreset === 'off'
                            ? { lensPreset: 'pov120' }
                            : {}),
                        })
                      }
                    >
                      {label}
                    </RetroButton>
                  ))}
                </div>
              </div>

              <RetroSelect
                label="Day rolls over at"
                value={settings.rolloverHour}
                onChange={(e) =>
                  void saveSettings({ rolloverHour: Number(e.target.value) })
                }
              >
                {[0, 1, 2, 3, 4, 5, 6].map((h) => (
                  <option key={h} value={h}>
                    {h === 0 ? '12:00 AM' : `${h}:00 AM`}
                  </option>
                ))}
              </RetroSelect>
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
              <p style={{ margin: 0, fontSize: 13 }}>
                Starter habits (optional):
              </p>
              {STARTER_HABITS.map((s) => (
                <label
                  key={s.name}
                  className="retro-sunken"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    minHeight: 44,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedStarters.includes(s.name)}
                    onChange={() => toggleStarter(s.name)}
                    style={{ width: 20, height: 20 }}
                  />
                  <PixelIcon name={s.icon} size={16} />
                  <span>{s.name}</span>
                </label>
              ))}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 8,
              marginTop: 16,
            }}
          >
            <RetroButton
              onClick={() => {
                void saveSettings({ onboardingCompleted: true });
                navigate('/');
              }}
            >
              Skip Wizard
            </RetroButton>
            <div style={{ display: 'flex', gap: 8 }}>
              {step > 1 && (
                <RetroButton onClick={() => setStep((s) => s - 1)}>
                  &lt; Back
                </RetroButton>
              )}
              {step < 3 ? (
                <RetroButton variant="primary" onClick={() => setStep((s) => s + 1)}>
                  Next &gt;
                </RetroButton>
              ) : (
                <RetroButton variant="primary" onClick={() => void handleFinish()}>
                  Finish
                </RetroButton>
              )}
            </div>
          </div>
        </Window>
      </div>
    </div>
  );
};
