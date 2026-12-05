import React, { useEffect, useState } from 'react';
import { Dialog } from '../retro/Dialog';
import { RetroButton } from '../retro/RetroButton';
import { RetroInput, RetroTextarea } from '../retro/RetroInput';
import { PixelIcon } from '../icons/PixelIcon';
import { deleteCompletion, saveCompletion } from '../../lib/sync';
import type {
  Completion,
  CompletionStatus,
  Habit,
  MoodTag,
} from '../../types/habitat';

interface CheckInSheetProps {
  open: boolean;
  habit: Habit | null;
  dateStr: string;
  completion?: Completion;
  onClose: () => void;
  onSaved?: (status: CompletionStatus) => void;
}

const MOODS: { value: MoodTag; label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'focused', label: 'Focused' },
  { value: 'good', label: 'Good' },
  { value: 'tired', label: 'Tired' },
  { value: 'anxious', label: 'Anxious' },
];

export const CheckInSheet: React.FC<CheckInSheetProps> = ({
  open,
  habit,
  dateStr,
  completion,
  onClose,
  onSaved,
}) => {
  const [status, setStatus] = useState<CompletionStatus>('completed');
  const [value, setValue] = useState<number>(1);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [mood, setMood] = useState<MoodTag | undefined>(undefined);

  useEffect(() => {
    if (!habit || !open) return;
    setStatus(completion?.status ?? 'completed');
    setValue(
      completion?.value ??
        (habit.type === 'boolean' ? 1 : habit.target)
    );
    setCheckedIds(completion?.checkedItemIds ?? []);
    setNote(completion?.note ?? '');
    setMood(completion?.mood);
  }, [habit, completion, open]);

  if (!habit) return null;

  const handleToggleChecklistItem = (itemId: string) => {
    const next = checkedIds.includes(itemId)
      ? checkedIds.filter((id) => id !== itemId)
      : [...checkedIds, itemId];
    setCheckedIds(next);
    setValue(next.length);
    const total = habit.checklistItems?.length ?? 0;
    if (total > 0 && next.length >= total) {
      setStatus('completed');
    } else if (next.length > 0) {
      setStatus('partial');
    }
  };

  const handleSave = async () => {
    const docId = `${habit.id}_${dateStr}`;
    await saveCompletion({
      id: docId,
      habitId: habit.id,
      date: dateStr,
      status,
      value: status === 'missed' || status === 'skipped' ? 0 : value,
      checkedItemIds: habit.type === 'checklist' ? checkedIds : undefined,
      note: note.trim() || undefined,
      mood,
      updatedAt: Date.now(),
    });
    onSaved?.(status);
    onClose();
  };

  const handleClear = async () => {
    const docId = `${habit.id}_${dateStr}`;
    await deleteCompletion(docId);
    onClose();
  };

  return (
    <Dialog
      open={open}
      title={`${habit.name} (${dateStr})`}
      icon="info"
      onClose={onClose}
      confirmLabel="Save Check-In"
      onConfirm={() => void handleSave()}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {habit.isQuit
            ? 'Quit tracker: "Completed" logs a clean day avoided; "Missed" logs a slip.'
            : 'Log completion, partial progress, skip, or mark missed.'}
        </div>

        {/* Status selector */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(
            [
              ['completed', habit.isQuit ? 'Avoided' : 'Completed'],
              ['partial', 'Partial'],
              ['skipped', 'Skip'],
              ['missed', 'Missed'],
            ] as [CompletionStatus, string][]
          ).map(([st, label]) => (
            <RetroButton
              key={st}
              compact
              variant={status === st ? 'primary' : 'default'}
              onClick={() => setStatus(st)}
            >
              {label}
            </RetroButton>
          ))}
        </div>

        {/* Type-specific progress */}
        {habit.type === 'count' && (
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <RetroInput
                label={`Progress (${habit.unit || 'count'} / ${habit.target})`}
                type="number"
                min={0}
                value={value}
                onChange={(e) => {
                  const n = Math.max(0, Number(e.target.value) || 0);
                  setValue(n);
                  setStatus(n >= habit.target ? 'completed' : n > 0 ? 'partial' : status);
                }}
              />
            </div>
            <RetroButton
              onClick={() => {
                const n = value + 1;
                setValue(n);
                setStatus(n >= habit.target ? 'completed' : 'partial');
              }}
            >
              +1
            </RetroButton>
          </div>
        )}

        {habit.type === 'timer' && (
          <RetroInput
            label={`Elapsed minutes (target ${Math.round(habit.target / 60)} min)`}
            type="number"
            min={0}
            value={Math.round(value / 60)}
            onChange={(e) => {
              const mins = Math.max(0, Number(e.target.value) || 0);
              const secs = mins * 60;
              setValue(secs);
              setStatus(secs >= habit.target ? 'completed' : secs > 0 ? 'partial' : status);
            }}
          />
        )}

        {habit.type === 'checklist' && (
          <div className="retro-sunken" style={{ display: 'grid', gap: 6 }}>
            {(habit.checklistItems ?? []).map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <label
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 36,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleChecklistItem(item.id)}
                    style={{ width: 20, height: 20 }}
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* Mood tag */}
        <div>
          <span className="retro-label">Mood tag (optional)</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {MOODS.map((m) => (
              <RetroButton
                key={m.value}
                compact
                variant={mood === m.value ? 'primary' : 'default'}
                onClick={() =>
                  setMood((prev) => (prev === m.value ? undefined : m.value))
                }
              >
                {m.label}
              </RetroButton>
            ))}
          </div>
        </div>

        {/* Note */}
        <RetroTextarea
          label="Note (optional)"
          placeholder="Quiet hallway thoughts..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {completion && (
          <div>
            <RetroButton compact variant="danger" onClick={() => void handleClear()}>
              <PixelIcon name="warning" size={16} />
              <span>Clear Entry for {dateStr}</span>
            </RetroButton>
          </div>
        )}
      </div>
    </Dialog>
  );
};
