import { describe, expect, it } from 'vitest';
import {
  applyAvatarAdjustmentsToPixels,
  buildAvatarFilterString,
  computeCoverDrawRect,
  validateAvatarFile,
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

  it('applies brightness, contrast, bw, warm, and cool adjustments directly to RGBA pixels', () => {
    // Brightness 140% lifts mid-gray 100 -> 140
    const bright = new Uint8ClampedArray([100, 100, 100, 255]);
    applyAvatarAdjustmentsToPixels(bright, 140, 100, 'normal');
    expect(bright[0]).toBe(140);
    expect(bright[3]).toBe(255);

    // Contrast 140% pushes 200 brighter and 50 darker around 128
    const contrast = new Uint8ClampedArray([200, 50, 128, 255]);
    applyAvatarAdjustmentsToPixels(contrast, 100, 140, 'normal');
    expect(contrast[0]).toBeGreaterThan(200);
    expect(contrast[1]).toBeLessThan(50);
    expect(contrast[2]).toBe(128);

    // B&W equalizes RGB channels
    const bw = new Uint8ClampedArray([200, 100, 50, 255]);
    applyAvatarAdjustmentsToPixels(bw, 100, 100, 'bw');
    expect(bw[0]).toBe(bw[1]);
    expect(bw[1]).toBe(bw[2]);

    // Warm raises red relative to blue; Cool raises blue relative to red
    const warm = new Uint8ClampedArray([120, 120, 120, 255]);
    applyAvatarAdjustmentsToPixels(warm, 100, 100, 'warm');
    expect(warm[0]).toBeGreaterThan(warm[2]);

    const cool = new Uint8ClampedArray([120, 120, 120, 255]);
    applyAvatarAdjustmentsToPixels(cool, 100, 100, 'cool');
    expect(cool[2]).toBeGreaterThan(cool[0]);
  });

  it('validates image files by MIME type or extension fallback', () => {
    const mobileFile = new File([new Uint8Array(128)], 'portrait.JPG', { type: '' });
    expect(() => validateAvatarFile(mobileFile)).not.toThrow();

    const badFile = new File([new Uint8Array(128)], 'notes.txt', { type: 'text/plain' });
    expect(() => validateAvatarFile(badFile)).toThrow();
  });
});
