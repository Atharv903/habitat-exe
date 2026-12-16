import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parseQuickAdd, type ParsedQuickAdd } from '../../lib/quickAddParser';
import { getEffectiveDate } from '../../lib/dates';
import type { Habit, ThemeVariant } from '../../types/habitat';
import { Badge, Button, Select, TextField, Window } from '../../ui';

interface RunPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
  onCreateHabit: (habit: Habit) => Promise<void>;
  onCompleteHabit: (habit: Habit) => void;
  onSetTheme: (theme: ThemeVariant) => void;
  onToggleSound: () => void;
  habits: Habit[];
  rolloverHour: number;
}

interface PaletteCommand {
  id: string;
  label: string;
  meta: string;
  run: () => void;
}

export const RunPalette: React.FC<RunPaletteProps> = ({
  open,
  onClose,
  onNavigate,
  onCreateHabit,
  onCompleteHabit,
  onSetTheme,
  onToggleSound,
  habits,
  rolloverHour,
}) => {
  const [input, setInput] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [draft, setDraft] = useState<ParsedQuickAdd | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setInput('');
    setActiveIdx(0);
    setDraft(null);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    const trimmed = input.trim();
    if (trimmed.length >= 3 && /\d|every|daily|mon|tue|wed|thu|fri|sat|sun|no\s+/i.test(trimmed)) {
      setDraft(parseQuickAdd(trimmed));
    } else {
      setDraft(null);
    }
  }, [input]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const list: PaletteCommand[] = [
      { id: 'go-today', label: 'Open Today', meta: 'Screen', run: () => onNavigate('/') },
      { id: 'go-profile', label: 'Open Profile (USER.PRO)', meta: 'Screen', run: () => onNavigate('/profile') },
      { id: 'go-habits', label: 'Open Habits Library', meta: 'Screen', run: () => onNavigate('/habits') },
      { id: 'go-cal', label: 'Open Calendar', meta: 'Screen', run: () => onNavigate('/calendar') },
      { id: 'go-insights', label: 'Open Insights', meta: 'Screen', run: () => onNavigate('/insights') },
      { id: 'go-review', label: 'Open Weekly Review', meta: 'Screen', run: () => onNavigate('/weekly-review') },
      { id: 'go-notepad', label: 'Open Notepad (Daily Notes)', meta: 'Screen', run: () => onNavigate('/notepad') },
      { id: 'go-bin', label: 'Open Recycle Bin', meta: 'Screen', run: () => onNavigate('/recycle-bin') },
      { id: 'go-settings', label: 'Open Control Panel', meta: 'Settings', run: () => onNavigate('/settings') },
      { id: 'go-motion-lab', label: 'Open /motion-lab', meta: 'Diag', run: () => onNavigate('/motion-lab') },
      { id: 'theme-teal', label: 'Theme: Teal Desktop', meta: 'Theme', run: () => onSetTheme('teal') },
      { id: 'theme-term', label: 'Theme: Phosphor Terminal', meta: 'Theme', run: () => onSetTheme('terminal') },
      { id: 'theme-fluor', label: 'Theme: Office Fluorescent', meta: 'Theme', run: () => onSetTheme('fluorescent') },
      { id: 'theme-amber', label: 'Theme: Amber LCD', meta: 'Theme', run: () => onSetTheme('amber') },
      { id: 'theme-olive', label: 'Theme: Olive LCD', meta: 'Theme', run: () => onSetTheme('olive') },
      { id: 'toggle-sound', label: 'Toggle Sound On/Off', meta: 'Audio', run: onToggleSound },
      ...habits
        .filter((h) => !h.archived && !h.trashedAt)
        .map((h) => ({
          id: `done-${h.id}`,
          label: `Complete: ${h.name}`,
          meta: 'Habit',
          run: () => onCompleteHabit(h),
        })),
    ];
    const q = input.trim().toLowerCase();
    if (!q) return list.slice(0, 10);
    return list.filter(
      (c) => c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q)
    );
  }, [habits, input, onCompleteHabit, onNavigate, onSetTheme, onToggleSound]);

  if (!open) return null;

  const confirmDraft = async () => {
    if (!draft) return;
    const now = Date.now();
    const habit: Habit = {
      id: `hab_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: draft.name,
      icon: draft.isQuit ? 'ban' : draft.type === 'timer' ? 'clock' : 'star',
      color: 'var(--ui-accent)',
      category: 'General',
      description: '',
      type: draft.type,
      isQuit: draft.isQuit,
      target: draft.target,
      unit: draft.unit,
      frequency: draft.frequency,
      startDate: getEffectiveDate(new Date(), rolloverHour),
      reminderTimes: draft.reminderTimes,
      graceDaysPerWeek: 1,
      sortOrder: habits.length,
      archived: false,
      timeBlock: draft.timeBlock,
      createdAt: now,
      updatedAt: now,
    };
    await onCreateHabit(habit);
    onClose();
  };

  return (
    <div
      className="shell-palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Run command palette"
      onClick={onClose}
    >
      <div className="shell-palette" onClick={(e) => e.stopPropagation()}>
        <Window
          title="Run... (Commands & Quick Add)"
          onClose={onClose}
        >
          <input
            ref={inputRef}
            className="ui-field__input"
            aria-label="Run command or type a new habit"
            placeholder='Try "run 5km mon wed fri 7am" or "theme amber"'
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(commands.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                if (draft && commands.length === 0) {
                  void confirmDraft();
                } else if (commands[activeIdx]) {
                  commands[activeIdx].run();
                  onClose();
                }
              }
            }}
          />

          {draft && (
            <div
              style={{
                marginTop: 'var(--sp-2)',
                padding: 'var(--sp-2)',
                background: 'var(--bg-well)',
                boxShadow: 'var(--elev-sunken)',
                display: 'grid',
                gap: 'var(--sp-2)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-md)' }}>
                  Quick Add Preview
                </span>
                <Badge tone="accent">{draft.type}</Badge>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 'var(--sp-2)' }}>
                <TextField
                  label="Name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
                <Select
                  label="Block"
                  value={draft.timeBlock}
                  onChange={(v) => setDraft({ ...draft, timeBlock: v })}
                  options={[
                    { value: 'morning', label: 'Morning' },
                    { value: 'afternoon', label: 'Afternoon' },
                    { value: 'evening', label: 'Evening' },
                    { value: 'anytime', label: 'Anytime' },
                  ]}
                />
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                Target: {draft.type === 'timer' ? `${Math.round(draft.target / 60)} min` : `${draft.target} ${draft.unit}`} · Schedule: {draft.frequency.kind}
                {draft.reminderTimes.length > 0 ? ` · Reminder: ${draft.reminderTimes.join(', ')}` : ''}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button variant="primary" compact onClick={() => void confirmDraft()}>
                  Add habit
                </Button>
              </div>
            </div>
          )}

          <div className="shell-palette__list" role="listbox" aria-label="Commands">
            {commands.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                className={`shell-palette__item ${idx === activeIdx ? 'shell-palette__item--active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
              >
                <span>{cmd.label}</span>
                <Badge>{cmd.meta}</Badge>
              </button>
            ))}
          </div>
        </Window>
      </div>
    </div>
  );
};
