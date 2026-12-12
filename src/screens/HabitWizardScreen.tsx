import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { HABIT_TEMPLATES } from '../lib/habitTemplates';
import { getEffectiveDate } from '../lib/dates';
import { saveHabit } from '../lib/sync';
import { PIXEL_ICON_OPTIONS, PixelIcon } from '../components/icons/PixelIcon';
import type { Habit, HabitFrequency, HabitType, PixelIconName } from '../types/habitat';
import {
  Badge,
  Button,
  ListRow,
  SearchField,
  SegmentedControl,
  Select,
  Stepper,
  TagChip,
  TextField,
  Window,
} from '../ui';

const STEPS = ['Template', 'Details', 'Schedule', 'Reminders', 'Review'] as const;
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const HabitWizardScreen: React.FC = () => {
  const navigate = useNavigate();
  const { habits, settings, pushToast } = useHabitatStore();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Health');
  const [icon, setIcon] = useState<PixelIconName>('star');
  const [iconSearch, setIconSearch] = useState('');
  const [type, setType] = useState<HabitType>('boolean');
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('session');
  const [timeBlock, setTimeBlock] = useState<'morning' | 'afternoon' | 'evening' | 'anytime'>('morning');
  const [freqKind, setFreqKind] = useState<HabitFrequency['kind']>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [xPerWeek, setXPerWeek] = useState(3);
  const [intervalDays, setIntervalDays] = useState(2);
  const [reminder, setReminder] = useState('08:00');
  const [error, setError] = useState('');

  const applyTemplate = (tplId: string) => {
    const t = HABIT_TEMPLATES.find((x) => x.id === tplId);
    if (!t) return;
    setName(t.name);
    setIcon(t.icon);
    setCategory(t.category);
    setType(t.type);
    setTarget(t.target);
    setUnit(t.unit);
    setTimeBlock(t.timeBlock);
    setFreqKind(t.frequency.kind);
    if (t.frequency.weekdays) setWeekdays(t.frequency.weekdays);
    if (t.frequency.targetPerWeek) setXPerWeek(t.frequency.targetPerWeek);
    setReminder(t.reminderTimes[0] ?? '');
    setStep(1);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter a habit name.');
      setStep(1);
      return;
    }
    const now = Date.now();
    const frequency: HabitFrequency =
      freqKind === 'weekdays'
        ? { kind: 'weekdays', weekdays }
        : freqKind === 'x_per_week'
          ? { kind: 'x_per_week', targetPerWeek: xPerWeek }
          : freqKind === 'every_n_days'
            ? { kind: 'every_n_days', intervalDays }
            : { kind: 'daily' };

    const h: Habit = {
      id: `hab_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      icon,
      color: 'var(--ui-accent)',
      category: category.trim() || 'General',
      description: '',
      type,
      isQuit: false,
      target: type === 'boolean' ? 1 : target,
      unit,
      frequency,
      startDate: getEffectiveDate(new Date(), settings.rolloverHour),
      reminderTimes: reminder ? [reminder] : [],
      graceDaysPerWeek: 1,
      sortOrder: habits.length,
      archived: false,
      timeBlock,
      createdAt: now,
      updatedAt: now,
    };
    await saveHabit(h);
    pushToast({ title: 'Habit created', message: `${h.name} is ready.` });
    navigate('/');
  };

  const filteredIcons = PIXEL_ICON_OPTIONS.filter((o) =>
    o.label.toLowerCase().includes(iconSearch.trim().toLowerCase())
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title={`Setup Wizard — Step ${step + 1}/5: ${STEPS[step]}`}
        headerRight={<Badge tone="accent">{STEPS[step]}</Badge>}
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          {step === 0 && (
            <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)' }}>
                  Start from a template or build custom.
                </span>
                <Button compact variant="primary" onClick={() => setStep(1)}>Custom</Button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 'var(--sp-2)' }}>
                {HABIT_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="ui-btn"
                    style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                    onClick={() => applyTemplate(t.id)}
                  >
                    <PixelIcon name={t.icon} size={16} />
                    <span>{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
              <TextField
                label="Habit name"
                value={name}
                error={error}
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                placeholder="e.g. Read 20 pages"
              />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--sp-2)' }}>
                <TextField label="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
                <Select
                  label="Type"
                  value={type}
                  onChange={(v) => setType(v)}
                  options={[
                    { value: 'boolean', label: 'Yes / No' },
                    { value: 'count', label: 'Numeric Count' },
                    { value: 'timer', label: 'Timer' },
                    { value: 'checklist', label: 'Checklist' },
                  ]}
                />
                <Select
                  label="Time block"
                  value={timeBlock}
                  onChange={(v) => setTimeBlock(v)}
                  options={[
                    { value: 'morning', label: 'Morning' },
                    { value: 'afternoon', label: 'Afternoon' },
                    { value: 'evening', label: 'Evening' },
                    { value: 'anytime', label: 'Anytime' },
                  ]}
                />
              </div>
              {type !== 'boolean' && (
                <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'flex-end' }}>
                  <Stepper value={target} min={1} max={10000} label="Target" onChange={setTarget} />
                  <TextField label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
                </div>
              )}
              <SearchField value={iconSearch} onChange={setIconSearch} placeholder="Search icons..." />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
                {filteredIcons.map((opt) => (
                  <Button
                    key={opt.name}
                    compact
                    pressed={icon === opt.name}
                    variant={icon === opt.name ? 'primary' : 'secondary'}
                    aria-label={opt.label}
                    onClick={() => setIcon(opt.name)}
                  >
                    <PixelIcon name={opt.name} size={16} />
                  </Button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
              <SegmentedControl
                ariaLabel="Frequency kind"
                options={[
                  { value: 'daily', label: 'Daily' },
                  { value: 'weekdays', label: 'Days' },
                  { value: 'x_per_week', label: 'X/Week' },
                  { value: 'every_n_days', label: 'Every N' },
                ]}
                value={freqKind}
                onChange={setFreqKind}
              />
              {freqKind === 'weekdays' && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
                  {DAYS.map((d, idx) => (
                    <TagChip
                      key={d}
                      label={d}
                      selected={weekdays.includes(idx)}
                      onClick={() =>
                        setWeekdays((cur) =>
                          cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx]
                        )
                      }
                    />
                  ))}
                </div>
              )}
              {freqKind === 'x_per_week' && (
                <Stepper value={xPerWeek} min={1} max={7} label="Times per week" onChange={setXPerWeek} />
              )}
              {freqKind === 'every_n_days' && (
                <Stepper value={intervalDays} min={2} max={30} label="Interval days" onChange={setIntervalDays} />
              )}
            </div>
          )}

          {step === 3 && (
            <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
              <TextField
                label="Reminder time (optional)"
                type="time"
                value={reminder}
                onChange={(e) => setReminder(e.target.value)}
              />
            </div>
          )}

          {step === 4 && (
            <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
              <ListRow
                leading={<PixelIcon name={icon} size={24} />}
                title={name || 'Untitled habit'}
                subtitle={`${category} · ${type} · ${freqKind} · ${timeBlock}${reminder ? ` · ${reminder}` : ''}`}
                trailing={<Badge tone="accent">Preview</Badge>}
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--sp-2)', borderTop: '1px solid var(--border-shadow)', paddingTop: 'var(--sp-2)' }}>
            <Button onClick={() => (step === 0 ? navigate(-1) : setStep(step - 1))}>
              {step === 0 ? 'Cancel' : 'Back'}
            </Button>
            {step < 4 ? (
              <Button variant="primary" onClick={() => setStep(step + 1)}>
                Next
              </Button>
            ) : (
              <Button variant="primary" onClick={() => void handleSave()}>
                Create Habit
              </Button>
            )}
          </div>
        </div>
      </Window>

      {/* Live Preview */}
      <Window title="Live Preview">
        <ListRow
          leading={<PixelIcon name={icon} size={24} />}
          title={name || 'Your habit name'}
          subtitle={`${category} · ${timeBlock} · ${freqKind}`}
          trailing={<Button compact variant="primary">Check</Button>}
        />
      </Window>
    </div>
  );
};
