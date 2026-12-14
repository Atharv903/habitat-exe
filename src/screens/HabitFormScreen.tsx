import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { getEffectiveDate } from '../lib/dates';
import { saveHabit } from '../lib/sync';
import { feedbackOrchestrator } from '../shared/motion';
import { PIXEL_ICON_OPTIONS, PixelIcon } from '../components/icons/PixelIcon';
import type {
  ChecklistItem,
  FrequencyKind,
  Habit,
  HabitType,
  PixelIconName,
} from '../types/habitat';
import {
  Button,
  SegmentedControl,
  Select,
  Stepper,
  TagChip,
  TextField,
  Toggle,
  Window,
} from '../ui';

const COLORS = [
  '#1f6e8c',
  '#3b6e3c',
  '#6b4e8c',
  '#8c6520',
  '#9e3a3a',
  '#2f6f68',
];

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const HabitFormScreen: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { habits, settings, pushToast } = useHabitatStore();

  const existing = id ? habits.find((h) => h.id === id) : undefined;
  const defaultDate = getEffectiveDate(new Date(), settings.rolloverHour);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [cue, setCue] = useState('');
  const [category, setCategory] = useState('Health');
  const [icon, setIcon] = useState<PixelIconName>('sun');
  const [color, setColor] = useState(COLORS[0]);
  const [type, setType] = useState<HabitType>('boolean');
  const [isQuit, setIsQuit] = useState(false);
  const [timeBlock, setTimeBlock] = useState<'morning' | 'afternoon' | 'evening' | 'anytime'>('morning');
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('');
  const [elasticOn, setElasticOn] = useState(false);
  const [miniLabel, setMiniLabel] = useState('2 min floor');
  const [normalLabel, setNormalLabel] = useState('Standard target');
  const [eliteLabel, setEliteLabel] = useState('Stretch target');
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([
    { id: 'item_1', label: 'Step 1' },
  ]);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [freqKind, setFreqKind] = useState<FrequencyKind>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [targetPerWeek, setTargetPerWeek] = useState(3);
  const [intervalDays, setIntervalDays] = useState(2);
  const [monthDaysText, setMonthDaysText] = useState('1, 15');
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState('');
  const [graceDaysPerWeek, setGraceDaysPerWeek] = useState(1);
  const [reminderTimes, setReminderTimes] = useState<string[]>([]);
  const [newReminderTime, setNewReminderTime] = useState('09:00');
  const [error, setError] = useState<string | null>(null);
  const hydratedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!existing) {
      hydratedIdRef.current = null;
      return;
    }
    if (hydratedIdRef.current === existing.id) return;
    hydratedIdRef.current = existing.id;
    setName(existing.name);
    setDescription(existing.description);
    setCue(existing.cue ?? '');
    setCategory(existing.category);
    setIcon(existing.icon);
    setColor(existing.color);
    setType(existing.type);
    setIsQuit(existing.isQuit);
    setTimeBlock(existing.timeBlock ?? 'anytime');
    setTarget(
      existing.type === 'timer'
        ? Math.max(1, Math.round(existing.target / 60))
        : existing.target
    );
    setUnit(existing.unit);
    setElasticOn(Boolean(existing.elasticTiers));
    if (existing.elasticTiers) {
      setMiniLabel(existing.elasticTiers.mini);
      setNormalLabel(existing.elasticTiers.normal);
      setEliteLabel(existing.elasticTiers.elite);
    }
    setChecklistItems(existing.checklistItems ?? []);
    setFreqKind(existing.frequency.kind);
    setWeekdays(existing.frequency.weekdays ?? [1, 3, 5]);
    setTargetPerWeek(existing.frequency.targetPerWeek ?? 3);
    setIntervalDays(existing.frequency.intervalDays ?? 2);
    setMonthDaysText((existing.frequency.monthDays ?? [1]).join(', '));
    setStartDate(existing.startDate);
    setEndDate(existing.endDate ?? '');
    setGraceDaysPerWeek(existing.graceDaysPerWeek ?? 0);
    setReminderTimes(existing.reminderTimes ?? []);
  }, [existing]);

  const toggleWeekday = (dow: number) => {
    setWeekdays((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow].sort()
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a habit name.');
      return;
    }
    if (freqKind === 'weekdays' && weekdays.length === 0) {
      setError('Select at least one weekday.');
      return;
    }

    const parsedMonthDays = monthDaysText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31);

    const computedTarget =
      type === 'boolean'
        ? 1
        : type === 'timer'
          ? Math.max(1, target) * 60
          : type === 'checklist'
            ? Math.max(1, checklistItems.length)
            : Math.max(1, target);

    const now = Date.now();
    const habit: Habit = {
      id:
        existing?.id ??
        `hab_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      description: description.trim(),
      cue: cue.trim() || undefined,
      elasticTiers: elasticOn
        ? {
            mini: miniLabel.trim() || 'Mini version',
            normal: normalLabel.trim() || 'Standard target',
            elite: eliteLabel.trim() || 'Stretch version',
          }
        : undefined,
      category: category.trim() || 'General',
      icon,
      color,
      type,
      isQuit,
      timeBlock,
      target: computedTarget,
      unit: type === 'timer' ? 'min' : unit.trim(),
      checklistItems: type === 'checklist' ? checklistItems : undefined,
      frequency: {
        kind: freqKind,
        weekdays: freqKind === 'weekdays' ? weekdays : undefined,
        targetPerWeek: freqKind === 'x_per_week' ? targetPerWeek : undefined,
        intervalDays: freqKind === 'every_n_days' ? intervalDays : undefined,
        monthDays:
          freqKind === 'monthly'
            ? parsedMonthDays.length > 0
              ? parsedMonthDays
              : [1]
            : undefined,
      },
      startDate,
      endDate: endDate || undefined,
      reminderTimes,
      graceDaysPerWeek,
      sortOrder: existing?.sortOrder ?? habits.length,
      archived: existing?.archived ?? false,
      pinned: existing?.pinned,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await saveHabit(habit);
    feedbackOrchestrator.triggerCheckIn({ habitId: habit.id, streak: 1 });
    pushToast({
      title: existing ? 'Habit Updated' : 'Habit Created',
      message: `${habit.name} saved to schedule.`,
    });
    navigate(-1);
  };

  return (
    <Window
      title={existing ? `Edit — ${existing.name}` : 'New Habit'}
      onClose={() => navigate(-1)}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: 'grid', gap: 'var(--sp-3)' }}
      >
        {error && (
          <div role="alert" style={{ color: 'var(--ui-danger)', fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)' }}>
            {error}
          </div>
        )}

        <SegmentedControl
          ariaLabel="Habit direction"
          options={[
            { value: 'build', label: 'Build Habit' },
            { value: 'quit', label: 'Quit / Limit' },
          ]}
          value={isQuit ? 'quit' : 'build'}
          onChange={(v) => setIsQuit(v === 'quit')}
        />

        <TextField
          label="Habit Name *"
          placeholder="e.g. Drink 8 glasses of water"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
        />

        <TextField
          label="Stacking Cue — After I... (optional)"
          placeholder="After I close my laptop..."
          value={cue}
          onChange={(e) => setCue(e.target.value)}
        />

        <TextField
          label="Why this habit (optional)"
          placeholder="stays steady even on rough weeks."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--sp-2)' }}>
          <TextField label="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
          <Select
            label="Tracking Type"
            value={type}
            onChange={(v) => setType(v)}
            options={[
              { value: 'boolean', label: 'Yes / No' },
              { value: 'count', label: 'Numeric Count' },
              { value: 'timer', label: 'Countdown Timer' },
              { value: 'checklist', label: 'Mini Checklist' },
            ]}
          />
          <Select
            label="Time Block"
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

        {(type === 'count' || type === 'timer') && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', alignItems: 'flex-end' }}>
            <Stepper
              label={type === 'timer' ? 'Minutes' : 'Target'}
              value={target}
              min={1}
              max={1000}
              onChange={setTarget}
            />
            {type === 'count' && (
              <TextField label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="pages, ml" />
            )}
          </div>
        )}

        {type === 'checklist' && (
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            {checklistItems.map((item) => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--sp-2)' }}>
                <span style={{ fontSize: 'var(--fs-sm)' }}>{item.label}</span>
                <Button
                  compact
                  variant="danger"
                  onClick={() => setChecklistItems((cur) => cur.filter((x) => x.id !== item.id))}
                >
                  Remove
                </Button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <TextField
                  label="Add checklist item"
                  value={newCheckItem}
                  onChange={(e) => setNewCheckItem(e.target.value)}
                />
              </div>
              <Button
                compact
                onClick={() => {
                  if (!newCheckItem.trim()) return;
                  setChecklistItems((cur) => [...cur, { id: `item_${Date.now()}`, label: newCheckItem.trim() }]);
                  setNewCheckItem('');
                }}
              >
                Add
              </Button>
            </div>
          </div>
        )}

        {!isQuit && (
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <Toggle
              checked={elasticOn}
              onChange={setElasticOn}
              label="Elastic Tiers (Mini / Normal / Elite)"
            />
            {elasticOn && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--sp-2)' }}>
                <TextField label="Mini (low energy)" value={miniLabel} onChange={(e) => setMiniLabel(e.target.value)} />
                <TextField label="Normal (target)" value={normalLabel} onChange={(e) => setNormalLabel(e.target.value)} />
                <TextField label="Elite (stretch)" value={eliteLabel} onChange={(e) => setEliteLabel(e.target.value)} />
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <Select
            label="Schedule"
            value={freqKind}
            onChange={(v) => setFreqKind(v)}
            options={[
              { value: 'daily', label: 'Daily' },
              { value: 'weekdays', label: 'Specific Days' },
              { value: 'x_per_week', label: 'X Times / Week' },
              { value: 'every_n_days', label: 'Every N Days' },
              { value: 'monthly', label: 'Monthly Dates' },
            ]}
          />
          {freqKind === 'weekdays' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
              {WEEKDAY_LABELS.map((lbl, idx) => (
                <TagChip
                  key={lbl}
                  label={lbl}
                  selected={weekdays.includes(idx)}
                  onClick={() => toggleWeekday(idx)}
                />
              ))}
            </div>
          )}
          {freqKind === 'x_per_week' && (
            <Stepper label="Times per week" value={targetPerWeek} min={1} max={7} onChange={setTargetPerWeek} />
          )}
          {freqKind === 'every_n_days' && (
            <Stepper label="Every N days" value={intervalDays} min={2} max={30} onChange={setIntervalDays} />
          )}
          {freqKind === 'monthly' && (
            <TextField label="Days of month" value={monthDaysText} onChange={(e) => setMonthDaysText(e.target.value)} />
          )}
        </div>

        <Stepper
          label="Grace days per week"
          value={graceDaysPerWeek}
          min={0}
          max={3}
          onChange={setGraceDaysPerWeek}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--sp-2)' }}>
          <TextField label="Start Date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <TextField label="End Date (optional)" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>

        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
            {reminderTimes.map((rt) => (
              <TagChip
                key={rt}
                label={`${rt} x`}
                selected
                onClick={() => setReminderTimes((cur) => cur.filter((x) => x !== rt))}
              />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 'var(--sp-2)', alignItems: 'flex-end' }}>
            <TextField label="Add reminder" type="time" value={newReminderTime} onChange={(e) => setNewReminderTime(e.target.value)} />
            <Button
              compact
              onClick={() => {
                if (newReminderTime && !reminderTimes.includes(newReminderTime)) {
                  setReminderTimes((cur) => [...cur, newReminderTime].sort());
                }
              }}
            >
              + Time
            </Button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)', alignItems: 'center' }}>
          {PIXEL_ICON_OPTIONS.map((opt) => (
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)', alignItems: 'center' }}>
          {COLORS.map((sw) => (
            <button
              key={sw}
              type="button"
              aria-label={`Accent ${sw}`}
              aria-pressed={color === sw}
              onClick={() => setColor(sw)}
              className="ui-btn ui-btn--compact"
              style={{ minWidth: 28, padding: 2, outline: color === sw ? '2px solid var(--focus-ring)' : undefined }}
            >
              <span style={{ display: 'inline-block', width: 14, height: 14, background: sw }} />
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--sp-2)', paddingTop: 'var(--sp-2)', borderTop: '1px solid var(--border-shadow)' }}>
          <Button onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" variant="primary">
            {existing ? 'Save Changes' : 'Create Habit'}
          </Button>
        </div>
      </form>
    </Window>
  );
};
