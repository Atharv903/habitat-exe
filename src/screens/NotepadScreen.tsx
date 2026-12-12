import React, { useState } from 'react';
import { useHabitatStore } from '../store/useHabitatStore';
import { formatHumanDate, getEffectiveDate } from '../lib/dates';
import { Button, TextField, Window } from '../ui';

const NOTES_KEY = 'habitat_daily_notes_v1';

function loadNotes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(NOTES_KEY) || '{}');
  } catch {
    return {};
  }
}

export const NotepadScreen: React.FC = () => {
  const { settings, pushToast } = useHabitatStore();
  const today = getEffectiveDate(new Date(), settings.rolloverHour);
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState<Record<string, string>>(loadNotes);

  const text = notes[date] ?? '';

  const save = () => {
    const next = { ...notes, [date]: text };
    setNotes(next);
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    pushToast({ title: 'Note saved', message: `${date} updated.` });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title={`NOTEPAD.EXE — ${formatHumanDate(date)}`}
        headerRight={<Button compact variant="primary" onClick={save}>Save</Button>}
      >
        <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
          <TextField
            label="Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <textarea
            className="ui-field__input"
            style={{ minHeight: 220, resize: 'vertical' }}
            aria-label="Daily note"
            placeholder="quiet observations for this day..."
            value={text}
            onChange={(e) => setNotes({ ...notes, [date]: e.target.value })}
          />
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            Linked to Calendar dot markers and the Day Inspector.
          </div>
        </div>
      </Window>
    </div>
  );
};
