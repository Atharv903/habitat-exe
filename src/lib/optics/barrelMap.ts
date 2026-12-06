import type { LensPreset } from '../../types/habitat';

/**
 * Computes normalized radial barrel offset for coordinate (nx, ny) in [-1, 1]^2
 * using r' = r(1 + k1 * r^2) with a zero-distortion zone in the central ~60%
 * (r <= 0.52) so central text remains pixel-sharp.
 */
export function computeBarrelOffset(
  nx: number,
  ny: number,
  k1: number
): { dx: number; dy: number } {
  const r = Math.hypot(nx, ny);
  if (r <= 0.52 || r === 0) {
    return { dx: 0, dy: 0 };
  }
  const edgeT = Math.min(1, (r - 0.52) / (Math.SQRT2 - 0.52));
  const smooth = edgeT * edgeT * (3 - 2 * edgeT);
  const radialShift = k1 * smooth * (r * r);
  const dx = -(nx / r) * radialShift;
  const dy = -(ny / r) * radialShift;
  return {
    dx: Math.max(-1, Math.min(1, dx)),
    dy: Math.max(-1, Math.min(1, dy)),
  };
}

export function getPresetK1(preset: LensPreset): number {
  switch (preset) {
    case 'off':
      return 0;
    case 'subtle':
      return 0.09;
    case 'pov120':
      return 0.16;
    case 'extreme':
      return 0.25;
  }
}

/**
 * Caps edge displacement so hit targets never drift dangerously far from visuals:
 * <= 10px on phones (<768px), <= 16px on tablet/desktop (>=768px).
 */
export function getClampedScalePx(
  preset: LensPreset,
  strengthPct: number,
  viewportWidth: number
): number {
  if (preset === 'off') return 0;
  const maxAllowed = viewportWidth < 768 ? 10 : 16;
  const baseFactor =
    preset === 'subtle' ? 0.45 : preset === 'pov120' ? 0.8 : 1.0;
  const scaled = maxAllowed * baseFactor * (Math.max(0, Math.min(100, strengthPct)) / 100);
  return Math.max(0, Math.min(maxAllowed, Number(scaled.toFixed(1))));
}

const cachedMaps = new Map<string, string>();

/**
 * Generates an SVG feDisplacementMap data URL once per preset/k1 on an offscreen canvas.
 */
export function generateBarrelMapDataUrl(
  preset: LensPreset,
  size = 192
): string | null {
  if (typeof document === 'undefined' || preset === 'off') return null;
  const key = `${preset}_${size}_v2`;
  const hit = cachedMaps.get(key);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const k1 = getPresetK1(preset);
  // Normalize against axis edge shift (r = 1.0) so top/bottom/side edges bow clearly while keeping corners clamped.
  const edgeOffset = Math.hypot(
    computeBarrelOffset(1, 0, k1).dx,
    computeBarrelOffset(1, 0, k1).dy
  );
  const maxShift = Math.max(0.03, edgeOffset * 1.15);

  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const { dx, dy } = computeBarrelOffset(nx, ny, k1);
      const r = Math.round(128 + (dx / maxShift) * 127);
      const g = Math.round(128 + (dy / maxShift) * 127);
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.max(0, Math.min(255, r));
      img.data[idx + 1] = Math.max(0, Math.min(255, g));
      img.data[idx + 2] = 128;
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  cachedMaps.set(key, url);
  return url;
}
