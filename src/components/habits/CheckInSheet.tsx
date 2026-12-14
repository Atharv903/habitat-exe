import React, { useEffect, useState } from 'react';
import { deleteCompletion, saveCompletion } from '../../lib/sync';
import { feedbackOrchestrator } from '../../shared/motion';
import type {
  Completion,
  CompletionStatus,
  EffortTier,
  Habit,
  MoodTag,
  SkipReason,
} from '../../types/habitat';
import {
  Button,
  Checkbox,
  Dialog,
  Stepper,
  TagChip,
  TextField,
} from '../../ui';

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

export const SKIP_REASONS: { value: SkipReason; label: string }[] = [
  { value: 'tired', label: 'Low energy' },
  { value: 'busy', label: 'Schedule clash' },
  { value: 'rest', label: 'Intentional rest' },
  { value: 'sick', label: 'Unwell' },
  { value: 'travel', label: 'Travel' },
  { value: 'forgot', label: 'Slipped mind' },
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
  const [effortTier, setEffortTier] = useState<EffortTier>('normal');
  const [skipReason, setSkipReason] = useState<SkipReason | undefined>(undefined);
  const [note, setNote] = useState('');
  const [mood, setMood] = useState<MoodTag | undefined>(undefined);

  useEffect(() => {
    if (!habit || !open) return;
    setStatus(completion?.status ?? 'completed');
    setValue(
      completion?.value ?? (habit.type === 'boolean' ? 1 : habit.target)
    );
    setCheckedIds(completion?.checkedItemIds ?? []);
    setEffortTier(completion?.effortTier ?? 'normal');
    setSkipReason(completion?.skipReason);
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
    if (status === 'completed') {
      feedbackOrchestrator.triggerCheckIn({ habitId: habit.id, streak: 1 });
    } else {
      feedbackOrchestrator.triggerStepperTick(0.5);
    }

    await saveCompletion({
      id: docId,
      habitId: habit.id,
      date: dateStr,
      status,
      value: status === 'missed' || status === 'skipped' ? 0 : value,
      checkedItemIds: habit.type === 'checklist' ? checkedIds : undefined,
      effortTier: status === 'completed' ? effortTier : undefined,
      skipReason: status === 'skipped' ? skipReason : undefined,
      note: note.trim() || undefined,
      mood,
      updatedAt: Date.now(),
    });
    onSaved?.(status);
    onClose();
  };

  const handleClear = async () => {
    feedbackOrchestrator.triggerUncheck();
    await deleteCompletion(`${habit.id}_${dateStr}`);
    onClose();
  };

  return (
    <Dialog
      open={open}
      title={`${habit.name} · ${dateStr}`}
      onClose={onClose}
      footer={
        <>
          {completion && (
            <Button variant="danger" onClick={() => void handleClear()}>
              Clear Log
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void handleSave()}>
            Save Check-In
          </Button>
        </>
      }
    >
      <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
          {(
            [
              ['completed', habit.isQuit ? 'Avoided' : 'Completed'],
              ['partial', 'Partial'],
              ['skipped', 'Skip'],
              ['missed', habit.isQuit ? 'Slip' : 'Missed'],
            ] as [CompletionStatus, string][]
          ).map(([st, label]) => (
            <TagChip
              key={st}
              label={label}
              selected={status === st}
              onClick={() => setStatus(st)}
            />
          ))}
        </div>

        {status === 'completed' && !habit.isQuit && (
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--fs-xs)',
                color: 'var(--text-muted)',
              }}
            >
              Effort tier{habit.elasticTiers ? ' (elastic habit)' : ''}:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
              {(
                [
                  ['mini', habit.elasticTiers?.mini ? `Mini: ${habit.elasticTiers.mini}` : 'Mini (bad day)'],
                  ['normal', habit.elasticTiers?.normal ? `Normal: ${habit.elasticTiers.normal}` : 'Normal'],
                  ['elite', habit.elasticTiers?.elite ? `Elite: ${habit.elasticTiers.elite}` : 'Elite'],
                ] as [EffortTier, string][]
              ).map(([tier, label]) => (
                <TagChip
                  key={tier}
                  label={label}
                  selected={effortTier === tier}
                  onClick={() => setEffortTier(tier)}
                />
              ))}
            </div>
          </div>
        )}

        {status === 'skipped' && (
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--fs-xs)',
                color: 'var(--text-muted)',
              }}
            >
              Why skip? (spot patterns later):
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
              {SKIP_REASONS.map((sr) => (
                <TagChip
                  key={sr.value}
                  label={sr.label}
                  selected={skipReason === sr.value}
                  onClick={() =>
                    setSkipReason((cur) => (cur === sr.value ? undefined : sr.value))
                  }
                />
              ))}
            </div>
          </div>
        )}

        {(habit.type === 'count' || habit.type === 'timer') &&
          (status === 'completed' || status === 'partial') && (
            <Stepper
              label={habit.type === 'timer' ? 'Seconds logged' : `${habit.unit || 'Count'}`}
              value={value}
              min={0}
              max={100000}
              onChange={setValue}
            />
          )}

        {habit.type === 'checklist' && habit.checklistItems?.length ? (
          <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
            {habit.checklistItems.map((item) => (
              <Checkbox
                key={item.id}
                checked={checkedIds.includes(item.id)}
                onChange={() => handleToggleChecklistItem(item.id)}
                label={item.label}
              />
            ))}
          </div>
        ) : null}

        <div style={{ display: 'grid', gap: 'var(--sp-1)' }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--fs-xs)',
              color: 'var(--text-muted)',
            }}
          >
            Mood check:
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-1)' }}>
            {MOODS.map((m) => (
              <TagChip
                key={m.value}
                label={m.label}
                selected={mood === m.value}
                onClick={() => setMood((cur) => (cur === m.value ? undefined : m.value))}
              />
            ))}
          </div>
        </div>

        <TextField
          label="Note (optional)"
          placeholder="what helped or got in the way?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </Dialog>
  );
};
