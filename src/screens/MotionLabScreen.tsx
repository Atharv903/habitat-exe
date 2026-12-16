import React, { useEffect, useState } from 'react';
import { MotionConfig, m } from 'motion/react';
import { useHabitatStore } from '../store/useHabitatStore';
import { saveSettings } from '../lib/sync';
import type { ThemeVariant } from '../types/habitat';
import {
  Badge,
  Button,
  HeatmapCell,
  ListRow,
  PixelRing,
  ProgressBar,
  SegmentedControl,
  Slider,
  Toggle,
  Window,
} from '../ui';
import {
  MilestoneOverlay,
  MotionTimeScaleProvider,
  PixelConfettiBurst,
  PullToSyncWrapper,
  RollingNumber,
  StreakChainPearls,
  SwipeableHabitRow,
  VelocitySheet,
  computeStaggerDelayMs,
  feedbackOrchestrator,
  getMotionSnapshot,
  getThemeTransition,
  subscribeFrameMetrics,
  type CheckInVariation,
  type FrameMetricsSnapshot,
} from '../shared/motion';

export const MotionLabScreen: React.FC = () => {
  const { settings, pushToast } = useHabitatStore();
  const [metrics, setMetrics] = useState<FrameMetricsSnapshot>(() =>
    getMotionSnapshot()
  );
  const [timeScalePct, setTimeScalePct] = useState(100);
  const [reducedOverride, setReducedOverride] = useState(false);

  // Showcase states
  const [burstKey, setBurstKey] = useState(0);
  const [burstVariant, setBurstVariant] = useState<CheckInVariation>(0);
  const [streakCount, setStreakCount] = useState(5);
  const [doneCount, setDoneCount] = useState(3);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [milestoneOpen, setMilestoneOpen] = useState(false);
  const [heatmapEpoch, setHeatmapEpoch] = useState(1);
  const [binTrashed, setBinTrashed] = useState(false);
  const [syncingDemo, setSyncingDemo] = useState(false);
  const [swipeLog, setSwipeLog] = useState('drag row right or left');

  useEffect(() => subscribeFrameMetrics(setMetrics), []);

  const timeScale = Math.max(0.1, timeScalePct / 100);
  const effectiveReduced = reducedOverride || settings.reduceMotion;

  const fireCheckIn = (variant: CheckInVariation) => {
    setBurstVariant(variant);
    setBurstKey((k) => k + 1);
    setStreakCount((s) => s + 1);
    setDoneCount((d) => (d >= 5 ? 1 : d + 1));
    feedbackOrchestrator.triggerCheckIn({
      habitId: `motion-lab-${variant}`,
      streak: variant === 'rare' ? 7 : streakCount + 1,
      importance: variant === 'rare' ? 'high' : 'normal',
      sequenceNumber: typeof variant === 'number' ? variant : 7,
    });
  };

  const triggerTrashDemo = () => {
    setBinTrashed(true);
    feedbackOrchestrator.triggerTrash('delete');
    pushToast({
      title: 'Moved to Recycle Bin',
      message: 'Restorable within 30 days.',
      actionLabel: 'Undo',
      onAction: () => {
        setBinTrashed(false);
        feedbackOrchestrator.triggerTrash('restore');
      },
    });
  };

  return (
    <MotionTimeScaleProvider
      timeScale={timeScale}
      forceReducedMotion={effectiveReduced}
    >
      <MotionConfig reducedMotion={effectiveReduced ? 'always' : 'user'}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--sp-3)',
          }}
        >
          {/* Telemetry & Controls */}
          <Window
            title="/motion-lab"
            headerRight={
              <Badge
                tone={
                  metrics.tier === 'full'
                    ? 'accent'
                    : metrics.tier === 'reduced'
                      ? 'default'
                      : 'danger'
                }
              >
                {metrics.fps}fps · {metrics.tier}
              </Badge>
            }
          >
            <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
              <SegmentedControl
                ariaLabel="Theme"
                options={[
                  { value: 'teal' as ThemeVariant, label: 'Teal' },
                  { value: 'terminal' as ThemeVariant, label: 'Terminal' },
                  { value: 'fluorescent' as ThemeVariant, label: 'Fluorescent' },
                  { value: 'amber' as ThemeVariant, label: 'Amber' },
                  { value: 'olive' as ThemeVariant, label: 'Olive' },
                ]}
                value={settings.theme}
                onChange={(theme) => void saveSettings({ theme })}
              />
              <Slider
                label="Slow-Motion Speed"
                value={timeScalePct}
                min={10}
                max={100}
                unit="%"
                onChange={setTimeScalePct}
              />
              <Toggle
                checked={effectiveReduced}
                onChange={setReducedOverride}
                label="Reduced-motion crossfade mode"
              />
            </div>
          </Window>

          {/* 1. Check-in Sequence + Rolling Numbers + Streak Pearls */}
          <Window title="1. Check-In Variations, Rolling Digits & Streak Pearls">
            <div style={{ display: 'grid', gap: 'var(--sp-3)', position: 'relative' }}>
              <PixelConfettiBurst
                burstKey={burstKey}
                variant={burstVariant}
                count={burstVariant === 'rare' ? 16 : 10}
              />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--sp-3)',
                  flexWrap: 'wrap',
                }}
              >
                <PixelRing percent={(doneCount / 5) * 100} size={56} />
                <div style={{ flex: 1, minWidth: 160, display: 'grid', gap: 'var(--sp-1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
                    <RollingNumber value={doneCount} suffix="/5 done" />
                    <StreakChainPearls streak={streakCount} pulseKey={burstKey} />
                  </div>
                  <ProgressBar value={doneCount} max={5} segments={10} />
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
                <Button compact variant="primary" onClick={() => fireCheckIn(0)}>
                  Replay Var 1
                </Button>
                <Button compact onClick={() => fireCheckIn(1)}>
                  Replay Var 2
                </Button>
                <Button compact onClick={() => fireCheckIn(2)}>
                  Replay Var 3
                </Button>
                <Button compact variant="primary" onClick={() => fireCheckIn('rare')}>
                  Rare Milestone
                </Button>
              </div>
            </div>
          </Window>

          {/* 2. Gesture Swipe Row & Velocity Sheet */}
          <Window title="2. Gesture Physics (Swipe Row & Drag Sheet)">
            <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
              <SwipeableHabitRow
                onComplete={() => setSwipeLog('Committed: Complete (right swipe)')}
                onSkip={() => setSwipeLog('Committed: Skip (left swipe)')}
              >
                <ListRow
                  title="Morning hydration check"
                  subtitle={swipeLog}
                  trailing={
                    <Button compact onClick={() => fireCheckIn(0)}>
                      Tap
                    </Button>
                  }
                />
              </SwipeableHabitRow>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
                <Button compact onClick={() => setSheetOpen(true)}>
                  Open Drag-to-Dismiss Sheet
                </Button>
                <Button
                  compact
                  onClick={() => {
                    feedbackOrchestrator.triggerMilestone();
                    setMilestoneOpen(true);
                  }}
                >
                  Trigger Milestone Moment
                </Button>
              </div>
            </div>
          </Window>

          {/* 3. Delete to Bin + Heatmap Boot-In + Pull-to-Sync */}
          <Window title="3. Heatmap Boot-In (<= 300ms), Bin Shrink & Pull-to-Sync">
            <PullToSyncWrapper
              syncing={syncingDemo}
              onRefresh={() => {
                setSyncingDemo(true);
                setTimeout(() => setSyncingDemo(false), 750);
              }}
            >
              <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, minmax(0, 26px))',
                    gap: 'var(--sp-1)',
                  }}
                >
                  {Array.from({ length: 28 }).map((_, idx) => {
                    const col = idx % 7;
                    const delaySec =
                      computeStaggerDelayMs(col, 7, 240) /
                      1000 /
                      Math.max(0.1, timeScale);
                    const lvl = (idx % 5) as 0 | 1 | 2 | 3 | 4;
                    return (
                      <m.div
                        key={`${heatmapEpoch}-${idx}`}
                        initial={effectiveReduced ? { opacity: 0.4 } : { opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.14 / timeScale, delay: delaySec }}
                      >
                        <HeatmapCell level={lvl} label={`Day ${idx + 1}`} />
                      </m.div>
                    );
                  })}
                </div>

                <m.div
                  animate={
                    binTrashed
                      ? { scale: 0.75, opacity: 0.2, x: 40 }
                      : { scale: 1, opacity: 1, x: 0 }
                  }
                  transition={getThemeTransition(
                    settings.theme,
                    'snappy',
                    effectiveReduced,
                    timeScale
                  )}
                >
                  <ListRow
                    title="Archivable routine item"
                    subtitle={binTrashed ? 'In Recycle Bin' : 'Active item'}
                    trailing={
                      binTrashed ? (
                        <Button
                          compact
                          variant="primary"
                          onClick={() => {
                            setBinTrashed(false);
                            feedbackOrchestrator.triggerTrash('restore');
                          }}
                        >
                          Restore
                        </Button>
                      ) : (
                        <Button compact variant="danger" onClick={triggerTrashDemo}>
                          Delete to Bin
                        </Button>
                      )
                    }
                  />
                </m.div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
                  <Button compact onClick={() => setHeatmapEpoch((e) => e + 1)}>
                    Replay Heatmap Boot-In
                  </Button>
                  <Button
                    compact
                    onClick={() => {
                      feedbackOrchestrator.triggerPullSync();
                      setSyncingDemo(true);
                      setTimeout(() => setSyncingDemo(false), 750);
                    }}
                  >
                    Replay Pull-Sync Pulse
                  </Button>
                </div>
              </div>
            </PullToSyncWrapper>
          </Window>

          <VelocitySheet
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            title="Swipe Down to Dismiss"
          >
            <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
              <p style={{ margin: 0, fontSize: 'var(--fs-sm)' }}>
                Drag downward past 110px or flick down to scrub the backdrop and dismiss smoothly.
              </p>
              <Button variant="primary" onClick={() => setSheetOpen(false)}>
                Close Sheet
              </Button>
            </div>
          </VelocitySheet>

          <MilestoneOverlay
            open={milestoneOpen}
            title="7-day rhythm steady"
            subtitle="seven consecutive quiet check-ins recorded."
            streak={7}
            onDismiss={() => setMilestoneOpen(false)}
          />
        </div>
      </MotionConfig>
    </MotionTimeScaleProvider>
  );
};
