import { describe, expect, it } from 'vitest';
import {
  computeNextMotionTier,
  computeStaggerDelayMs,
  getThemeTransition,
  resolveCheckInVariation,
} from '../src/shared/motion';

describe('motion tokens & theme choreography', () => {
  it('caps stagger delays cleanly under 300ms', () => {
    expect(computeStaggerDelayMs(0, 28)).toBe(0);
    expect(computeStaggerDelayMs(27, 28, 240)).toBeLessThanOrEqual(240);
    expect(computeStaggerDelayMs(99, 100, 240)).toBeLessThanOrEqual(240);
  });

  it('uses stepped tween for Amber LCD and crossfade when reducedMotion is active', () => {
    const amber = getThemeTransition('amber', 'snappy', false, 1) as {
      type?: string;
      duration?: number;
    };
    expect(amber.type).toBe('tween');
    expect(amber.duration).toBeLessThanOrEqual(0.25);

    const reduced = getThemeTransition('teal', 'heavy', true, 1) as {
      type?: string;
      ease?: string;
    };
    expect(reduced.type).toBe('tween');
    expect(reduced.ease).toBe('linear');

    const slowAmber = getThemeTransition('amber', 'snappy', false, 0.5) as {
      duration?: number;
    };
    expect(slowAmber.duration).toBeGreaterThan((amber.duration ?? 0) * 1.8);
  });

  it('selects deterministic 3 check-in variations and rare milestone reactions', () => {
    expect(resolveCheckInVariation(1, 0).variation).toBe(0);
    expect(resolveCheckInVariation(1, 1).variation).toBe(1);
    expect(resolveCheckInVariation(1, 2).variation).toBe(2);

    const sevenDay = resolveCheckInVariation(7, 1);
    expect(sevenDay.variation).toBe('rare');
    expect(sevenDay.milestoneReached).toBe(7);

    const allClear = resolveCheckInVariation(2, 1, true);
    expect(allClear.variation).toBe('rare');
  });

  it('applies hysteresis cleanly in adaptive frame governor', () => {
    expect(computeNextMotionTier('full', 58)).toBe('full');
    expect(computeNextMotionTier('full', 40)).toBe('reduced');
    expect(computeNextMotionTier('full', 24)).toBe('minimal');
    expect(computeNextMotionTier('reduced', 48)).toBe('reduced');
    expect(computeNextMotionTier('reduced', 54)).toBe('full');
    expect(computeNextMotionTier('minimal', 42)).toBe('reduced');
  });
});
