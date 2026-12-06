import React, { useEffect, useRef, useState } from 'react';
import { RetroButton } from '../retro/RetroButton';
import { PixelIcon } from '../icons/PixelIcon';
import { SegmentedProgress } from '../retro/SegmentedProgress';
import { soundEngine } from '../../lib/audio/SoundEngine';
import { useHabitatStore } from '../../store/useHabitatStore';
import type { Completion, Habit } from '../../types/habitat';
import type { HabitStreakStats } from '../../lib/streaks';

interface HabitRowProps {
  habit: Habit;
  completion?: Completion;
  stats: HabitStreakStats;
  onQuickComplete: () => void;
  onQuickSkip: () => void;
  onIncrementCount: (delta: number) => void;
  onSaveTimerSeconds: (seconds: number, completed: boolean) => void;
  onOpenSheet: () => void;
  onOpenDetail: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const HabitRow: React.FC<HabitRowProps> = ({
  habit,
  completion,
  stats,
  onQuickComplete,
  onQuickSkip,
  onIncrementCount,
  onSaveTimerSeconds,
  onOpenSheet,
  onOpenDetail,
}) => {
  const [swipeX, setSwipeX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const longPressRef = useRef<number | null>(null);

  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(completion?.value ?? 0);

  useEffect(() => {
    if (!timerRunning) {
      setElapsedSec(completion?.value ?? 0);
    }
  }, [completion?.value, timerRunning]);

  useEffect(() => {
    if (!timerRunning) return;
    useHabitatStore.getState().adjustActiveTimers(1);
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => {
      window.clearInterval(id);
      useHabitatStore.getState().adjustActiveTimers(-1);
    };
  }, [timerRunning]);

  const status = completion?.status;
  const isCompleted = status === 'completed';
  const isSkipped = status === 'skipped';
  const isMissed = status === 'missed';

  const progressPct = (() => {
    if (isCompleted) return 100;
    if (habit.type === 'count') {
      return Math.min(100, Math.round(((completion?.value ?? 0) / Math.max(1, habit.target)) * 100));
    }
    if (habit.type === 'timer') {
      return Math.min(100, Math.round((elapsedSec / Math.max(1, habit.target)) * 100));
    }
    if (habit.type === 'checklist') {
      const total = habit.checklistItems?.length ?? Math.max(1, habit.target);
      const done = completion?.checkedItemIds?.length ?? 0;
      return Math.min(100, Math.round((done / total) * 100));
    }
    return 0;
  })();

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    longPressRef.current = window.setTimeout(() => {
      onOpenSheet();
    }, 520);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startXRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    if (Math.abs(dx) > 10 && longPressRef.current) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
    setSwipeX(Math.max(-96, Math.min(96, dx)));
  };

  const handleTouchEnd = () => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
    if (swipeX >= 64) {
      soundEngine.play('swipe_complete', {
        pitchMultiplier: 0.95 + Math.min(1, swipeX / 96) * 0.25,
      });
      onQuickComplete();
    } else if (swipeX <= -64) {
      soundEngine.play('swipe_skip', {
        pitchMultiplier: 0.95 + Math.min(1, Math.abs(swipeX) / 96) * 0.2,
      });
      onQuickSkip();
    }
    startXRef.current = null;
    setSwipeX(0);
  };

  const handleToggleTimer = () => {
    if (timerRunning) {
      setTimerRunning(false);
      soundEngine.play(elapsedSec >= habit.target ? 'timer_finish' : 'button_up');
      onSaveTimerSeconds(elapsedSec, elapsedSec >= habit.target);
    } else {
      soundEngine.play('timer_start');
      setTimerRunning(true);
    }
  };

  return (
    <article
      className="retro-window"
      style={{
        borderLeft: `5px solid ${habit.color}`,
        transform: swipeX !== 0 ? `translateX(${swipeX}px)` : undefined,
        transition: swipeX === 0 ? 'transform 120ms ease-out' : undefined,
        opacity: isSkipped ? 0.72 : 1,
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-label={`Habit: ${habit.name}`}
    >
      <div
        className="retro-window__body"
        style={{
          padding: '8px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={onOpenDetail}
            style={{
              border: 'none',
              background: 'transparent',
              color: 'inherit',
              padding: 0,
              margin: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minWidth: 'min(180px, 100%)',
              flex: '1 1 180px',
              textAlign: 'left',
              cursor: 'pointer',
              minHeight: 44,
            }}
          >
            <PixelIcon name={habit.icon} size={24} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 15,
                  textDecoration: isCompleted ? 'line-through' : 'none',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {habit.name}
              </div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 6,
                  fontSize: 12,
                  color: 'var(--text-muted)',
                }}
              >
                <span className="retro-badge">
                  {stats.currentStreak}
                  {stats.streakUnit === 'weeks' ? 'w' : 'd'} streak
                </span>
                {habit.isQuit && <span className="retro-badge">QUIT</span>}
                {isSkipped && <span className="retro-badge">SKIPPED</span>}
                {isMissed && (
                  <span
                    className="retro-badge"
                    style={{ color: 'var(--danger-red)' }}
                  >
                    MISSED
                  </span>
                )}
                {completion?.note && <span className="retro-badge">NOTE</span>}
              </div>
            </div>
          </button>

          {/* Primary action controls by habit type */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            {habit.type === 'boolean' && (
              <RetroButton
                variant={isCompleted ? 'default' : 'primary'}
                aria-label={isCompleted ? `Undo ${habit.name}` : `Complete ${habit.name}`}
                aria-pressed={isCompleted}
                onClick={onQuickComplete}
              >
                <PixelIcon name={isCompleted ? 'check' : 'star'} size={16} />
                <span>{isCompleted ? 'Done' : habit.isQuit ? 'Avoided' : 'Check'}</span>
              </RetroButton>
            )}

            {habit.type === 'count' && (
              <>
                <RetroButton
                  compact
                  aria-label={`Decrease ${habit.name}`}
                  onClick={() => onIncrementCount(-1)}
                >
                  -
                </RetroButton>
                <span
                  className="mono-stat"
                  style={{ minWidth: 52, textAlign: 'center', fontSize: 13 }}
                >
                  {completion?.value ?? 0}/{habit.target}
                </span>
                <RetroButton
                  compact
                  variant="primary"
                  aria-label={`Increase ${habit.name}`}
                  onClick={() => onIncrementCount(1)}
                >
                  +
                </RetroButton>
              </>
            )}

            {habit.type === 'timer' && (
              <RetroButton
                variant={timerRunning ? 'danger' : isCompleted ? 'default' : 'primary'}
                onClick={handleToggleTimer}
              >
                <PixelIcon name="clock" size={16} />
                <span className="mono-stat">
                  {timerRunning ? `Stop ${formatTimer(elapsedSec)}` : isCompleted ? 'Done' : `Start ${formatTimer(elapsedSec)}`}
                </span>
              </RetroButton>
            )}

            {habit.type === 'checklist' && (
              <RetroButton variant="primary" onClick={onOpenSheet}>
                <span className="mono-stat">
                  {completion?.checkedItemIds?.length ?? 0}/
                  {habit.checklistItems?.length ?? habit.target}
                </span>
              </RetroButton>
            )}

            <RetroButton
              compact
              aria-label={`More options for ${habit.name}`}
              onClick={onOpenSheet}
            >
              •••
            </RetroButton>
          </div>
        </div>

        {(habit.type !== 'boolean' || progressPct > 0) && (
          <SegmentedProgress
            value={progressPct}
            segments={12}
            label={`${habit.name} progress`}
          />
        )}
      </div>
    </article>
  );
};
