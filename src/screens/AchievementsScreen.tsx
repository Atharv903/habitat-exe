import React, { useState } from 'react';
import { useHabitatStore } from '../store/useHabitatStore';
import { ACHIEVEMENTS } from '../lib/achievements';
import { Window } from '../components/retro/Window';
import { Dialog } from '../components/retro/Dialog';
import { PixelIcon } from '../components/icons/PixelIcon';
import type { AchievementDefinition } from '../types/habitat';

export const AchievementsScreen: React.FC = () => {
  const { unlockedAchievements } = useHabitatStore();
  const [selected, setSelected] = useState<AchievementDefinition | null>(null);

  const unlockedMap = new Map(
    unlockedAchievements.map((u) => [u.id, u.unlockedAt])
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Window
        title={`System Milestones (${unlockedAchievements.length}/${ACHIEVEMENTS.length})`}
        icon="trophy"
      >
        <p style={{ marginTop: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
          Quiet system messages recorded when persistence thresholds are met.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 8,
          }}
        >
          {ACHIEVEMENTS.map((def) => {
            const unlockedAt = unlockedMap.get(def.id);
            const isUnlocked = Boolean(unlockedAt);
            return (
              <button
                key={def.id}
                type="button"
                onClick={() => setSelected(def)}
                className="retro-window"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  opacity: isUnlocked ? 1 : 0.6,
                  padding: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <PixelIcon name={def.icon} size={24} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      {def.title}
                    </div>
                    <div className="mono-stat" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {isUnlocked
                        ? `UNLOCKED ${new Date(unlockedAt!).toLocaleDateString()}`
                        : 'LOCKED'}
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 12, marginTop: 6 }}>
                  {def.requirementText}
                </div>
              </button>
            );
          })}
        </div>
      </Window>

      <Dialog
        open={Boolean(selected)}
        title={`System Message — ${selected?.title ?? ''}`}
        icon="trophy"
        onClose={() => setSelected(null)}
        confirmLabel="OK"
        cancelLabel=""
        onConfirm={() => setSelected(null)}
      >
        <p style={{ margin: '0 0 6px 0', fontWeight: 700 }}>{selected?.title}</p>
        <p style={{ margin: '0 0 6px 0', fontSize: 13 }}>{selected?.description}</p>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Condition: {selected?.requirementText}
        </p>
      </Dialog>
    </div>
  );
};
