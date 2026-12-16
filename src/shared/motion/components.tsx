import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AnimatePresence,
  animate,
  m,
  useMotionValue,
  useTransform,
} from 'motion/react';
import { useDrag } from '@use-gesture/react';
import { useHabitatStore } from '../../store/useHabitatStore';
import type { ThemeVariant } from '../../types/habitat';
import { feedbackOrchestrator, type CheckInVariation } from './feedbackOrchestrator';
import {
  getThemeTransition,
  useMotionRuntime,
} from './tokens';

export interface RollingNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  prefix = '',
  suffix = '',
  className = '',
}) => {
  const theme = useHabitatStore((s) => s.settings.theme);
  const reduceMotion = useHabitatStore((s) => s.settings.reduceMotion);
  const { timeScale, forceReducedMotion } = useMotionRuntime();
  const reduced = forceReducedMotion ?? reduceMotion;
  const transition = useMemo(
    () => getThemeTransition(theme, 'snappy', reduced, timeScale),
    [reduced, theme, timeScale]
  );

  return (
    <span className={`ui-rolling-num ${className}`.trim()}>
      {prefix}
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={value}
          initial={reduced ? { opacity: 0.4 } : { y: 12, opacity: 0 }}
          animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: -12, opacity: 0 }}
          transition={transition}
          style={{ display: 'inline-block' }}
        >
          {value}
        </m.span>
      </AnimatePresence>
      {suffix}
    </span>
  );
};

const GLYPHS_BY_THEME: Record<ThemeVariant, readonly string[]> = {
  teal: ['▪', '◆', '+', '✦', '▪'],
  terminal: ['*', '+', '▓', '#', '▪'],
  fluorescent: ['▪', '+', '□', '◆', '•'],
  amber: ['■', '▪', '+', '◆', '▪'],
  olive: ['■', '▪', '+', '◆', '▪'],
};

export interface PixelConfettiBurstProps {
  burstKey: number;
  variant?: CheckInVariation;
  theme?: ThemeVariant;
  count?: number;
}

export const PixelConfettiBurst: React.FC<PixelConfettiBurstProps> = ({
  burstKey,
  variant = 0,
  theme: themeProp,
  count = 10,
}) => {
  const storeTheme = useHabitatStore((s) => s.settings.theme);
  const reduceMotion = useHabitatStore((s) => s.settings.reduceMotion);
  const { timeScale, forceReducedMotion } = useMotionRuntime();
  const reduced = forceReducedMotion ?? reduceMotion;
  const theme = themeProp ?? storeTheme;
  const glyphs = GLYPHS_BY_THEME[theme];

  const particles = useMemo(() => {
    if (burstKey <= 0 || reduced) return [];
    const n = Math.max(4, Math.min(20, count));
    const spreadBase = variant === 1 ? 15 : variant === 2 ? -15 : 0;
    return Array.from({ length: n }, (_, i) => {
      const ratio = i / n;
      const angle = ((ratio * 360 + spreadBase + (burstKey % 3) * 19) * Math.PI) / 180;
      const dist = (variant === 'rare' ? 54 : 38) + ((i * 11) % 24);
      return {
        id: `${burstKey}-${i}`,
        tx: Math.round(Math.cos(angle) * dist),
        ty: Math.round(Math.sin(angle) * dist - (variant === 'rare' ? 10 : 4)),
        rot: ((i % 2 === 0 ? 1 : -1) * (45 + (i % 4) * 30)),
        glyph: glyphs[i % glyphs.length],
        delay: (i % 4) * 0.015,
      };
    });
  }, [burstKey, count, glyphs, reduced, variant]);

  if (particles.length === 0) return null;

  const duration = (variant === 'rare' ? 0.55 : 0.4) / Math.max(0.1, timeScale);

  return (
    <span className="ui-confetti-layer" aria-hidden="true">
      {particles.map((p) => (
        <m.span
          key={p.id}
          className={`ui-confetti-particle ${
            variant === 'rare' ? 'ui-confetti-particle--rare' : ''
          }`}
          initial={{ x: 0, y: 0, scale: 0.5, opacity: 1, rotate: 0 }}
          animate={{ x: p.tx, y: p.ty, scale: 1.05, opacity: 0, rotate: p.rot }}
          transition={{ duration, delay: p.delay, ease: [0.22, 1, 0.36, 1] }}
        >
          {p.glyph}
        </m.span>
      ))}
    </span>
  );
};

export interface StreakChainPearlsProps {
  streak: number;
  pulseKey?: number;
}

export const StreakChainPearls: React.FC<StreakChainPearlsProps> = ({
  streak,
  pulseKey = 0,
}) => {
  const theme = useHabitatStore((s) => s.settings.theme);
  const reduceMotion = useHabitatStore((s) => s.settings.reduceMotion);
  const { timeScale, forceReducedMotion } = useMotionRuntime();
  const reduced = forceReducedMotion ?? reduceMotion;
  const visible = Math.min(7, Math.max(0, streak));
  const extra = Math.max(0, streak - 7);
  const transition = useMemo(
    () => getThemeTransition(theme, 'rubberBand', reduced, timeScale),
    [reduced, theme, timeScale]
  );

  if (streak <= 0) {
    return (
      <span className="ui-pearls" aria-label="0 day streak">
        <span className="ui-pearl ui-pearl--muted" />
      </span>
    );
  }

  return (
    <span className="ui-pearls" aria-label={`${streak} day streak`}>
      {Array.from({ length: visible }).map((_, i) => {
        const isTip = i === visible - 1;
        return (
          <m.span
            key={isTip ? `tip-${visible}-${pulseKey}` : `p-${i}`}
            className="ui-pearl"
            initial={
              isTip && !reduced ? { scale: 0.2, opacity: 0 } : { scale: 1, opacity: 1 }
            }
            animate={{ scale: 1, opacity: 1 }}
            transition={transition}
          />
        );
      })}
      {extra > 0 && (
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--fs-xs)',
            marginLeft: 2,
          }}
        >
          +{extra}
        </span>
      )}
    </span>
  );
};

export interface SwipeableHabitRowProps {
  onComplete: (clientX?: number) => void;
  onSkip: (clientX?: number) => void;
  disabled?: boolean;
  children: React.ReactNode;
}

const SWIPE_COMMIT_PX = 84;
const SWIPE_MAX_PX = 128;

export const SwipeableHabitRow: React.FC<SwipeableHabitRowProps> = ({
  onComplete,
  onSkip,
  disabled = false,
  children,
}) => {
  const theme = useHabitatStore((s) => s.settings.theme);
  const reduceMotion = useHabitatStore((s) => s.settings.reduceMotion);
  const { timeScale, forceReducedMotion } = useMotionRuntime();
  const reduced = forceReducedMotion ?? reduceMotion;

  const x = useMotionValue(0);
  const detentHitRef = useRef<'left' | 'right' | null>(null);
  const doneOpacity = useTransform(x, [12, SWIPE_COMMIT_PX], [0.15, 1]);
  const skipOpacity = useTransform(x, [-SWIPE_COMMIT_PX, -12], [1, 0.15]);

  const bind = useDrag(
    ({ down, movement: [mx], velocity: [vx], direction: [dx], event }) => {
      if (disabled) return;
      const clamped = Math.max(-SWIPE_MAX_PX, Math.min(SWIPE_MAX_PX, mx));
      if (down) {
        x.set(clamped);
        if (clamped >= SWIPE_COMMIT_PX && detentHitRef.current !== 'right') {
          detentHitRef.current = 'right';
          feedbackOrchestrator.triggerStepperTick(1);
        } else if (clamped <= -SWIPE_COMMIT_PX && detentHitRef.current !== 'left') {
          detentHitRef.current = 'left';
          feedbackOrchestrator.triggerStepperTick(0);
        } else if (Math.abs(clamped) < SWIPE_COMMIT_PX * 0.7) {
          detentHitRef.current = null;
        }
        return;
      }

      detentHitRef.current = null;
      const clientX =
        event && 'clientX' in event
          ? (event as PointerEvent).clientX
          : undefined;
      const fastRight = dx > 0 && vx > 0.45 && mx > 36;
      const fastLeft = dx < 0 && vx > 0.45 && mx < -36;

      if (mx >= SWIPE_COMMIT_PX || fastRight) {
        feedbackOrchestrator.triggerSwipeCommit('complete', clientX);
        onComplete(clientX);
      } else if (mx <= -SWIPE_COMMIT_PX || fastLeft) {
        feedbackOrchestrator.triggerSwipeCommit('skip', clientX);
        onSkip(clientX);
      }

      const snapTransition = getThemeTransition(theme, 'snappy', reduced, timeScale);
      void animate(x, 0, snapTransition);
    },
    {
      axis: 'x',
      filterTaps: true,
      pointer: { touch: true },
    }
  );

  return (
    <div className="ui-swipe-wrap">
      <div className="ui-swipe-rails" aria-hidden="true">
        <m.span className="ui-swipe-rail--done" style={{ opacity: doneOpacity }}>
          ✓ DONE
        </m.span>
        <m.span className="ui-swipe-rail--skip" style={{ opacity: skipOpacity }}>
          SKIP →
        </m.span>
      </div>
      <div {...bind()} style={{ touchAction: 'pan-y' }}>
        <m.div className="ui-swipe-fg" style={{ x }}>
          {children}
        </m.div>
      </div>
    </div>
  );
};

export interface VelocitySheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const VelocitySheet: React.FC<VelocitySheetProps> = ({
  open,
  onClose,
  title,
  children,
}) => {
  const theme = useHabitatStore((s) => s.settings.theme);
  const reduceMotion = useHabitatStore((s) => s.settings.reduceMotion);
  const { timeScale, forceReducedMotion } = useMotionRuntime();
  const reduced = forceReducedMotion ?? reduceMotion;
  const y = useMotionValue(0);
  const backdropOpacity = useTransform(y, [0, 220], [1, 0.2]);
  const transition = useMemo(
    () => getThemeTransition(theme, 'snappy', reduced, timeScale),
    [reduced, theme, timeScale]
  );

  useEffect(() => {
    if (open) y.set(0);
  }, [open, y]);

  const bind = useDrag(
    ({ down, movement: [, my], velocity: [, vy], direction: [, dy] }) => {
      const clamped = Math.max(0, my);
      if (down) {
        y.set(clamped);
        return;
      }
      if (clamped > 110 || (dy > 0 && vy > 0.55 && clamped > 36)) {
        onClose();
        return;
      }
      void animate(y, 0, transition);
    },
    { axis: 'y', filterTaps: true }
  );

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="ui-sheet-backdrop"
          style={{ opacity: backdropOpacity }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 / Math.max(0.1, timeScale) }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div {...bind()} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <m.div
              className="ui-sheet-panel"
              role="dialog"
              aria-modal="true"
              aria-label={title ?? 'Sheet'}
              style={{ y }}
              initial={reduced ? { opacity: 0 } : { y: 48, opacity: 0 }}
              animate={reduced ? { opacity: 1 } : { y: 0, opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { y: 120, opacity: 0 }}
              transition={transition}
            >
              <div className="ui-sheet-handle" aria-hidden="true" />
              {title && (
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'var(--fs-lg)',
                    marginBottom: 'var(--sp-2)',
                  }}
                >
                  {title}
                </div>
              )}
              {children}
            </m.div>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export interface PullToSyncWrapperProps {
  onRefresh: () => void | Promise<void>;
  syncing?: boolean;
  children: React.ReactNode;
}

export const PullToSyncWrapper: React.FC<PullToSyncWrapperProps> = ({
  onRefresh,
  syncing = false,
  children,
}) => {
  const [pullPx, setPullPx] = useState(0);
  const triggeredRef = useRef(false);

  const bind = useDrag(
    ({ down, movement: [, my] }) => {
      if (typeof window !== 'undefined' && window.scrollY > 4) return;
      if (my <= 0) {
        setPullPx(0);
        return;
      }
      const damped = Math.min(72, Math.round(my * 0.45));
      if (down) {
        setPullPx(damped);
        if (damped >= 48 && !triggeredRef.current) {
          triggeredRef.current = true;
          feedbackOrchestrator.triggerPullSync();
        }
        return;
      }
      const shouldRefresh = damped >= 48;
      triggeredRef.current = false;
      setPullPx(0);
      if (shouldRefresh) {
        void onRefresh();
      }
    },
    { axis: 'y', filterTaps: true }
  );

  const height = syncing ? 24 : pullPx;

  return (
    <div {...bind()} className="ui-pull-wrap">
      <div
        className="ui-pull-indicator"
        style={{ height, transition: 'height 150ms ease-out' }}
        aria-live="polite"
      >
        {(syncing || pullPx > 10) && (
          <span>
            {syncing
              ? 'Synchronizing records...'
              : pullPx >= 48
                ? 'Release to sync'
                : 'Pull to sync'}
          </span>
        )}
      </div>
      {children}
    </div>
  );
};

export interface MilestoneOverlayProps {
  open: boolean;
  title: string;
  subtitle: string;
  streak: number;
  onDismiss: () => void;
}

export const MilestoneOverlay: React.FC<MilestoneOverlayProps> = ({
  open,
  title,
  subtitle,
  streak,
  onDismiss,
}) => {
  const theme = useHabitatStore((s) => s.settings.theme);
  const reduceMotion = useHabitatStore((s) => s.settings.reduceMotion);
  const { timeScale, forceReducedMotion } = useMotionRuntime();
  const reduced = forceReducedMotion ?? reduceMotion;
  const transition = useMemo(
    () => getThemeTransition(theme, 'heavy', reduced, timeScale),
    [reduced, theme, timeScale]
  );

  const content = (
    <AnimatePresence>
      {open && (
        <m.div
          className="ui-milestone-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 / Math.max(0.1, timeScale) }}
          onClick={onDismiss}
        >
          <m.div
            className="ui-milestone-card"
            initial={reduced ? { opacity: 0 } : { scale: 0.9, y: 16, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { scale: 1, y: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { scale: 0.95, opacity: 0 }}
            transition={transition}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', color: 'var(--ui-accent)' }}>
              MILESTONE · {streak}D
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-xl)' }}>
              {title}
            </div>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
              {subtitle}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                className="ui-btn ui-btn--primary"
                onClick={onDismiss}
              >
                Continue
              </button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }
  return content;
};
