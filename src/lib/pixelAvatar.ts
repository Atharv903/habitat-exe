import type { ThemeVariant } from '../types/habitat';

export type RgbTriplet = [number, number, number];

export const THEME_PALETTES: Record<ThemeVariant, RgbTriplet[]> = {
  teal: [
    [0, 0, 0],
    [128, 128, 128],
    [192, 192, 192],
    [255, 255, 255],
    [0, 0, 128],
    [16, 132, 208],
    [0, 128, 128],
    [0, 128, 0],
    [0, 255, 0],
    [128, 0, 0],
    [255, 0, 0],
    [128, 128, 0],
    [255, 255, 0],
    [128, 0, 128],
    [0, 255, 255],
    [212, 180, 140],
  ],
  terminal: [
    [3, 13, 4],
    [13, 42, 18],
    [24, 92, 38],
    [38, 172, 68],
    [51, 255, 102],
  ],
  fluorescent: [
    [28, 34, 40],
    [76, 90, 102],
    [126, 142, 154],
    [182, 194, 202],
    [224, 230, 232],
    [248, 250, 248],
  ],
  amber: [
    [26, 15, 0],
    [102, 58, 0],
    [186, 114, 12],
    [255, 168, 26],
  ],
  olive: [
    [24, 28, 18],
    [60, 66, 48],
    [108, 116, 89],
    [157, 164, 134],
  ],
};

// Normalized 4x4 Bayer threshold matrix centered around 0
const BAYER_4X4 = [
  [-0.5, 0.0, -0.375, 0.125],
  [0.25, -0.25, 0.375, -0.125],
  [-0.3125, 0.1875, -0.4375, 0.0625],
  [0.4375, -0.0625, 0.3125, -0.1875],
];

function nearestPaletteColor(
  r: number,
  g: number,
  b: number,
  palette: RgbTriplet[]
): RgbTriplet {
  let best = palette[0];
  let bestDist = Infinity;
  for (const c of palette) {
    const dr = r - c[0];
    const dg = g - c[1];
    const db = b - c[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

/**
 * Quantizes raw RGBA pixel bytes into crisp theme-matched pixel art using
 * 4x4 ordered Bayer dithering and Euclidean nearest-color palette matching.
 */
export function quantizePixelsToTheme(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  theme: ThemeVariant
): Uint8ClampedArray {
  const palette = THEME_PALETTES[theme];
  const out = new Uint8ClampedArray(rgba.length);
  const spread = theme === 'amber' || theme === 'terminal' ? 56 : 36;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      if (a < 16) {
        out[idx] = palette[0][0];
        out[idx + 1] = palette[0][1];
        out[idx + 2] = palette[0][2];
        out[idx + 3] = 255;
        continue;
      }

      const dither = BAYER_4X4[y & 3][x & 3] * spread;
      let r = rgba[idx] + dither;
      let g = rgba[idx + 1] + dither;
      let b = rgba[idx + 2] + dither;

      if (theme === 'amber' || theme === 'terminal') {
        const lum = Math.max(0, Math.min(255, 0.299 * r + 0.587 * g + 0.114 * b));
        r = lum;
        g = lum;
        b = lum;
      } else {
        r = Math.max(0, Math.min(255, r));
        g = Math.max(0, Math.min(255, g));
        b = Math.max(0, Math.min(255, b));
      }

      // Match luminance for monochrome palettes, full RGB for color palettes
      let picked: RgbTriplet;
      if (theme === 'amber' || theme === 'terminal') {
        const luma = r;
        let best = palette[0];
        let bestDiff = Infinity;
        for (const p of palette) {
          const pLuma = 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
          const d = Math.abs(luma - pLuma);
          if (d < bestDiff) {
            bestDiff = d;
            best = p;
          }
        }
        picked = best;
      } else {
        picked = nearestPaletteColor(r, g, b, palette);
      }

      out[idx] = picked[0];
      out[idx + 1] = picked[1];
      out[idx + 2] = picked[2];
      out[idx + 3] = 255;
    }
  }

  return out;
}

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

/**
 * Validates, center-crops to square, and downscales an uploaded user image into
 * a compact 32x32 base PNG data URL ready for live theme pixelation & sync.
 */
export async function processUploadedAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, WebP, GIF).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be 5 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageFromUrl(objectUrl);
    const side = Math.max(1, Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2);
    const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, 32, 32);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Applies theme-specific Bayer dithering and palette quantization to a stored 32x32
 * base avatar data URL so changing themes re-renders the user's photo cleanly.
 */
export async function renderThemedPixelAvatar(
  baseDataUrl: string,
  theme: ThemeVariant
): Promise<string> {
  const img = await loadImageFromUrl(baseDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return baseDataUrl;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, 32, 32);
  const imageData = ctx.getImageData(0, 0, 32, 32);
  const quantized = quantizePixelsToTheme(imageData.data, 32, 32, theme);
  imageData.data.set(quantized);
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}
