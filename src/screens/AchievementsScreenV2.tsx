import React, { useState } from 'react';
import { m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { ACHIEVEMENTS } from '../lib/achievements';
import { PixelIcon } from '../components/icons/PixelIcon';
import { MilestoneOverlay, computeStaggerDelayMs, feedbackOrchestrator } from '../shared/motion';
import type { AchievementDefinition } from '../types/habitat';
import { Badge, Button, Dialog, ProgressBar, Window } from '../ui';

const RARITY = ['Common', 'Uncommon', 'Rare', 'Archive'];

export const AchievementsScreenV2: React.FC = () => {
  const { unlockedAchievements, completions, settings } = useHabitatStore();
  const [selected, setSelected] = useState<AchievementDefinition | null>(null);
  const [celebrateDef, setCelebrateDef] = useState<AchievementDefinition | null>(null);
  const unlockedMap = new Map(unlockedAchievements.map((u) => [u.id, u.unlockedAt]));
  const totalDone = Object.values(completions).filter((c) => c.status === 'completed').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window title={`Trophy Case (${unlockedAchievements.length}/${ACHIEVEMENTS.length})`}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--sp-2)' }}>
          {ACHIEVEMENTS.map((def, idx) => {
            const unlockedAt = unlockedMap.get(def.id);
            const isUnlocked = Boolean(unlockedAt);
            const rarity = RARITY[idx % RARITY.length];
            const progress = isUnlocked ? 100 : Math.min(95, Math.round((totalDone / Math.max(1, (idx + 1) * 5)) * 100));
            return (
              <m.button
                key={def.id}
                type="button"
                className="ui-window"
                initial={settings.reduceMotion ? { opacity: 0.6 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: computeStaggerDelayMs(idx, ACHIEVEMENTS.length, 200) / 1000 }}
                onClick={() => setSelected(def)}
                style={{
                  textAlign: 'left',
                  padding: 'var(--sp-2)',
                  gap: 'var(--sp-2)',
                  cursor: 'pointer',
                  opacity: isUnlocked ? 1 : 0.72,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <PixelIcon name={def.icon} size={24} />
                  <Badge tone={isUnlocked ? 'success' : 'default'}>{rarity}</Badge>
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-md)' }}>{def.title}</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                  {isUnlocked ? `Unlocked ${new Date(unlockedAt!).toLocaleDateString()}` : `${progress}% toward unlock`}
                </div>
                <ProgressBar value={progress} max={100} segments={8} label={def.title} />
              </m.button>
            );
          })}
        </div>
      </Window>

      <Dialog
        open={Boolean(selected)}
        title={selected?.title ?? 'Milestone'}
        onClose={() => setSelected(null)}
        footer={
          <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
            {selected && unlockedMap.has(selected.id) && (
              <Button
                onClick={() => {
                  const def = selected;
                  setSelected(null);
                  feedbackOrchestrator.triggerMilestone();
                  setCelebrateDef(def);
                }}
              >
                Replay Unlock
              </Button>
            )}
            <Button variant="primary" onClick={() => setSelected(null)}>OK</Button>
          </div>
        }
      >
        <p style={{ margin: '0 0 8px 0' }}>{selected?.description}</p>
        <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          Condition: {selected?.requirementText}
        </p>
      </Dialog>

      <MilestoneOverlay
        open={Boolean(celebrateDef)}
        title={celebrateDef?.title ?? ''}
        subtitle={celebrateDef?.description ?? ''}
        streak={unlockedAchievements.length}
        onDismiss={() => setCelebrateDef(null)}
      />
    </div>
  );
};
