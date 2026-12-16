import React, { createContext, useContext } from 'react';
import type { Transition } from 'motion/react';
import type { ThemeVariant } from '../../types/habitat';

export type SpringPresetName = 'snappy' | 'gentle' | 'heavy' | 'rubberBand';

export const SPRINGS: Record<
  SpringPresetName,
  { stiffness: number; damping: number; mass: number; bounce?: number }
> = {
  snappy: { stiffness: 460, damping: 30, mass: 0.75 },
  gentle: { stiffness: 260, damping: 24, mass: 0.9 },
  heavy: { stiffness: 320, damping: 32, mass: 1.3 },
  rubberBand: { stiffness: 380, damping: 18, mass: 0.8 },
};

export const DURATIONS = {
  instant: 0.08,
  fast: 0.15,
  normal: 0.25,
  slow: 0.4,
} as const;

export const EASINGS = {
  outCubic: [0.22, 1, 0.36, 1] as const,
  snap: [0.2, 0.9, 0.2, 1] as const,
  stepped4: [0.25, 1, 0.25, 1] as const,
};

/**
 * Computes capped stagger delay (ms) so even large lists/heatmaps complete
 * their entrance cascade within `capMs` (default 240ms <= 300ms bar).
 */
export function computeStaggerDelayMs(
  index: number,
  total: number,
  capMs = 240
): number {
  if (total <= 1 || index <= 0) return 0;
  const step = Math.min(28, capMs / Math.max(1, total - 1));
  return Math.round(Math.min(capMs, index * step));
}

export function getThemeTransition(
  theme: ThemeVariant,
  preset: SpringPresetName = 'snappy',
  reducedMotion = false,
  timeScale = 1
): Transition {
  const safeScale = Math.max(0.1, Math.min(1, timeScale));
  const multiplier = 1 / safeScale;

  if (reducedMotion) {
    return {
      type: 'tween',
      duration: DURATIONS.fast * multiplier,
      ease: 'linear',
    };
  }

  if (theme === 'amber' || theme === 'olive') {
    const baseDur =
      preset === 'heavy'
        ? DURATIONS.normal
        : preset === 'gentle'
          ? 0.18
          : DURATIONS.fast;
    return {
      type: 'tween',
      duration: baseDur * multiplier,
      ease: EASINGS.stepped4,
    };
  }

  if (safeScale < 0.99) {
    const baseDur =
      preset === 'heavy'
        ? DURATIONS.slow
        : preset === 'gentle'
          ? 0.3
          : DURATIONS.normal;
    return {
      type: 'tween',
      duration: baseDur * multiplier,
      ease: EASINGS.outCubic,
    };
  }

  const sp = SPRINGS[preset];
  if (theme === 'terminal') {
    return {
      type: 'spring',
      stiffness: Math.round(sp.stiffness * 1.15),
      damping: Math.round(sp.damping * 1.1),
      mass: sp.mass,
    };
  }

  return {
    type: 'spring',
    stiffness: sp.stiffness,
    damping: sp.damping,
    mass: sp.mass,
  };
}

export interface MotionLabRuntimeConfig {
  timeScale: number;
  forceReducedMotion: boolean | null;
}

export const MotionRuntimeContext = createContext<MotionLabRuntimeConfig>({
  timeScale: 1,
  forceReducedMotion: null,
});

export function useMotionRuntime(): MotionLabRuntimeConfig {
  return useContext(MotionRuntimeContext);
}

export const MotionTimeScaleProvider: React.FC<{
  timeScale: number;
  forceReducedMotion?: boolean | null;
  children: React.ReactNode;
}> = ({ timeScale, forceReducedMotion = null, children }) =>
  React.createElement(
    MotionRuntimeContext.Provider,
    { value: { timeScale, forceReducedMotion } },
    children
  );
