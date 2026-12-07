import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useHabitatStore } from '../store/useHabitatStore';
import { getEffectiveDate } from '../lib/dates';
import { saveHabit } from '../lib/sync';
import { Window } from '../components/retro/Window';
import { RetroButton } from '../components/retro/RetroButton';
import {
  RetroInput,
  RetroSelect,
  RetroTextarea,
} from '../components/retro/RetroInput';
import { PIXEL_ICON_OPTIONS, PixelIcon } from '../components/icons/PixelIcon';
import type {
  ChecklistItem,
  FrequencyKind,
  Habit,
  HabitType,
  PixelIconName,
} from '../types/habitat';

const COLORS = [
  '#008080',
  '#1084D0',
  '#2B8A3E',
  '#C92A2A',
  '#D9480F',
  '#5F3DC4',
  '#495057',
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
  const [category, setCategory] = useState('Health');
  const [icon, setIcon] = useState<PixelIconName>('sun');
  const [color, setColor] = useState(COLORS[0]);
  const [type, setType] = useState<HabitType>('boolean');
  const [isQuit, setIsQuit] = useState(false);
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('');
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
  const [graceDaysPerWeek, setGraceDaysPerWeek] = useState(0);
  const [reminderTimes, setReminderTimes] = useState<string[]>([]);
  const [newReminderTime, setNewReminderTime] = useState('09:00');
  const [error, setError] = useState<string | null>(null);
  const hydratedIdRef = useRef<string | null>(null);

  // Hydrate fields only once per habit id so incoming Firestore snapshots never overwrite in-progress edits.
  useEffect(() => {
    if (!existing) {
      hydratedIdRef.current = null;
      return;
    }
    if (hydratedIdRef.current === existing.id) return;
    hydratedIdRef.current = existing.id;
    setName(existing.name);
    setDescription(existing.description);
    setCategory(existing.category);
    setIcon(existing.icon);
    setColor(existing.color);
    setType(existing.type);
    setIsQuit(existing.isQuit);
    setTarget(
      existing.type === 'timer'
        ? Math.max(1, Math.round(existing.target / 60))
        : existing.target
    );
    setUnit(existing.unit);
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
      category: category.trim() || 'General',
      icon,
      color,
      type,
      isQuit,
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
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await saveHabit(habit);
    pushToast({
      title: existing ? 'Habit Updated' : 'Habit Created',
      message: `${habit.name} saved to schedule.`,
    });
    navigate('/');
  };

  return (
    <Window
      title={existing ? `Edit Habit — ${existing.name}` : 'New Habit Wizard'}
      icon="plus"
      onClose={() => navigate(-1)}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        {error && (
          <div
            role="alert"
            className="retro-sunken"
            style={{ color: 'var(--danger-red)', fontSize: 13 }}
          >
            {error}
          </div>
        )}

        <RetroInput
          label="Habit Name *"
          placeholder="e.g. Drink 8 glasses of water"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
        />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 8,
          }}
        >
          <RetroInput
            label="Category / Tag"
            placeholder="Health, Focus, Night..."
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <RetroSelect
            label="Habit Polarity"
            value={isQuit ? 'quit' : 'good'}
            onChange={(e) => setIsQuit(e.target.value === 'quit')}
          >
            <option value="good">Build Good Habit</option>
            <option value="quit">Quit / Avoid Habit</option>
          </RetroSelect>
        </div>

        <RetroTextarea
          label="Description (optional)"
          placeholder="Why this belongs in your routine..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        {/* Pixel Icon Picker */}
        <div className="retro-groupbox">
          <span className="retro-groupbox__legend">Pixel Icon</span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))',
              gap: 4,
              marginTop: 6,
            }}
          >
            {PIXEL_ICON_OPTIONS.map((opt) => (
              <RetroButton
                key={opt.name}
                compact
                aria-label={`Icon ${opt.label}`}
                aria-pressed={icon === opt.name}
                variant={icon === opt.name ? 'primary' : 'default'}
                onClick={() => setIcon(opt.name)}
              >
                <PixelIcon name={opt.name} size={16} />
              </RetroButton>
            ))}
          </div>
        </div>

        {/* Color Swatches */}
        <div>
          <span className="retro-label">Accent Color</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Select color ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                style={{
                  width: 44,
                  height: 44,
                  background: c,
                  border: color === c ? '3px solid #111111' : '2px solid #ffffff',
                  boxShadow: 'var(--bevel-outset)',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </div>

        {/* Tracking Type */}
        <div className="retro-groupbox">
          <span className="retro-groupbox__legend">Tracking Type</span>
          <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
            <RetroSelect
              label="Type"
              value={type}
              onChange={(e) => {
                const next = e.target.value as HabitType;
                setType(next);
                if (next === 'count' && target < 2) setTarget(8);
                if (next === 'timer' && target < 2) setTarget(15);
              }}
            >
              <option value="boolean">Yes / No Check-in</option>
              <option value="count">Numeric Count (e.g. 8 glasses)</option>
              <option value="timer">Timed Duration (minutes)</option>
              <option value="checklist">Checklist (sub-tasks)</option>
            </RetroSelect>

            {type === 'count' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <RetroInput
                  label="Daily Target"
                  type="number"
                  min={1}
                  value={target}
                  onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))}
                />
                <RetroInput
                  label="Unit"
                  placeholder="glasses, pages..."
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </div>
            )}

            {type === 'timer' && (
              <RetroInput
                label="Target Duration (minutes)"
                type="number"
                min={1}
                value={target}
                onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))}
              />
            )}

            {type === 'checklist' && (
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <div style={{ flex: 1 }}>
                    <RetroInput
                      aria-label="New checklist sub-task"
                      placeholder="Add sub-task..."
                      value={newCheckItem}
                      onChange={(e) => setNewCheckItem(e.target.value)}
                    />
                  </div>
                  <RetroButton
                    onClick={() => {
                      if (!newCheckItem.trim()) return;
                      setChecklistItems((prev) => [
                        ...prev,
                        { id: `ci_${Date.now()}`, label: newCheckItem.trim() },
                      ]);
                      setNewCheckItem('');
                    }}
                  >
                    Add
                  </RetroButton>
                </div>
                {checklistItems.map((ci) => (
                  <div
                    key={ci.id}
                    className="retro-sunken"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span>{ci.label}</span>
                    <RetroButton
                      compact
                      variant="danger"
                      onClick={() =>
                        setChecklistItems((prev) =>
                          prev.filter((item) => item.id !== ci.id)
                        )
                      }
                    >
                      Remove
                    </RetroButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Frequency */}
        <div className="retro-groupbox">
          <span className="retro-groupbox__legend">Schedule & Frequency</span>
          <div style={{ display: 'grid', gap: 8, marginTop: 6 }}>
            <RetroSelect
              label="Frequency"
              value={freqKind}
              onChange={(e) => setFreqKind(e.target.value as FrequencyKind)}
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Specific Weekdays</option>
              <option value="x_per_week">X Times Per Week</option>
              <option value="every_n_days">Every N Days</option>
              <option value="monthly">Monthly (specific days)</option>
            </RetroSelect>

            {freqKind === 'weekdays' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {WEEKDAY_LABELS.map((lbl, idx) => (
                  <RetroButton
                    key={lbl}
                    compact
                    variant={weekdays.includes(idx) ? 'primary' : 'default'}
                    onClick={() => toggleWeekday(idx)}
                  >
                    {lbl}
                  </RetroButton>
                ))}
              </div>
            )}

            {freqKind === 'x_per_week' && (
              <RetroInput
                label="Times per week"
                type="number"
                min={1}
                max={7}
                value={targetPerWeek}
                onChange={(e) =>
                  setTargetPerWeek(Math.min(7, Math.max(1, Number(e.target.value) || 1)))
                }
              />
            )}

            {freqKind === 'every_n_days' && (
              <RetroInput
                label="Repeat every N days"
                type="number"
                min={2}
                value={intervalDays}
                onChange={(e) =>
                  setIntervalDays(Math.max(2, Number(e.target.value) || 2))
                }
              />
            )}

            {freqKind === 'monthly' && (
              <RetroInput
                label="Days of month (comma-separated, e.g. 1, 15)"
                value={monthDaysText}
                onChange={(e) => setMonthDaysText(e.target.value)}
              />
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 8,
              }}
            >
              <RetroInput
                label="Start Date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <RetroInput
                label="End Date (optional)"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
              <RetroInput
                label="Grace Days / Week"
                type="number"
                min={0}
                max={3}
                value={graceDaysPerWeek}
                onChange={(e) =>
                  setGraceDaysPerWeek(Math.min(3, Math.max(0, Number(e.target.value) || 0)))
                }
              />
            </div>
          </div>
        </div>

        {/* Reminders */}
        <div className="retro-groupbox">
          <span className="retro-groupbox__legend">Reminder Times</span>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <div style={{ flex: 1 }}>
              <RetroInput
                aria-label="Reminder time"
                type="time"
                value={newReminderTime}
                onChange={(e) => setNewReminderTime(e.target.value)}
              />
            </div>
            <RetroButton
              onClick={() => {
                if (!newReminderTime || reminderTimes.includes(newReminderTime)) return;
                setReminderTimes((prev) => [...prev, newReminderTime].sort());
              }}
            >
              Add Time
            </RetroButton>
          </div>
          {reminderTimes.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {reminderTimes.map((t) => (
                <RetroButton
                  key={t}
                  compact
                  onClick={() =>
                    setReminderTimes((prev) => prev.filter((item) => item !== t))
                  }
                >
                  {t} ×
                </RetroButton>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <RetroButton onClick={() => navigate(-1)}>Cancel</RetroButton>
          <RetroButton type="submit" variant="primary">
            {existing ? 'Save Changes' : 'Create Habit'}
          </RetroButton>
        </div>
      </form>
    </Window>
  );
};
