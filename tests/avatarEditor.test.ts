import { describe, expect, it } from 'vitest';
import {
  buildAvatarFilterString,
  computeCoverDrawRect,
} from '../src/lib/avatarEditor';
import { UserProfileSchema } from '../src/shared/validation/schemas';

describe('Avatar crop & edit helpers', () => {
  it('computes cover-fit dimensions and clamps pan offsets inside square bounds', () => {
    // Wide 800x400 photo inside a 200x200 box at 1x zoom -> drawH=200, drawW=400
    const wide = computeCoverDrawRect(800, 400, 200, 1, 999, 50);
    expect(wide.drawH).toBe(200);
    expect(wide.drawW).toBe(400);
    expect(wide.maxOffsetX).toBe(100);
    expect(wide.maxOffsetY).toBe(0);
    expect(wide.clampedX).toBe(100);
    expect(wide.clampedY).toBe(0);

    // Tall 300x600 photo at 2x zoom inside 200x200 box -> drawW=400, drawH=800
    const zoomed = computeCoverDrawRect(300, 600, 200, 2, -500, -120);
    expect(zoomed.drawW).toBe(400);
    expect(zoomed.drawH).toBe(800);
    expect(zoomed.clampedX).toBe(-100);
    expect(zoomed.clampedY).toBe(-120);
  });

  it('builds CSS canvas filter strings for normal, bw, warm, and cool presets', () => {
    expect(buildAvatarFilterString(110, 95, 'normal')).toBe(
      'brightness(110%) contrast(95%)'
    );
    expect(buildAvatarFilterString(100, 100, 'bw')).toContain('grayscale(100%)');
    expect(buildAvatarFilterString(100, 100, 'warm')).toContain('sepia(24%)');
    expect(buildAvatarFilterString(100, 100, 'cool')).toContain('hue-rotate(-10deg)');
  });

  it('accepts crisp 256x256 JPEG profile photo data URLs up to 80 KB in UserProfileSchema', () => {
    const sampleJpegUrl = `data:image/jpeg;base64,${'A'.repeat(40000)}`;
    const res = UserProfileSchema.safeParse({
      displayName: 'Atharv',
      avatarPhotoDataUrl: sampleJpegUrl,
    });
    expect(res.success).toBe(true);
  });
});
