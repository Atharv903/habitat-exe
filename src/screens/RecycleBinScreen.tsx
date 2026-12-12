import React, { useMemo, useState } from 'react';
import { useHabitatStore } from '../store/useHabitatStore';
import { deleteHabit, saveHabit } from '../lib/sync';
import { daysLeftInBin, filterBinHabits, restoreHabitFromBin } from '../lib/recycleBin';
import type { Habit } from '../types/habitat';
import { Badge, Button, Dialog, EmptyState, ListRow, Window } from '../ui';

export const RecycleBinScreen: React.FC = () => {
  const { habits, settings, pushToast } = useHabitatStore();
  const [confirmDelete, setConfirmDelete] = useState<Habit | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const binItems = useMemo(() => filterBinHabits(habits), [habits]);

  const handleRestore = async (habit: Habit) => {
    await saveHabit(restoreHabitFromBin(habit));
    pushToast({
      title: 'Restored',
      message: `${habit.name} is back in your active list.`,
    });
  };

  const handleDeleteForever = async () => {
    if (!confirmDelete) return;
    await deleteHabit(confirmDelete.id);
    pushToast({
      title: 'Deleted forever',
      message: `${confirmDelete.name} has been removed.`,
    });
    setConfirmDelete(null);
  };

  const handleEmptyBin = async () => {
    for (const h of binItems) {
      await deleteHabit(h.id);
    }
    pushToast({
      title: 'Recycle Bin emptied',
      message: `Removed ${binItems.length} item(s).`,
    });
    setConfirmEmpty(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title={`Recycle Bin (${binItems.length})`}
        headerRight={
          binItems.length > 0 ? (
            <Button compact variant="danger" onClick={() => setConfirmEmpty(true)}>
              Empty bin
            </Button>
          ) : undefined
        }
      >
        {binItems.length === 0 ? (
          <EmptyState
            scene="exit"
            theme={settings.theme}
            title="The bin is empty."
            body="Deleted and archived habits stay here for 30 days."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            {binItems.map((h) => (
              <ListRow
                key={h.id}
                title={h.name}
                subtitle={`${h.category} · ${h.trashedAt ? `${daysLeftInBin(h)}d left` : 'Archived'}`}
                trailing={
                  <div style={{ display: 'flex', gap: 'var(--sp-1)', alignItems: 'center' }}>
                    <Badge>{h.trashedAt ? 'Deleted' : 'Archived'}</Badge>
                    <Button compact variant="primary" onClick={() => void handleRestore(h)}>
                      Restore
                    </Button>
                    <Button compact variant="danger" onClick={() => setConfirmDelete(h)}>
                      Delete
                    </Button>
                  </div>
                }
              />
            ))}
          </div>
        )}
      </Window>

      <Dialog
        open={Boolean(confirmDelete)}
        title="Delete forever"
        onClose={() => setConfirmDelete(null)}
        footer={
          <>
            <Button onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => void handleDeleteForever()}>
              Delete forever
            </Button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Permanently delete <strong>{confirmDelete?.name}</strong>? This cannot be undone.
        </p>
      </Dialog>

      <Dialog
        open={confirmEmpty}
        title="Empty Recycle Bin"
        onClose={() => setConfirmEmpty(false)}
        footer={
          <>
            <Button onClick={() => setConfirmEmpty(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => void handleEmptyBin()}>
              Empty bin
            </Button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Permanently delete all {binItems.length} item(s) in the Recycle Bin?
        </p>
      </Dialog>
    </div>
  );
};
