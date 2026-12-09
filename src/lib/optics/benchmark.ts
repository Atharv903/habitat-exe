import { Capacitor } from '@capacitor/core';
import type { OpticsTier } from '../../types/habitat';

export interface BenchmarkResult {
  tier: OpticsTier;
  avgFrameMs: number;
  downgraded: boolean;
}

export function supportsSvgDisplacement(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    typeof SVGFEImageElement !== 'undefined' &&
    typeof SVGFEDisplacementMapElement !== 'undefined'
  );
}

/**
 * Lightweight 8-frame startup benchmark (~130ms). Selects Tier 2 (SVG
 * feDisplacementMap) if frames stay within the 60fps (~16ms) budget, else
 * degrades gracefully to Tier 1/Tier 3.
 */
export function runOpticsStartupBenchmark(): Promise<BenchmarkResult> {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
    return Promise.resolve({ tier: 'tier1', avgFrameMs: 16, downgraded: false });
  }

  return new Promise((resolve) => {
    const deltas: number[] = [];
    let last = performance.now();
    let frameIndex = 0;

    const step = (now: number) => {
      const dt = now - last;
      last = now;
      frameIndex += 1;
      // Skip initial 2 warmup frames (mount/paint) so one React commit does not force Tier 3.
      if (frameIndex > 2 && dt > 0 && dt < 200) {
        deltas.push(dt);
      }
      if (deltas.length >= 10) {
        const sorted = [...deltas].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        const budgetMs = Capacitor.isNativePlatform() ? 16.6 : 20.5;
        const canTier2 = supportsSvgDisplacement() && median <= budgetMs;
        resolve({
          tier: canTier2 ? 'tier2' : 'tier3',
          avgFrameMs: Number(median.toFixed(2)),
          downgraded: !canTier2,
        });
        return;
      }
      window.requestAnimationFrame(step);
    };

    window.requestAnimationFrame(step);
  });
}
