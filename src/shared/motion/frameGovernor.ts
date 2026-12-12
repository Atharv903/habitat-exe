import { getFeatureFlag } from '../config/featureFlags';

export type MotionTier = 'full' | 'reduced' | 'minimal';

export interface FrameMetricsSnapshot {
  fps: number;
  avgFrameMs: number;
  tier: MotionTier;
}

const FRAME_WINDOW = 48;
let currentTier: MotionTier = 'full';
let currentFps = 60;
let currentFrameMs = 16.7;
let rafId: number | null = null;
let lastTs = 0;
const samples: number[] = [];
const listeners = new Set<(snap: FrameMetricsSnapshot) => void>();

/**
 * Computes next adaptive quality tier with hysteresis so momentary 1-frame
 * dips never cause visual flickering.
 */
export function computeNextMotionTier(
  previous: MotionTier,
  fps: number
): MotionTier {
  if (previous === 'full') {
    if (fps < 28) return 'minimal';
    if (fps < 44) return 'reduced';
    return 'full';
  }
  if (previous === 'reduced') {
    if (fps < 28) return 'minimal';
    if (fps >= 52) return 'full';
    return 'reduced';
  }
  // previous === 'minimal'
  if (fps >= 40) return 'reduced';
  return 'minimal';
}

function applyTierToDom(tier: MotionTier): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motionTier = tier;
}

export function getMotionSnapshot(): FrameMetricsSnapshot {
  return {
    fps: currentFps,
    avgFrameMs: currentFrameMs,
    tier: currentTier,
  };
}

export function setManualMotionTierForTest(tier: MotionTier): void {
  currentTier = tier;
  applyTierToDom(tier);
  const snap = getMotionSnapshot();
  listeners.forEach((cb) => cb(snap));
}

export function startFrameGovernor(): () => void {
  if (typeof window === 'undefined' || rafId !== null) {
    return () => {};
  }
  applyTierToDom(currentTier);

  const step = (now: number) => {
    if (typeof document !== 'undefined' && document.hidden) {
      lastTs = now;
      rafId = window.requestAnimationFrame(step);
      return;
    }
    if (lastTs > 0) {
      const dt = now - lastTs;
      if (dt > 0 && dt < 250) {
        samples.push(dt);
        if (samples.length > FRAME_WINDOW) samples.shift();
        if (samples.length >= 16) {
          const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
          currentFrameMs = Number(avg.toFixed(1));
          currentFps = Math.min(120, Math.round(1000 / Math.max(1, avg)));
          const next = getFeatureFlag('adaptiveFrameGovernor')
            ? computeNextMotionTier(currentTier, currentFps)
            : 'full';
          if (next !== currentTier) {
            currentTier = next;
            applyTierToDom(next);
          }
          const snap = getMotionSnapshot();
          listeners.forEach((cb) => cb(snap));
        }
      }
    }
    lastTs = now;
    rafId = window.requestAnimationFrame(step);
  };

  rafId = window.requestAnimationFrame(step);
  return () => {
    if (rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };
}

export function subscribeFrameMetrics(
  cb: (snap: FrameMetricsSnapshot) => void
): () => void {
  listeners.add(cb);
  cb(getMotionSnapshot());
  return () => {
    listeners.delete(cb);
  };
}
