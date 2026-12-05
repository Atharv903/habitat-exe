import { describe, expect, it } from 'vitest';
import { SOUND_CATALOG } from '../src/lib/audio/recipes';

describe('sound catalog mix & variation rules', () => {
  it('defines at least 4 variations for every high-frequency UI sound', () => {
    const hf = SOUND_CATALOG.filter((s) => s.highFrequency);
    expect(hf.length).toBeGreaterThanOrEqual(8);
    for (const item of hf) {
      expect(item.variations).toBeGreaterThanOrEqual(4);
    }
  });

  it('enforces peak loudness targets (-12 dBFS UI, <= -6 dBFS feedback/boot)', () => {
    for (const item of SOUND_CATALOG) {
      expect(item.targetPeakDbfs).toBeLessThanOrEqual(-6);
      if (item.category === 'ui') {
        expect(item.targetPeakDbfs).toBeLessThanOrEqual(-11);
      }
    }
  });
});
