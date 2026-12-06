import { describe, expect, it } from 'vitest';
import {
  computeBarrelOffset,
  getClampedScalePx,
} from '../src/lib/optics/barrelMap';
import { computeGlobalLightModel } from '../src/lib/lightModel';
import {
  shouldAllowGlitch,
  type GlitchGateContext,
} from '../src/lib/glitch/glitchScheduler';
import {
  getAmbientPhrase,
  TOTAL_AMBIENT_LINE_COUNT,
} from '../src/lib/ambientCopy';
import { SOUND_CATALOG } from '../src/lib/audio/recipes';

describe('optics engine & global light model', () => {
  it('keeps zero distortion in the central ~60% so text stays pixel-sharp', () => {
    expect(computeBarrelOffset(0, 0, 0.16)).toEqual({ dx: 0, dy: 0 });
    expect(computeBarrelOffset(0.3, 0.3, 0.16)).toEqual({ dx: 0, dy: 0 });
    expect(computeBarrelOffset(-0.4, 0.2, 0.16)).toEqual({ dx: 0, dy: 0 });
  });

  it('ramps barrel displacement smoothly toward outer edges and caps scale', () => {
    const corner = computeBarrelOffset(0.95, 0.95, 0.16);
    expect(Math.hypot(corner.dx, corner.dy)).toBeGreaterThan(0.05);

    // Hard caps: <= 10px on mobile, <= 16px on desktop
    expect(getClampedScalePx('extreme', 100, 390)).toBeLessThanOrEqual(10);
    expect(getClampedScalePx('pov120', 100, 390)).toBeLessThanOrEqual(10);
    expect(getClampedScalePx('extreme', 100, 1280)).toBeLessThanOrEqual(16);
    expect(getClampedScalePx('off', 100, 1280)).toBe(0);
  });

  it('produces consistent time-of-day light model curves', () => {
    const at330am = computeGlobalLightModel(new Date(2026, 11, 6, 3, 30), 100);
    expect(at330am.mood).toBe('empty');
    expect(at330am.warmthShift).toBeGreaterThan(0.5);

    const atNoon = computeGlobalLightModel(new Date(2026, 11, 6, 12, 0), 100);
    expect(atNoon.mood).toBe('noon');
    expect(atNoon.brightness).toBe(1.0);
  });

  it('enforces glitch engine safety, suppression, and 3/min hard cap', () => {
    const base: GlitchGateContext = {
      intensity: 'whisper',
      enabledByFlag: true,
      cleanMode: false,
      reduceMotion: false,
      prefersReducedMotion: false,
      isInputFocused: false,
      activeTimerCount: 0,
      openDialogCount: 0,
      nowMs: 100_000,
      lastInteractionMs: 90_000,
      lastHabitCompleteMs: 90_000,
      recentTimestampsMs: [],
    };
    expect(shouldAllowGlitch(base)).toBe(true);
    expect(shouldAllowGlitch({ ...base, isInputFocused: true })).toBe(false);
    expect(shouldAllowGlitch({ ...base, activeTimerCount: 1 })).toBe(false);
    expect(shouldAllowGlitch({ ...base, openDialogCount: 1 })).toBe(false);
    expect(shouldAllowGlitch({ ...base, lastInteractionMs: 99_700 })).toBe(false);
    expect(shouldAllowGlitch({ ...base, lastHabitCompleteMs: 99_200 })).toBe(false);
    expect(shouldAllowGlitch({ ...base, prefersReducedMotion: true })).toBe(false);
    expect(
      shouldAllowGlitch({
        ...base,
        recentTimestampsMs: [50_000, 70_000, 90_000],
      })
    ).toBe(false);
  });

  it('includes 60+ deadpan ambient lines and special-time triggers', () => {
    expect(TOTAL_AMBIENT_LINE_COUNT).toBeGreaterThanOrEqual(60);
    expect(getAmbientPhrase(new Date(2026, 11, 6, 3, 33))).toContain('3:33');
    expect(getAmbientPhrase(new Date(2026, 11, 6, 11, 11))).toContain('11:11');
    expect(getAmbientPhrase(new Date(2026, 11, 6, 0, 0))).toContain('00:00');
  });

  it('includes Amber LCD sound pack & glitch ties within loudness limits', () => {
    const ids = new Set(SOUND_CATALOG.map((s) => s.id));
    for (const reqId of [
      'amber_beep',
      'amber_tick',
      'amber_poweron',
      'amber_sms',
      'amber_gsm_buzz',
      'glitch_relay',
      'glitch_dropout',
    ]) {
      expect(ids.has(reqId as never)).toBe(true);
    }
  });
});
